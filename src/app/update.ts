const BUILD_VERSION = typeof __WATERCOLOR_BUILD_VERSION__ === 'string' ? __WATERCOLOR_BUILD_VERSION__ : 'dev';
const APP_VERSION = typeof __WATERCOLOR_APP_VERSION__ === 'string' ? __WATERCOLOR_APP_VERSION__ : '0.0.0';
const CHECK_GAP_MS = 1500;
const FETCH_TIMEOUT_MS = 4000;
const UPDATE_MIN_MS = 1000;
const UPDATE_FALLBACK_MS = 9000;
const RELOAD_KEY = 'watercolor-update-reload';
const DISMISS_KEY = 'watercolor-update-dismissed';

interface RemoteVersion {
  version: string;
  appVersion?: string;
  builtAt?: string;
}

let lastCheckAt = 0;
let checking = false;
let updating = false;
let promptVersion: string | null = null;
let resumeTimer = 0;

async function waitForLaunchApi() {
  if (window.watercolorLaunch) return window.watercolorLaunch;
  const started = Date.now();
  while (!window.watercolorLaunch && Date.now() - started < 2000) await wait(20);
  return window.watercolorLaunch;
}

function alreadyReloaded(version: string) {
  try {
    return sessionStorage.getItem(RELOAD_KEY) === version;
  } catch {
    return false;
  }
}

function markReloaded(version: string) {
  try {
    sessionStorage.setItem(RELOAD_KEY, version);
  } catch { /* private browsing */ }
}

function alreadyDismissed(version: string) {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === version;
  } catch {
    return false;
  }
}

function markDismissed(version: string) {
  try {
    sessionStorage.setItem(DISMISS_KEY, version);
  } catch { /* private browsing */ }
}

async function fetchRemoteVersion(): Promise<RemoteVersion | null> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = window.setTimeout(() => { controller?.abort(); }, FETCH_TIMEOUT_MS);
  try {
    const response = await fetch('./version.json?t=' + Date.now(), {
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!response.ok) return null;
    const data = await response.json() as RemoteVersion;
    if (!data || typeof data.version !== 'string' || !data.version) return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function wait(ms: number) {
  return new Promise<void>(resolve => { window.setTimeout(resolve, ms); });
}

async function waitForControllerChange(timeoutMs: number) {
  if (!('serviceWorker' in navigator)) return;
  await new Promise<void>(resolve => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', done);
      resolve();
    };
    navigator.serviceWorker.addEventListener('controllerchange', done);
    window.setTimeout(done, timeoutMs);
  });
}

