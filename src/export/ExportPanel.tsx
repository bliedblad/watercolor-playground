import { useEffect, useRef } from 'preact/hooks';
import { useApp } from '../app/context';
import { PROJECT_EXT } from '../project/format';
import { Icon } from '../ui/Icon';
import { Panel } from '../ui/Panel';
import { Seg } from '../ui/Seg';
import { Slider } from '../ui/Slider';
import { BACKGROUNDS, FORMATS } from './ExportStore';

export function ExportPanel() {
  const app = useApp();
  const ex = app.exporter;
  const s = ex.settings.value;
  const [w, h] = app.docSize.value;
  const project = app.project;
  const gallery = app.gallery;
  const busy = project.busy.value;
  const galleryBusy = gallery.busy.value;
  const items = gallery.items.value;
  const file = useRef<HTMLInputElement>(null);
  const open = app.popover.value === 'save';
  // ⌘O asks for the picker; the input lives here
  const request = project.openRequest.value;
  useEffect(() => { if (request) file.current?.click(); }, [request]);
  useEffect(() => { if (open) void gallery.refresh(); }, [open, gallery]);
  return (
    <Panel class="popover export" open={open} role="dialog" label="File">
      <div class="field export-image"><span>Export image</span>
        <p class="sub">{`Download or share this artwork. ${w} × ${h} px; reference image is never included. Line art is included when it is showing.`}</p>
        <div class="field"><span>Background</span>
          <Seg value={s.background} onChange={background => ex.set({ background })}
            options={BACKGROUNDS.map(b => ({ ...b, disabled: b.id === 'transparent' && s.format === 'jpeg' }))} />
        </div>
        <div class="field"><span>Paper texture</span>
          <Seg value={s.texture} onChange={texture => ex.set({ texture })} title={`Relief and fibres of the ${app.paper.value.name} paper`}
            options={[{ id: true, label: 'Textured', disabled: s.background === 'transparent' }, { id: false, label: 'Flat', disabled: s.background === 'transparent' }]} />
        </div>
        <div class="field"><span>Format</span><Seg options={FORMATS} value={s.format} onChange={format => ex.set({ format })} /></div>
        <Slider label="Quality" min={0.5} max={1} value={s.quality} hidden={s.format === 'png'} onInput={quality => ex.set({ quality })} />
        <div class="export-buttons">
          <button class="primary" onClick={() => void ex.save()}>Download</button>
          <button class="import" onClick={() => void ex.share()}>
            <Icon name="share" size={16} /><span>Share image</span>
          </button>
          <button class="import" onClick={() => void ex.shareLink()}>
            <Icon name="link" size={16} /><span>Share link</span>
          </button>
        </div>
      </div>
      <div class="field project"><span>Project</span>
        <div class="project-buttons">
          <button class="primary" disabled={busy !== null} onClick={() => void project.save()}>
            {busy === 'saving' ? 'Saving…' : `Save project (.${PROJECT_EXT})`}
          </button>
          <button class="import" disabled={busy !== null} onClick={() => file.current?.click()}>
            <Icon name="folder" size={16} /><span>{busy === 'opening' ? 'Opening…' : 'Open project…'}</span>
          </button>
        </div>
        <p class="note">A project file keeps the wet paint, paper, reference and line art so you can carry on later (⌘S / ⌘O). Undo history is not saved.</p>
      </div>
      <div class="field gallery"><span>My Gallery</span>
        <button class="primary" disabled={busy !== null || galleryBusy !== null} onClick={() => void gallery.save()}>
          {galleryBusy === 'saving' ? 'Saving…' : 'Save to Gallery'}
        </button>
        {items.length > 0
          ? <div class="gallery-grid">
              {items.map(item => (
                <div class="gallery-item" key={item.id}>
                  <button class="gallery-thumb" title="Open this painting" disabled={busy !== null || galleryBusy !== null}
                    onClick={() => void gallery.open(item.id)}>
                    <img src={item.thumbUrl} alt="" />
                  </button>
                  <button class="gallery-del" title="Delete from gallery" onClick={e => { e.stopPropagation(); void gallery.remove(item.id); }}>×</button>
                </div>
              ))}
            </div>
          : <p class="note">Saved artwork appears here after you tap Save to Gallery.</p>}
      </div>
      <input ref={file} type="file" accept={`.${PROJECT_EXT}`} hidden onChange={e => {
        const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
        el.value = '';
        if (f) void project.open(f);
      }} />
    </Panel>
  );
}
