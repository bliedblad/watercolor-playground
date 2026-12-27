import type { ExportBackground, ExportFormat, WatercolorEngine } from '../engine/Engine';
import { persisted } from '../app/persisted';
import { showToast } from '../app/toast';
import { downloadBlob, stampedName } from './download';

const KEY = 'watercolor.export';

export interface ExportSettings { format: ExportFormat; background: ExportBackground; quality: number; texture: boolean }

const DEFAULTS: ExportSettings = { format: 'png', background: 'transparent', quality: 0.92, texture: true };
export const FORMATS: { id: ExportFormat; label: string; ext: string }[] = [
  { id: 'png', label: 'PNG', ext: 'png' },
  { id: 'jpeg', label: 'JPEG', ext: 'jpg' },
  { id: 'webp', label: 'WebP', ext: 'webp' },
];
export const BACKGROUNDS: { id: ExportBackground; label: string; title: string }[] = [
  { id: 'transparent', label: 'Transparent', title: 'Transparent: only the paint, no paper' },
  { id: 'paper', label: 'Paper', title: 'On the chosen paper' },
  { id: 'white', label: 'White', title: 'On plain white' },
];

/** Save options (format, background, quality), remembered between visits. */
export class ExportStore {
  readonly settings = persisted<ExportSettings>(KEY, DEFAULTS);

  /** `paperName` names the current sheet in the confirmation. */
  constructor(private engine: WatercolorEngine, private paperName: () => string) {}

  set(p: Partial<ExportSettings>) {
    const s = { ...this.settings.value, ...p };
    // JPEG has no alpha channel
    if (s.format === 'jpeg' && s.background === 'transparent') s.background = 'paper';
    this.settings.value = s;
  }

  /** Render the current export settings into a named image file. */
  private async render() {
    const { format, background, quality, texture } = this.settings.peek();
    const spec = FORMATS.find(f => f.id === format)!;
    const blob = await this.engine.exportImage({ format, background, quality: format === 'png' ? undefined : quality, texture });
    const name = stampedName(spec.ext);
    const bg = background === 'transparent' ? 'transparent'
      : `on ${texture ? '' : 'flat '}${background === 'paper' ? this.paperName() : 'white'}`;
    return { blob, name, spec, bg, file: new File([blob], name, { type: `image/${format}` }) };
  }

  /** Save straight away with the current settings. */
  async save() {
    try {
      const { blob, name, spec, bg } = await this.render();
      downloadBlob(blob, name);
      showToast(`Saved ${spec.label} · ${bg}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not save the image');
    }
  }

  /** Share the image with the system sheet, or download it when sharing is unavailable. */
  async share() {
    try {
      const { blob, name, spec, bg, file } = await this.render();
      const payload = { files: [file], title: 'Watercolor' };
      if (typeof navigator.share === 'function' && navigator.canShare?.(payload)) {
        try {
          await navigator.share(payload);
          showToast(`Shared ${spec.label} · ${bg}`);
          return;
        } catch (e) {
          if (e instanceof Error && e.name === 'AbortError') return;
        }
      }
      downloadBlob(blob, name);
      showToast(`Sharing isn't available · downloaded ${spec.label}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not share the image');
    }
  }

  /** Share the app URL, or copy it when the share sheet is unavailable. */
  async shareLink() {
    const url = window.location.href;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Watercolor', url });
        showToast('Shared link');
        return;
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
      }
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(url);
      showToast('Link copied');
    } catch {
      try {
        const field = document.createElement('textarea');
        field.value = url;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.left = '-9999px';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('copy failed');
        showToast('Link copied');
      } catch {
        showToast('Could not copy the link');
      }
    }
  }
}
