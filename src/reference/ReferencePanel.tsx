import { useRef } from 'preact/hooks';
import { useApp } from '../app/context';
import { Icon } from '../ui/Icon';
import { Panel, PanelHead } from '../ui/Panel';
import { Slider } from '../ui/Slider';
import { Switch } from '../ui/Switch';
import { IMAGE_ACCEPT } from './decode';

const LINE_ART_ACCEPT = 'image/*,.heic,.heif';

export function ReferencePanel() {
  const app = useApp();
  const ref = app.reference;
  const line = app.lineArt;
  const refFile = useRef<HTMLInputElement>(null);
  const lineFile = useRef<HTMLInputElement>(null);
  const either = ref.has.value || line.has.value;
  const moving = app.layersAdjusting.value;
  return (
    <Panel class="popover reference" open={app.popover.value === 'reference'} role="dialog" label="Reference and line art">
      <button class="import gallery-entry" onClick={() => void app.curatedGallery.show()}>
        <Icon name="library" size={16} /><span>Browse Gallery…</span>
      </button>

      <section class="ref-section">
        <PanelHead title="Reference" sub="Shown under the paint to work from. Never exported." />
        <button class="import" onClick={() => refFile.current?.click()}>
          <Icon name="plus" size={16} /><span>{ref.has.value ? 'Replace image…' : 'Import image…'}</span>
        </button>
        {ref.has.value && <>
          <Slider label="Opacity" value={ref.opacity} onInput={v => ref.setOpacity(v)} onChange={v => ref.setOpacity(v, 'commit')} />
          <div class="seg">
            <button class={ref.visible ? 'on' : ''} title="Show or hide the reference (R)" onClick={() => ref.setVisible(!ref.visible)}>
              {ref.visible ? 'Hide' : 'Show'}
            </button>
            <button title="Remove the reference" onClick={() => ref.remove()}>Remove</button>
          </div>
          <Switch
            label="Trace for fill"
            note="Fill follows shapes in this image"
            title="The Fill tool finds its areas on this image instead of on the paint"
            checked={ref.forFill.value}
            onChange={on => ref.useForFill(on)}
          />
        </>}
        <input ref={refFile} type="file" accept={IMAGE_ACCEPT} hidden onChange={e => {
          const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
          el.value = '';
          if (f) void app.importReference(f);
        }} />
      </section>

      <section class="ref-section">
        <PanelHead title="Line Art" sub="On top of the paint in Multiply. Exported with the artwork." />
        <button class="import" onClick={() => lineFile.current?.click()}>
          <Icon name="plus" size={16} /><span>{line.has.value ? 'Replace line art…' : 'Import line art…'}</span>
        </button>
        {line.has.value && <>
          <Slider label="Opacity" value={line.opacity} onInput={v => line.setOpacity(v)} onChange={v => line.setOpacity(v, 'commit')} />
          <div class="seg">
            <button class={line.visible ? 'on' : ''} title="Show or hide the line art" onClick={() => line.setVisible(!line.visible)}>
              {line.visible ? 'Hide' : 'Show'}
            </button>
            <button title="Remove the line art" onClick={() => line.remove()}>Remove</button>
          </div>
          <Switch
            label="Trace for fill"
            note="Fill stays inside these ink lines"
            title="The Fill tool finds its areas on this line art instead of on the paint"
            checked={line.forFill.value}
            onChange={on => line.useForFill(on)}
          />
        </>}
        <input ref={lineFile} type="file" accept={LINE_ART_ACCEPT} hidden onChange={e => {
          const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
          el.value = '';
          if (f) void app.importLineArt(f);
        }} />
      </section>

      {either && (
        <div class="seg ref-shared">
          <button class={moving ? 'on' : ''} title="Drag to move, drag a corner or pinch to scale Reference and Line Art together"
            onClick={() => app.setLayersAdjusting(!moving)}>Move</button>
          <button title="Fit Reference and Line Art to the paper" onClick={() => app.fitLayers()}>Fit</button>
        </div>
      )}
    </Panel>
  );
}
