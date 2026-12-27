import { APP_VERSION } from '../app/update';
import { useApp } from '../app/context';
import { Panel } from '../ui/Panel';
import { Seg } from '../ui/Seg';

export function SettingsPanel() {
  const app = useApp();
  return (
    <Panel class="settings" open={app.popover.value === 'settings'}>
      <div class="slider hand-row" title="Paint with your hand in front of the camera: pinch to paint, rest on a button to press it">
        <span>Hand</span>
        <Seg label="Hand painting" options={[{ id: false, label: 'Off' }, { id: true, label: 'On' }]}
          value={app.handEnabled.value} onChange={v => void app.setHandMode(v)} />
      </div>
      {app.handStatus.value === 'loading' && <span class="note">Starting the camera and loading the hand model…</span>}
      <div class="slider hand-row" title="On: ignore finger touches so pinch, pan, and a resting palm never leave stray marks. Off: a finger paints with the selected tool and pigment. Apple Pencil, mouse, and camera hand tracking still paint.">
        <span>Stylus</span>
        <Seg label="Stylus only" options={[{ id: false, label: 'Off' }, { id: true, label: 'On' }]}
          value={app.stylusOnly.value.on} onChange={v => app.setStylusOnly(v)} />
      </div>
      <p class="settings-version">Version {APP_VERSION}</p>
    </Panel>
  );
}
