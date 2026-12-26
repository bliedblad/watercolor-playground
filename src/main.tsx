import { render } from 'preact';
import { App } from './app/App';
import { setupIosUndoBridge } from './app/ios-undo-bridge';
import { setupUpdateChecks } from './app/update';
import './styles.css';

function whenLaunchReady(fn: () => void) {
  if (window.watercolorLaunch) { fn(); return; }
  const start = Date.now();
  const timer = window.setInterval(() => {
    if (window.watercolorLaunch || Date.now() - start > 2000) {
      clearInterval(timer);
      fn();
    }
  }, 10);
}

whenLaunchReady(() => {
  window.watercolorLaunch?.assets();
  setupIosUndoBridge();
  setupUpdateChecks();
});

render(<App />, document.getElementById('root')!);