async function activateWaitingWorker(registration: ServiceWorkerRegistration | null) {
  if (!registration) return;
  const pending = registration.waiting || registration.installing;
  if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  if (registration.installing) {
    registration.installing.addEventListener('statechange', () => {
      if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      if (registration.installing && registration.installing.state === 'installed' && registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    });
  }
  if (pending && pending.state === 'installed' && registration.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
}

function remoteAppVersion(remote: RemoteVersion | null) {
  return remote && typeof remote.appVersion === 'string' ? remote.appVersion : '';
}

function updateSplashLabel(remote: RemoteVersion | null) {
  const next = remoteAppVersion(remote);
  if (next && next !== APP_VERSION) return 'Updating from ' + APP_VERSION + ' to ' + next + '...';
  return 'Updating Watercolor...';
}

function updateModalBody(remote: RemoteVersion) {
  const next = remoteAppVersion(remote);
  if (next && next !== APP_VERSION) {
    return 'Watercolor ' + next + ' is ready (you\'re on ' + APP_VERSION + '). Updating will reload the app and clear any unsaved work on the canvas.';
  }
  return 'A newer version of Watercolor is ready (' + APP_VERSION + '). Updating will reload the app and clear any unsaved work on the canvas.';
}

function confirmOpen() {
  const el = document.getElementById('update-backdrop');
  return !!(el && !el.hidden);
}

function closeConfirm() {
  const el = document.getElementById('update-backdrop');
  if (el) el.hidden = true;
}

function openConfirm(opts: { title: string; body: string; onCancel(): void; onConfirm(): void }) {
  let backdrop = document.getElementById('update-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'update-backdrop';
    backdrop.className = 'confirm-backdrop';
    backdrop.setAttribute('data-confirm-modal', '');
    backdrop.innerHTML = `
      <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="update-title" aria-describedby="update-body">
        <h2 id="update-title"></h2>
        <p id="update-body"></p>
        <div class="confirm-actions">
          <button type="button" class="confirm-cancel" id="update-later">Later</button>
          <button type="button" class="confirm-ok" id="update-now">Update</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
  }
  backdrop.hidden = false;
  const title = document.getElementById('update-title');
  const body = document.getElementById('update-body');
  if (title) title.textContent = opts.title;
  if (body) body.textContent = opts.body;
  const later = document.getElementById('update-later');
  const now = document.getElementById('update-now');
  if (later) later.onclick = () => { closeConfirm(); opts.onCancel(); };
  if (now) now.onclick = () => { closeConfirm(); opts.onConfirm(); };
}

async function applyUpdate(remote: RemoteVersion) {
  if (updating) return;
  updating = true;
  const remoteVersion = remote.version;
  const label = updateSplashLabel(remote);
  markReloaded(remoteVersion);
  const api = await waitForLaunchApi();
  api?.updating(label);
  const startedAt = Date.now();

  const finishReload = async () => {
    const remain = Math.max(0, UPDATE_MIN_MS - (Date.now() - startedAt));
    if (remain) await wait(remain);
    window.location.reload();
  };

  const fallback = window.setTimeout(() => { void finishReload(); }, UPDATE_FALLBACK_MS);

  try {
    api?.updateProgress(34, label);
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration('./')
        || await navigator.serviceWorker.getRegistration()
        || null;
      api?.updateProgress(62, label);
      if (registration) {
        await registration.update();
        await activateWaitingWorker(registration);
        await waitForControllerChange(UPDATE_FALLBACK_MS - 400);
        await activateWaitingWorker(registration);
      }
    }
    api?.updateProgress(100, label);
    clearTimeout(fallback);
    await finishReload();
  } catch {
    clearTimeout(fallback);
    updating = false;
    api?.updateFailed();
  }
}

function promptUpdate(remote: RemoteVersion) {
  const remoteVersion = remote.version;
  if (promptVersion === remoteVersion && confirmOpen()) return;
  promptVersion = remoteVersion;
  openConfirm({
    title: 'Update available',
    body: updateModalBody(remote),
    onCancel: () => {
      markDismissed(remoteVersion);
      promptVersion = null;
    },
    onConfirm: () => {
      promptVersion = null;
      void applyUpdate(remote);
    },
  });
}

export async function checkForUpdate(force: boolean, mode: 'initial' | 'resume') {
  if (updating || checking) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_GAP_MS) return;
  checking = true;
  lastCheckAt = now;
  try {
    let remote = await fetchRemoteVersion();
    if (!remote && mode === 'initial') {
      await wait(250);
      remote = await fetchRemoteVersion();
    }
    if (!remote) return;
    if (remote.version === BUILD_VERSION) return;
    if (alreadyReloaded(remote.version)) return;
    if (mode === 'initial') {
      await applyUpdate(remote);
      return;
    }
    if (alreadyDismissed(remote.version)) return;
    if (confirmOpen()) return;
    promptUpdate(remote);
  } finally {
    checking = false;
  }
}

function scheduleResumeCheck() {
  window.clearTimeout(resumeTimer);
  resumeTimer = window.setTimeout(() => { void checkForUpdate(false, 'resume'); }, 400);
}

export function setupUpdateChecks() {
  void checkForUpdate(true, 'initial').finally(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleResumeCheck();
  });
  window.addEventListener('online', () => { scheduleResumeCheck(); });
}

export { BUILD_VERSION, APP_VERSION };
