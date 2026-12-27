import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../app/context';
import { ENGINE_TOOLS, PANEL_TOOLS } from '../app/registry';
import { mixToHex } from '../engine/spectral';
import { customEntry, THEMES, type PaletteEntry } from '../palette';
import { Icon } from '../ui/Icon';
import { Panel } from '../ui/Panel';
import { ToolFlyout } from './ToolFlyout';

const TOOLS = [...ENGINE_TOOLS.map(t => ({ ...t, icon: t.id as string })), ...PANEL_TOOLS];

/** Dab-like swatch: masstone at the centre, diluted towards the rim. */
function swatchBackground(e: PaletteEntry): string {
  if (e.pigment.white) return `radial-gradient(circle at 40% 38%, #fff, ${e.hex} 70%)`;
  const at = (c: number) => mixToHex([{ pigment: e.pigment, amount: c }]);
  return `radial-gradient(circle at 42% 40%, ${at(0.55)}, ${at(1)} 55%, ${at(1.25)} 72%, ${at(0.7)} 100%)`;
}

const shortcut = (i: number, last: number) => (i < 9 ? ` (${i + 1})` : i === last ? ' (0)' : '');

export function Palette() {
  const app = useApp();
  const current = app.current.value;
  const palette = app.palette.value;
  const custom = current.name === 'Custom';
  const shown = app.shownTool.value;
  const tool = TOOLS.find(t => t.id === shown) ?? TOOLS[0];
  const flyout = app.toolFlyoutOpen.value;
  const themes = app.themesOpen.value;
  const themeId = app.theme.value.id;
  const root = useRef<HTMLDivElement>(null);
  const [balloon, setBalloon] = useState<string | null>(null);
  const [balloonOn, setBalloonOn] = useState(false);
  const balloonTimer = useRef(0);

  const showColorName = (name: string) => {
    setBalloon(name);
    setBalloonOn(true);
    window.clearTimeout(balloonTimer.current);
    balloonTimer.current = window.setTimeout(() => setBalloonOn(false), 1400);
  };

  useEffect(() => () => window.clearTimeout(balloonTimer.current), []);

  useEffect(() => {
    if (!themes) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (root.current?.contains(t)) return;
      app.toggleThemes(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [themes, app]);

  return (
    <>
      <ToolFlyout />
      {balloon && <div class={`color-balloon${balloonOn ? ' on' : ''}`} aria-live="polite">{balloon}</div>}
      <Panel class="palette palette-bar" role="complementary" label="Color bar">
        <div class="palette-cluster" ref={root}>
          <button type="button" class={`tool-btn${flyout ? ' on' : ''}`} title="Tools" aria-label={`${tool.label} tool`}
            aria-haspopup="dialog" aria-expanded={flyout} onClick={() => app.toggleToolFlyout()}>
            <Icon name={tool.icon} size={22} />
            <span>{tool.label}</span>
          </button>
          <div class="palette-row">
            <div class="swatches" role="listbox" aria-label="Pigments">
              {palette.map((e, i) => {
                const on = e.name === current.name && e.hex.toLowerCase() === current.hex.toLowerCase();
                return <button key={`${e.name}-${e.hex}`} class={`swatch${on ? ' on' : ''}`} role="option" aria-selected={on}
                  title={e.name + shortcut(i, palette.length - 1)}
                  style={{ background: swatchBackground(e) }} onClick={() => { app.choose(e); showColorName(e.name); }} />;
              })}
            </div>
            <label class={`swatch custom color-wheel${custom ? ' on' : ''}`} title="Custom pigment"
              style={custom ? { background: swatchBackground(current) } : undefined}>
              <input type="color" value={current.hex} onInput={e => {
                const next = customEntry((e.currentTarget as HTMLInputElement).value);
                app.choose(next);
                showColorName(next.name);
              }} />
            </label>
          </div>
          <button type="button" class={`themes-toggle${themes ? ' on' : ''}`} title="Color Theme" aria-label="Color Theme"
            aria-haspopup="true" aria-expanded={themes} onClick={() => app.toggleThemes()}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="4" y="5" width="7" height="14" rx="2"/>
              <path d="M11 7.2 15.6 5.6a2 2 0 0 1 2.5 1.2l2.1 5.9a2 2 0 0 1-1.2 2.5L11 18.2"/>
              <path d="M11 12.2l6.2 1.8a2 2 0 0 1 1.3 2.5l-.8 2.6a2 2 0 0 1-2.5 1.3L11 19"/>
              <circle cx="7.5" cy="15.8" r="0.9" fill="currentColor" stroke="none"/>
            </svg>
            <span>Color Theme</span>
          </button>
          <div class="themes-pop" hidden={!themes} role="dialog" aria-label="Color Themes">
            {THEMES.map(t => (
              <button key={t.id} type="button" class={`theme-choice${t.id === themeId ? ' on' : ''}`}
                onClick={() => app.setTheme(t.id)}>{t.label}</button>
            ))}
          </div>
        </div>
      </Panel>
    </>
  );
}
