import { useEffect, useRef } from 'preact/hooks';
import { useApp } from '../app/context';
import { Icon } from '../ui/Icon';

/** Compact magnifying-glass button in the lower-right, with a zoom fly-out. */
export function ZoomControl() {
  const app = useApp();
  const pct = Math.round(app.zoom.value * 100);
  const open = app.zoomOpen.value;
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (root.current?.contains(e.target as Node)) return;
      app.toggleZoom(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open, app]);

  return (
    <div ref={root} class="zoom-chrome">
      <button type="button" class={`zoom-btn zoom-fab${open ? ' on' : ''}`} title="Zoom" aria-label="Zoom"
        aria-haspopup="dialog" aria-expanded={open} onClick={() => app.toggleZoom()}>
        <Icon name="zoom" size={18} />
      </button>
      <div class="panel zoom zoom-flyout" hidden={!open} role="dialog" aria-label="Zoom">
        <button title="Zoom out (⌘−)" aria-label="Zoom out" onClick={() => app.zoomOut()}><Icon name="minus" size={16} /></button>
        <button class="pct" title="Zoom to 100% (⇧0)" onClick={() => app.zoomTo(1)}>{pct}%</button>
        <button title="Zoom in (⌘+)" aria-label="Zoom in" onClick={() => app.zoomIn()}><Icon name="plus" size={16} /></button>
        <button class="fit" title={'Zoom to fit (⇧1)\nScroll to pan, pinch or ⌘-scroll to zoom,\nhold Space or the middle button and drag to pan'}
          aria-label="Zoom to fit" onClick={() => app.zoomToFit()}>Fit</button>
      </div>
    </div>
  );
}
