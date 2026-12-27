import { useRef } from 'preact/hooks';
import { useApp } from '../app/context';
import { Icon } from '../ui/Icon';
import { Panel, PanelHead } from '../ui/Panel';
import { Seg } from '../ui/Seg';
import { Slider } from '../ui/Slider';
import { Switch } from '../ui/Switch';
import { IMAGE_ACCEPT } from './decode';

const LINE_ART_ACCEPT = 'image/*,.heic,.heif';

export function ReferencePanel() {
  const app = useApp();
  const tab = app.refTab.value;
  return (
    <Panel class="popover reference" open={app.popover.value === 'reference'} role="dialog" label="Reference and line art">
      <Seg
        label="Reference or line art"
        value={tab}
        onChange={v => { app.reference.stopAdjust(); app.lineArt.stopAdjust(); app.refTab.value = v; }}
        options={[
          { id: 'reference', label: 'Reference', title: 'A photo or sketch under the paint to work from' },
          { id: 'lineart', label: 'Line Art', title: 'Ink lines that stay on top of the paint and export with the artwork' },
        ]}
      />
      <button class="import gallery-entry" onClick={() => void app.curatedGallery.show()}>
        <Icon name="library" size={16} /><span>Browse Gallery…</span>
      </button>
      {tab === 'lineart' ? <LineArtTab /> : <ReferenceTab />}
    </Panel>
  );
}

function PlacementLinkRow() {
  const app = useApp();
  const both = app.reference.has.value && app.lineArt.has.value;
  if (!both) return null;
  const on = app.placementLinked.value;
  return (
    <div class="seg">
      <button class={on ? 'on' : ''} title="Move, scale and fit Reference and Line Art together"
        onClick={() => app.setPlacementLinked(!on)}>{on ? 'Linked' : 'Link placement'}</button>
    </div>
  );
}

function ReferenceTab() {
  const app = useApp();
  const ref = app.reference;
  const has = ref.has.value;
  const file = useRef<HTMLInputElement>(null);
  const seg = (label: string, title: string, on: boolean, click: () => void) =>
    <button class={on ? 'on' : ''} title={title} disabled={!has} onClick={click}>{label}</button>;
  return <>
    <PanelHead title="Reference" sub="Shown under the paint to work from. Never exported." />
    <button class="import" onClick={() => file.current?.click()}><Icon name="plus" size={16} /><span>{has ? 'Replace image…' : 'Import image…'}</span></button>
    <Slider label="Opacity" value={ref.opacity} disabled={!has} onInput={v => ref.setOpacity(v)} onChange={v => ref.setOpacity(v, 'commit')} />
    <div class="seg">
      {seg('Show', 'Show or hide the reference (R)', has && ref.visible, () => ref.setVisible(!ref.visible))}
      {seg('Move', 'Drag to move, drag a corner or pinch to scale', ref.adjusting.value, () => { app.lineArt.stopAdjust(); ref.setAdjust(!ref.adjusting.value); })}
      {seg('Fit', 'Fit to the paper', false, () => ref.fit())}
      {seg('Remove', 'Remove the reference', false, () => ref.remove())}
    </div>
    <Switch
      label="Trace for fill"
      note="Fill follows shapes in this image"
      title="The Fill tool finds its areas on this image instead of on the paint"
      checked={has && ref.forFill.value}
      disabled={!has}
      onChange={on => ref.useForFill(on)}
    />
    <PlacementLinkRow />
    <input ref={file} type="file" accept={IMAGE_ACCEPT} hidden onChange={e => {
      const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
      el.value = '';
      if (f) void ref.load(f);
    }} />
  </>;
}

function LineArtTab() {
  const app = useApp();
  const line = app.lineArt;
  const has = line.has.value;
  const file = useRef<HTMLInputElement>(null);
  const seg = (label: string, title: string, on: boolean, click: () => void) =>
    <button class={on ? 'on' : ''} title={title} disabled={!has} onClick={click}>{label}</button>;
  return <>
    <PanelHead title="Line Art" />
    <button class="import" onClick={() => file.current?.click()}><Icon name="plus" size={16} /><span>{has ? 'Replace line art…' : 'Import line art…'}</span></button>
    <p class="note">Stays crisp above your paint, untouched by tools, and exports with your artwork.</p>
    <Switch
      label="Trace for fill"
      note="Fill stays inside these ink lines"
      title="The Fill tool finds its areas on this line art instead of on the paint"
      checked={has && line.forFill.value}
      disabled={!has}
      onChange={on => line.useForFill(on)}
    />
    {has && <>
      <Slider label="Opacity" value={line.opacity} onInput={v => line.setOpacity(v)} onChange={v => line.setOpacity(v, 'commit')} />
      <Seg
        label="Blend"
        value={line.blend}
        onChange={blend => line.setBlend(blend)}
        options={[
          { id: 'multiply', label: 'Multiply', title: 'White drops out so paper and washes show through; dark lines stay crisp' },
          { id: 'normal', label: 'Normal', title: 'Keep the image as-is, including a transparent or opaque background' },
        ]}
      />
      <div class="seg">
        {seg(line.visible ? 'Hide' : 'Show', 'Show or hide the line art', line.visible, () => line.setVisible(!line.visible))}
        {seg('Move', 'Drag to move, drag a corner or pinch to scale', line.adjusting.value, () => { app.reference.stopAdjust(); line.setAdjust(!line.adjusting.value); })}
        {seg('Fit', 'Fit to the paper', false, () => line.fit())}
        {seg('Remove', 'Remove the line art', false, () => line.remove())}
      </div>
      <PlacementLinkRow />
    </>}
    <input ref={file} type="file" accept={LINE_ART_ACCEPT} hidden onChange={e => {
      const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
      el.value = '';
      if (f) void line.load(f);
    }} />
  </>;
}
