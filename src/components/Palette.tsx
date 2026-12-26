import { useEffect, useRef } from 'preact/hooks';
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
                  style={{ background: swatchBackground(e) }} onClick={() => app.choose(e)} />;
              })}
            </div>
            <label class={`swatch custom color-wheel${custom ? ' on' : ''}`} title="Custom pigment"
              style={custom ? { background: swatchBackground(current) } : undefined}>
              <input type="color" value={current.hex} onInput={e => app.choose(customEntry((e.currentTarget as HTMLInputElement).value))} />
            </label>
          </div>
          <button type="button" class={`themes-toggle${themes ? ' on' : ''}`} title="Color Theme" aria-label="Color Theme"
            aria-haspopup="true" aria-expanded={themes} onClick={() => app.toggleThemes()}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path fill="#f3e6c8" stroke="#8a7350" stroke-width="1.1" d="M12.1 3.4c-4.9 0-8.8 3.5-8.8 8.1 0 4.5 3.6 8.1 8.3 8.1 1.3 0 2.1-.7 2.1-1.7 0-.5-.2-.9-.5-1.3-.3-.3-.5-.7-.5-1.2 0-.9.7-1.6 1.7-1.6h1.9c2.6 0 4.6-1.9 4.6-4.4 0-3.4-3.8-6-8.8-6Z" />
              <circle cx="8.1" cy="9.1" r="1.45" fill="#e0301e" />
              <circle cx="11.6" cy="7.3" r="1.45" fill="#f6d409" />
              <circle cx="15.2" cy="8.8" r="1.45" fill="#0e5a9c" />
              <circle cx="8.6" cy="13.1" r="1.45" fill="#4f7d2a" />
              <circle cx="12.4" cy="12.2" r="1.45" fill="#4b2c7a" />
            </svg>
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
