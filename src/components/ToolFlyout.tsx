import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../app/context';
import { ENGINE_TOOLS, PANEL_TOOLS } from '../app/registry';
import { STROKE_TOOLS, type StrokeTool } from '../app/store';
import { resizeTick } from '../app/resize';
import type { Brush } from '../engine/brushes';
import type { Params } from '../engine/Engine';
import { Icon } from '../ui/Icon';
import { drawStroke } from '../ui/preview';
import { Slider } from '../ui/Slider';

const TOOLS = [...ENGINE_TOOLS.map(t => ({ ...t, icon: t.id as string })), ...PANEL_TOOLS];

const usesBrushTip = (tool: string) => tool !== 'pen' && tool !== 'fill';
const showsSize = (tool: string) => tool !== 'fill';
const showsWater = (tool: string) => tool === 'brush' || tool === 'water' || tool === 'text' || tool === 'shape';
const showsPigment = (tool: string) => tool === 'brush' || tool === 'text' || tool === 'shape';

function BrushCard({ brush, hex, selected, visible, onPick, onRemove }: {
  brush: Brush; hex: string; selected: boolean; visible: boolean; onPick(): void; onRemove(): void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tick = resizeTick.value;
  useEffect(() => { drawStroke(canvas.current!, brush, hex); }, [brush, hex, tick]);
  useEffect(() => { if (selected && visible) el.current?.scrollIntoView({ block: 'nearest' }); }, [selected, visible]);
  return (
    <div ref={el} class={`brush${brush.custom ? ' custom' : ''}${selected ? ' on' : ''}`} role="option" aria-selected={selected} tabIndex={0}
      title={brush.hint} onClick={onPick}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } }}>
      <canvas ref={canvas} class="stroke" width={150} height={44} />
      <span class="label">{brush.name}</span>
      {brush.custom && <button class="icon remove" title="Remove this brush" onClick={e => { e.stopPropagation(); onRemove(); }}><Icon name="close" size={14} /></button>}
    </div>
  );
}

/** Unified tool, brush-tip and stroke fly-out anchored above the left of the footer. */
export function ToolFlyout() {
  const app = useApp();
  const open = app.toolFlyoutOpen.value;
  const shown = app.shownTool.value, tool = app.tool.value;
  const hex = app.previewHex.value;
  const selected = app.brush.value.id;
  const strokeTool: StrokeTool = (STROKE_TOOLS as readonly string[]).includes(tool) ? tool as StrokeTool : 'brush';
  const params = app.toolParams.value[strokeTool];
  const file = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const strokes = useRef<HTMLDivElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);

  const syncMoreBelow = () => {
    const el = strokes.current;
    if (!el) { setMoreBelow(false); return; }
    setMoreBelow(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (root.current?.contains(t)) return;
      if ((e.target as HTMLElement | null)?.closest?.('.tool-btn, .palette')) return;
      app.toggleToolFlyout(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open, app]);

  useEffect(() => {
    if (!open) return;
    syncMoreBelow();
    const frame = requestAnimationFrame(syncMoreBelow);
    const el = strokes.current;
    el?.addEventListener('scroll', syncMoreBelow, { passive: true });
    window.addEventListener('resize', syncMoreBelow);
    return () => {
      cancelAnimationFrame(frame);
      el?.removeEventListener('scroll', syncMoreBelow);
      window.removeEventListener('resize', syncMoreBelow);
    };
  }, [open, tool, app.allBrushes.value.length]);

  const set = (p: Partial<Params>) => app.setToolStroke(p);

  return (
    <div ref={root} class="panel tool-flyout" hidden={!open} role="dialog" aria-label="Tools">
      <div class="flyout-section">
        <span class="flyout-label">Tools</span>
        <div class="tool-pick-row" role="listbox" aria-label="Tools">
          {TOOLS.map(t => (
            <button key={t.id} class={`tool-pick${shown === t.id ? ' on' : ''}`} role="option" aria-selected={tool === t.id}
              title={`${t.label} (${t.key}): ${t.hint}`} onClick={() => app.setTool(t.id)}>
              <Icon name={t.icon} size={22} /><span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>
      {usesBrushTip(tool) && (
        <div class="flyout-section">
          <span class="flyout-label">Stroke</span>
          <p class="flyout-sub">Shape follows the stroke, pen tilt or a set angle. Dry brushes skip the paper tooth.</p>
          <div class={`stroke-scroll${moreBelow ? ' more-below' : ''}`}>
            <div ref={strokes} class="brushes" role="listbox" aria-label="Stroke">
              {app.allBrushes.value.map(b => (
                <BrushCard key={b.id} brush={b} hex={hex} selected={b.id === selected} visible={open}
                  onPick={() => app.chooseBrush(b)} onRemove={() => app.removeBrush(b.id)} />
              ))}
            </div>
          </div>
          <div class="library-foot">
            <button class="import" title="Use an image as a brush tip: PNG, JPG or HEIC" onClick={() => file.current?.click()}>
              <Icon name="plus" size={16} /><span>Import texture…</span>
            </button>
            <span class="note">PNG or JPG. Light background is inverted automatically.</span>
          </div>
          <input ref={file} type="file" accept="image/*,.heic,.heif" hidden onChange={e => {
            const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
            el.value = '';
            if (f) app.importFile(f);
          }} />
        </div>
      )}
      {(showsSize(tool) || showsWater(tool) || showsPigment(tool)) && (
        <div class="flyout-section flyout-sliders">
          {showsSize(tool) && <Slider label="Size" value={params.size} onInput={v => set({ size: v })} />}
          {showsWater(tool) && <Slider label="Water" value={params.water} onInput={v => set({ water: v })} />}
          {showsPigment(tool) && <Slider label="Pigment" value={params.load} onInput={v => set({ load: v })} />}
        </div>
      )}
    </div>
  );
}
