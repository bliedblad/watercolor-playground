import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../app/context';
import { ENGINE_TOOLS, PANEL_TOOLS } from '../app/registry';
import { resizeTick } from '../app/resize';
import { showToast } from '../app/toast';
import type { Brush } from '../engine/brushes';
import type { Params } from '../engine/Engine';
import { Icon } from '../ui/Icon';
import { drawStroke } from '../ui/preview';
import { Slider } from '../ui/Slider';

const TOOLS = [...ENGINE_TOOLS.map(t => ({ ...t, icon: t.id as string })), ...PANEL_TOOLS];

const usesBrushTip = (tool: string) => tool === 'brush' || tool === 'water' || tool === 'lift';
const showsSize = (tool: string) => tool === 'brush' || tool === 'water' || tool === 'pen' || tool === 'lift';
const showsWater = (tool: string) => tool === 'brush' || tool === 'water';
const showsPigment = (tool: string) => tool === 'brush';

function BrushCard({ brush, hex, selected, visible, onPick, onRemove }: {
  brush: Brush; hex: string; selected: boolean; visible: boolean; onPick(): void; onRemove(): void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tick = resizeTick.value;
  useEffect(() => { drawStroke(canvas.current!, brush, hex); }, [brush, hex, tick]);
  useEffect(() => {
    if (!selected || !visible) return;
    const card = el.current, box = card?.parentElement;
    if (!card || !box) return;
    const boxRect = box.getBoundingClientRect(), cardRect = card.getBoundingClientRect();
    if (cardRect.top < boxRect.top) box.scrollTop -= boxRect.top - cardRect.top;
    else if (cardRect.bottom > boxRect.bottom) box.scrollTop += cardRect.bottom - boxRect.bottom;
  }, [selected, visible]);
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
  const params = app.params.value;
  const file = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const strokes = useRef<HTMLDivElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const active = TOOLS.find(t => t.id === tool) ?? TOOLS[0];
  const panelEntry = app.panelTools.get(tool);
  const panel = panelEntry?.tool ?? null;
  const busy = panel?.busy.value ?? false;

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
      if ((e.target as HTMLElement | null)?.closest?.('.tool-btn, .palette, .tool-stop-pill')) return;
      app.toggleToolFlyout(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open, app]);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [tool, open]);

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
    <>
      <div ref={root} class="panel tool-flyout" hidden={!open} role="dialog" aria-label="Tools">
        <div class="flyout-section flyout-tools">
          <span class="flyout-label">Tools</span>
          <div class="tool-pick-row" role="listbox" aria-label="Tools">
            {TOOLS.map(t => (
              <button key={t.id} class={`tool-pick${shown === t.id ? ' on' : ''}`} role="option" aria-selected={tool === t.id}
                title={`${t.label} (${t.key}): ${t.hint}`} onClick={() => app.setTool(t.id)}>
                <Icon name={t.icon} size={22} /><span>{t.label}</span>
              </button>
            ))}
            <button type="button" class="tool-pick tool-action" title="Dry sheet (D): immediately dry all wet paint so the next wash glazes cleanly on top"
              onPointerDown={e => e.preventDefault()}
              onMouseDown={e => e.preventDefault()}
              onClick={e => {
                app.dry();
                showToast('Sheet dried');
                (e.currentTarget as HTMLButtonElement).blur();
              }}>
              <Icon name="dry" size={22} /><span>Dry</span>
            </button>
          </div>
          <p class="flyout-sub">{active.sub}</p>
        </div>
        <div ref={scroller} class="flyout-scroll">
          {panelEntry && <panelEntry.def.Panel tool={panelEntry.tool} />}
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
        {panel && (
          <div class="tool-foot flyout-foot">
            <span class="status">{panel.status.value}</span>
            {busy && <button class="stop" onClick={() => panel.stop()}><Icon name="close" size={14} /><span>Stop</span></button>}
          </div>
        )}
      </div>
      {!open && busy && panel && (
        <button type="button" class="tool-stop-pill" title="Stop" onClick={() => panel.stop()}>
          <Icon name="close" size={14} /><span>Stop</span>
        </button>
      )}
    </>
  );
}
