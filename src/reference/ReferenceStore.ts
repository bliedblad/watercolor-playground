import { effect, signal } from '@preact/signals';
import type { DocState, RefRect, WatercolorEngine } from '../engine/Engine';
import { persisted } from '../app/persisted';
import { showToast } from '../app/toast';
import { decodeImage } from './decode';
import { mapRect, rectsClose } from './placement';

/** Shared flag so linked rect updates do not bounce between the two layers. */
export interface PlacementLock { syncing: boolean }

// A photo or sketch shown under the paint to work from. It lives only on screen: the
// engine never draws it into an export. While adjusting, a frame over it moves (drag),
// scales (corners, wheel, pinch) and painting is paused.

const KEY = 'watercolor.reference';

interface Stored { opacity: number; visible: boolean }

export class ReferenceStore {
  readonly stored = persisted<Stored>(KEY, { opacity: 0.5, visible: true });
  readonly has = signal(false);
  /** Is the move / scale frame up? */
  readonly adjusting = signal(false);
  /** Mirror of the engine's placement (document uv), so the frame can follow it. */
  readonly rect = signal<RefRect>({ x: 0, y: 0, w: 1, h: 1 });
  /** Does the Fill tool trace this image (find its areas on it) instead of on the paint? */
  readonly forFill = signal(false);
  /** Just imported: ask whether fills should trace it. */
  readonly askFill = signal(false);
  /** Document state when the current move / scale / opacity gesture began. */
  private before: DocState | null = null;
  /** Keep the line-art rectangle in step with this one whenever both layers exist. */
  private linkedPartner: (() => { has: { peek(): boolean }; rect: { peek(): RefRect; value: RefRect } } | null) | null = null;
  private placementLock: PlacementLock | null = null;
  private lastRect: RefRect = { x: 0, y: 0, w: 1, h: 1 };
  /** The other tracing layer, so turning this on turns that one off. */
  private fillPartner: (() => { forFill: { value: boolean } } | null) | null = null;

  constructor(readonly engine: WatercolorEngine) {
    effect(() => {
      const { opacity, visible } = this.stored.value;
      engine.referenceOpacity = opacity;
      engine.referenceVisible = visible;
    });
    effect(() => {
      const r = this.rect.value;
      engine.referenceRect = r;
      const partner = this.linkedPartner?.();
      if (this.placementLock?.syncing || !partner?.has.peek()) { this.lastRect = { ...r }; return; }
      const prev = this.lastRect;
      this.lastRect = { ...r };
      if (rectsClose(prev, r) || prev.w === 0 || prev.h === 0) return;
      const next = mapRect(partner.rect.peek(), prev, r);
      this.placementLock && (this.placementLock.syncing = true);
      partner.rect.value = next;
      if (this.placementLock) this.placementLock.syncing = false;
    });
    effect(() => { engine.referenceForFill = this.has.value && this.forFill.value; });
  }

  get visible() { return this.stored.value.visible; }
  get opacity() { return this.stored.value.opacity; }

  bindPlacement(partner: () => { has: { peek(): boolean }; rect: { peek(): RefRect; value: RefRect } } | null, lock: PlacementLock) {
    this.linkedPartner = partner;
    this.placementLock = lock;
  }

  bindFillPartner(partner: () => { forFill: { value: boolean } } | null) {
    this.fillPartner = partner;
  }

  /** Opacity slider: `input` while dragging, `commit` when let go (one undo step per drag). */
  setOpacity(v: number, phase: 'input' | 'commit' = 'input') {
    this.beginGesture();
    this.stored.value = { opacity: v, visible: true };
    if (phase === 'commit') this.endGesture('Reference opacity');
  }

  setVisible(v: boolean) {
    if (v === this.visible) return;
    const before = this.engine.documentState;
    this.stored.value = { ...this.stored.value, visible: v };
    if (!v) this.setAdjust(false);
    if (this.has.peek()) this.engine.recordChange('reference', v ? 'Reference shown' : 'Reference hidden', before);
  }

  /** A move / scale / opacity gesture starts: remember where to come back to. */
  beginGesture() { this.before ??= this.engine.documentState; }

  /** The gesture ended: one undo step, if anything changed. */
  endGesture(label: string) {
    const b = this.before;
    this.before = null;
    if (!b || !this.has.peek()) return;
    const now = this.engine.documentState;
    const r0 = b.reference, r1 = now.reference;
    const same = r0.opacity === r1.opacity && r0.visible === r1.visible &&
      r0.rect.x === r1.rect.x && r0.rect.y === r1.rect.y && r0.rect.w === r1.rect.w && r0.rect.h === r1.rect.h;
    if (!same) this.engine.recordChange('reference', label, b);
  }

  /** Follow the engine after an undo, redo or project open. */
  syncFrom(r: DocState['reference']) {
    this.before = null;
    const has = r.image !== null;
    if (has !== this.has.peek()) { this.has.value = has; if (!has) { this.forFill.value = false; this.askFill.value = false; this.setAdjust(false); } }
    const c = this.rect.peek();
    if (c.x !== r.rect.x || c.y !== r.rect.y || c.w !== r.rect.w || c.h !== r.rect.h) this.rect.value = { ...r.rect };
    this.lastRect = { ...r.rect };
    const s = this.stored.peek();
    if (s.opacity !== r.opacity || s.visible !== r.visible) this.stored.value = { opacity: r.opacity, visible: r.visible };
  }

  setAdjust(on: boolean) {
    on &&= this.has.peek();
    if (on === this.adjusting.peek()) return;
    if (on && !this.visible) this.setVisible(true);
    this.adjusting.value = on;
  }

  /** Leave move / scale mode; true if it was on. */
  stopAdjust(): boolean { const was = this.adjusting.peek(); this.setAdjust(false); return was; }

  toggleVisible() {
    if (!this.has.peek()) return;
    this.setVisible(!this.visible);
    showToast(this.visible ? 'Reference shown' : 'Reference hidden');
  }

  fit() {
    if (!this.has.peek()) return;
    const before = this.engine.documentState;
    this.engine.fitReference();
    this.syncRect();
    this.engine.recordChange('reference', 'Reference fitted', before);
  }

  remove() {
    if (!this.has.peek()) return;
    this.setAdjust(false);
    this.engine.setReference(null);   // records the step; syncFrom clears the rest
    this.has.value = false; this.forFill.value = false; this.askFill.value = false;
  }

  /** Answer the after-import question (or change it later). Turning it on turns line-art tracing off. */
  useForFill(on: boolean) {
    this.askFill.value = false;
    this.forFill.value = on && this.has.peek();
    if (this.forFill.peek()) {
      const partner = this.fillPartner?.();
      if (partner) partner.forFill.value = false;
    }
  }

  /** Pull the placement back from the engine (after it fitted or re-created the document). */
  syncRect() { this.rect.value = this.engine.referenceRect; this.lastRect = { ...this.engine.referenceRect }; }

  async load(file: File): Promise<boolean> {
    try {
      const bmp = await decodeImage(file);
      this.engine.setReference(bmp);
      bmp.close();
      this.has.value = true;
      this.syncRect();
      if (!this.visible) this.setVisible(true);
      // each new image starts as a plain reference; the user says whether fills should trace it
      this.forFill.value = false;
      this.askFill.value = true;
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not read that image');
      return false;
    }
  }
}
