import { effect, signal } from '@preact/signals';
import type { DocState, RefRect, WatercolorEngine } from '../engine/Engine';
import { persisted } from '../app/persisted';
import { showToast } from '../app/toast';
import { decodeImage } from '../reference/decode';
import { mapRect, rectsClose } from '../reference/placement';
import type { PlacementLock } from '../reference/ReferenceStore';

// Ink lines shown on top of the paint. Tools never touch this layer; it is exported
// with the artwork. While adjusting, a frame over it moves and scales, and painting pauses.

const KEY = 'watercolor.lineArt';

interface Stored { opacity: number; visible: boolean; blend: 'multiply' }

const sanitize = (v: Partial<Stored> & { blend?: string }): Stored => ({
  opacity: Number.isFinite(Number(v.opacity)) ? Math.min(1, Math.max(0, Number(v.opacity))) : 1,
  visible: v.visible !== false,
  blend: 'multiply',
});

export class LineArtStore {
  readonly stored = persisted<Stored>(KEY, { opacity: 1, visible: true, blend: 'multiply' }, sanitize);
  readonly has = signal(false);
  /** Is the move / scale frame up? */
  readonly adjusting = signal(false);
  /** Mirror of the engine's placement (document uv), so the frame can follow it. */
  readonly rect = signal<RefRect>({ x: 0, y: 0, w: 1, h: 1 });
  /** Does the Fill tool trace this line art (find its areas on it) instead of on the paint? */
  readonly forFill = signal(false);
  /** Document state when the current move / scale / opacity gesture began. */
  private before: DocState | null = null;
  /** Keep the reference rectangle in step with this one whenever both layers exist. */
  private linkedPartner: (() => { has: { peek(): boolean }; rect: { peek(): RefRect; value: RefRect } } | null) | null = null;
  private placementLock: PlacementLock | null = null;
  private lastRect: RefRect = { x: 0, y: 0, w: 1, h: 1 };
  /** The other tracing layer, so turning this on turns that one off. */
  private fillPartner: (() => { forFill: { value: boolean } } | null) | null = null;

  constructor(readonly engine: WatercolorEngine) {
    // Drop a previously saved Normal blend so existing sessions pick up Multiply.
    const stored = this.stored.peek();
    this.stored.value = { opacity: stored.opacity, visible: stored.visible, blend: 'multiply' };
    effect(() => {
      const { opacity, visible } = this.stored.value;
      engine.lineArtOpacity = opacity;
      engine.lineArtVisible = visible;
      engine.lineArtBlend = 'multiply';
    });
    effect(() => {
      const r = this.rect.value;
      engine.lineArtRect = r;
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
    effect(() => { engine.lineArtForFill = this.has.value && this.forFill.value; });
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

  fit() {
    if (!this.has.peek()) return;
    const before = this.engine.documentState;
    this.engine.fitLineArt();
    this.syncRect();
    this.engine.recordChange('lineart', 'Line art fitted', before);
  }

  /** Opacity slider: `input` while dragging, `commit` when let go (one undo step per drag). */
  setOpacity(v: number, phase: 'input' | 'commit' = 'input') {
    this.beginGesture();
    this.stored.value = { ...this.stored.value, opacity: v, visible: true };
    if (phase === 'commit') this.endGesture('Line art opacity');
  }

  setVisible(v: boolean) {
    if (v === this.visible) return;
    const before = this.engine.documentState;
    this.stored.value = { ...this.stored.value, visible: v };
    if (!v) this.setAdjust(false);
    if (this.has.peek()) this.engine.recordChange('lineart', v ? 'Line art shown' : 'Line art hidden', before);
  }

  /** A move / scale / opacity gesture starts: remember where to come back to. */
  beginGesture() { this.before ??= this.engine.documentState; }

  /** The gesture ended: one undo step, if anything changed. */
  endGesture(label: string) {
    const b = this.before;
    this.before = null;
    if (!b || !this.has.peek()) return;
    const now = this.engine.documentState;
    const r0 = b.lineArt, r1 = now.lineArt;
    const same = r0.opacity === r1.opacity && r0.visible === r1.visible && r0.blend === r1.blend &&
      r0.rect.x === r1.rect.x && r0.rect.y === r1.rect.y && r0.rect.w === r1.rect.w && r0.rect.h === r1.rect.h;
    if (!same) this.engine.recordChange('lineart', label, b);
  }

  /** Follow the engine after an undo, redo or project open. */
  syncFrom(r: DocState['lineArt']) {
    this.before = null;
    const has = r.image !== null;
    if (has !== this.has.peek()) { this.has.value = has; if (!has) { this.forFill.value = false; this.setAdjust(false); } }
    const c = this.rect.peek();
    if (c.x !== r.rect.x || c.y !== r.rect.y || c.w !== r.rect.w || c.h !== r.rect.h) this.rect.value = { ...r.rect };
    this.lastRect = { ...r.rect };
    const s = this.stored.peek();
    if (s.opacity !== r.opacity || s.visible !== r.visible || s.blend !== 'multiply') {
      this.stored.value = { opacity: r.opacity, visible: r.visible, blend: 'multiply' };
    }
    if (r.blend !== 'multiply') this.engine.lineArtBlend = 'multiply';
  }

  setAdjust(on: boolean) {
    on &&= this.has.peek();
    if (on === this.adjusting.peek()) return;
    if (on && !this.visible) this.setVisible(true);
    this.adjusting.value = on;
  }

  /** Leave move / scale mode; true if it was on. */
  stopAdjust(): boolean { const was = this.adjusting.peek(); this.setAdjust(false); return was; }

  remove() {
    if (!this.has.peek()) return;
    this.setAdjust(false);
    this.engine.setLineArt(null);
    this.has.value = false;
    this.forFill.value = false;
  }

  /** Turn Fill tracing of this line art on or off. Turning it on turns the reference tracing off. */
  useForFill(on: boolean) {
    this.forFill.value = on && this.has.peek();
    if (this.forFill.peek()) {
      const partner = this.fillPartner?.();
      if (partner) partner.forFill.value = false;
    }
  }

  /** Pull the placement back from the engine (after it fitted or re-created the document). */
  syncRect() { this.rect.value = this.engine.lineArtRect; this.lastRect = { ...this.engine.lineArtRect }; }

  async load(file: File): Promise<boolean> {
    try {
      const bmp = await decodeImage(file);
      this.engine.setLineArt(bmp);
      bmp.close();
      this.has.value = true;
      this.syncRect();
      if (!this.visible) this.setVisible(true);
      this.forFill.value = false;
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not read that image');
      return false;
    }
  }
}
