import { effect, signal } from '@preact/signals';
import type { DocState, LineArtBlend, RefRect, WatercolorEngine } from '../engine/Engine';
import { persisted } from '../app/persisted';
import { showToast } from '../app/toast';
import { decodeImage } from '../reference/decode';

// Ink lines shown on top of the paint. Tools never touch this layer; it is exported
// with the artwork. While adjusting, a frame over it moves and scales, and painting pauses.

const KEY = 'watercolor.lineArt';

interface Stored { opacity: number; visible: boolean; blend: LineArtBlend }

const sanitize = (v: Partial<Stored>): Stored => ({
  opacity: Number.isFinite(Number(v.opacity)) ? Math.min(1, Math.max(0, Number(v.opacity))) : 1,
  visible: v.visible !== false,
  blend: v.blend === 'normal' ? 'normal' : 'multiply',
});

export class LineArtStore {
  readonly stored = persisted<Stored>(KEY, { opacity: 1, visible: true, blend: 'multiply' }, sanitize);
  readonly has = signal(false);
  /** Is the move / scale frame up? */
  readonly adjusting = signal(false);
  /** Mirror of the engine's placement (document uv), so the frame can follow it. */
  readonly rect = signal<RefRect>({ x: 0, y: 0, w: 1, h: 1 });
  /** Document state when the current move / scale / opacity gesture began. */
  private before: DocState | null = null;

  constructor(readonly engine: WatercolorEngine) {
    effect(() => {
      const { opacity, visible, blend } = this.stored.value;
      engine.lineArtOpacity = opacity;
      engine.lineArtVisible = visible;
      engine.lineArtBlend = blend;
    });
    effect(() => { engine.lineArtRect = this.rect.value; });
  }

  get visible() { return this.stored.value.visible; }
  get opacity() { return this.stored.value.opacity; }
  get blend() { return this.stored.value.blend; }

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

  setBlend(blend: LineArtBlend) {
    if (blend === this.blend) return;
    const before = this.engine.documentState;
    this.stored.value = { ...this.stored.value, blend };
    if (this.has.peek()) this.engine.recordChange('lineart', blend === 'multiply' ? 'Line art multiply' : 'Line art normal', before);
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
    if (has !== this.has.peek()) { this.has.value = has; if (!has) this.setAdjust(false); }
    const c = this.rect.peek();
    if (c.x !== r.rect.x || c.y !== r.rect.y || c.w !== r.rect.w || c.h !== r.rect.h) this.rect.value = { ...r.rect };
    const s = this.stored.peek();
    if (s.opacity !== r.opacity || s.visible !== r.visible || s.blend !== r.blend) {
      this.stored.value = { opacity: r.opacity, visible: r.visible, blend: r.blend };
    }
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
  }

  /** Pull the placement back from the engine (after it fitted or re-created the document). */
  syncRect() { this.rect.value = this.engine.lineArtRect; }

  async load(file: File): Promise<boolean> {
    try {
      const bmp = await decodeImage(file);
      this.engine.setLineArt(bmp);
      bmp.close();
      this.has.value = true;
      this.syncRect();
      if (!this.visible) this.setVisible(true);
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not read that image');
      return false;
    }
  }
}
