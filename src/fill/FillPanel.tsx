import { useApp } from '../app/context';
import { Seg } from '../ui/Seg';
import { Row, SliderRows, type SliderSpec } from '../ui/Slider';
import type { FillSettings, FillStore } from './FillStore';

const SLIDERS: SliderSpec<FillSettings>[] = [
  { key: 'tolerance', label: 'Tolerance', hint: 'How different a colour may be and still count as the same area' },
  { key: 'speed', label: 'Speed', hint: 'How fast the wash spreads' },
  { key: 'water', label: 'Water', hint: 'How wet the wash is' },
  { key: 'strength', label: 'Amount', max: 1.5, hint: 'Pigment laid down (on top of the Pigment setting)', show: s => s.mode === 'paint' },
  { key: 'soft', label: 'Soft edge', hint: 'Feather the wash at the edge of the area' },
];

const MODES: { id: FillSettings['mode']; label: string }[] = [{ id: 'paint', label: 'Paint' }, { id: 'water', label: 'Water' }];

type FillSource = 'paint' | 'reference' | 'lineart';

export function FillPanel({ tool }: { tool: FillStore }) {
  const app = useApp();
  const s = tool.settings.value;
  const ref = app.reference;
  const line = app.lineArt;
  const sources: { id: FillSource; label: string; title: string }[] = [
    { id: 'paint', label: 'Paint', title: 'Areas end where the paint changes colour' },
    ...(ref.has.value ? [{ id: 'reference' as const, label: 'Reference', title: 'Areas end at the shapes of the reference image, like tracing it' }] : []),
    ...(line.has.value ? [{ id: 'lineart' as const, label: 'Line Art', title: 'Areas stay inside the ink lines of the line art, like a coloring book' }] : []),
  ];
  const source: FillSource = line.has.value && line.forFill.value ? 'lineart' : ref.has.value && ref.forFill.value ? 'reference' : 'paint';
  const setSource = (id: FillSource) => {
    if (id === 'lineart') line.useForFill(true);
    else if (id === 'reference') ref.useForFill(true);
    else { line.useForFill(false); ref.useForFill(false); }
  };
  return (
    <div class="panel-tool-body fill">
      <div class="tool-rows">
        <Row label="Fill with"><Seg options={MODES} value={s.mode} onChange={mode => tool.set({ mode })} /></Row>
        {sources.length > 1 && <Row label="Areas from"><Seg options={sources} value={source} onChange={setSource} /></Row>}
        <SliderRows spec={SLIDERS} settings={s} onChange={p => tool.set(p)} />
      </div>
    </div>
  );
}
