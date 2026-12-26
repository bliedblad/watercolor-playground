const BRIDGE_ID = 'ios-undo-bridge';
const BASELINE_TOKEN = '0';
const NATIVE_HISTORY_BURST_MS = 120;

export interface IosUndoBridgeHandlers {
  canUndo(): boolean;
  canRedo(): boolean;
  undo(): void;
  redo(): void;
}

let handlers: IosUndoBridgeHandlers = {
  canUndo: () => false,
  canRedo: () => false,
  undo: () => {},
  redo: () => {},
};

let bridge: HTMLDivElement | null = null;
let syncingBridge = false;
let applyingNativeHistory = false;
let suppressNativeHistory = 0;
let pendingRecord = false;
let reclaimTimer = 0;
let bridgeReady = false;
let stepSeq = 0;
let tokenStack = [BASELINE_TOKEN];
let tokenRedo: string[] = [];
let nativeHistoryLockUntil = 0;

function nativeHistorySuppressed() {
  return suppressNativeHistory > 0;
}

function confirmModalOpen() {
  return !!document.querySelector('[data-confirm-modal]:not([hidden])');
}

function isBridge(el: EventTarget | null): boolean {
  return !!(el instanceof Element && (el.id === BRIDGE_ID || el.closest('#' + BRIDGE_ID)));
}

function realControlBusy() {
  if (confirmModalOpen()) return true;
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return false;
  if (isBridge(el)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return false;
}

function canFocusBridge() {
  return !realControlBusy();
}

function expectedToken() {
  return tokenStack.length ? tokenStack[tokenStack.length - 1] : BASELINE_TOKEN;
}

function placeCaretAtEnd(el: HTMLElement | null) {
  if (!el) return;
  const sel = window.getSelection?.();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

function selectAllContents(el: HTMLElement | null) {
  if (!el) return;
  const sel = window.getSelection?.();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(range);
}

function applyBridgeAttrs(el: HTMLDivElement) {
  el.id = BRIDGE_ID;
  el.setAttribute('contenteditable', 'true');
  el.setAttribute('inputmode', 'none');
  el.setAttribute('autocapitalize', 'off');
  el.setAttribute('autocomplete', 'off');
  el.setAttribute('autocorrect', 'off');
  el.setAttribute('spellcheck', 'false');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('tabindex', '-1');
  el.style.cssText = [
    'position:fixed',
    'left:-9999px',
    'top:0',
    'width:1px',
    'height:1px',
    'opacity:0',
    'pointer-events:none',
    'overflow:hidden',
    'user-select:text',
    '-webkit-user-select:text',
  ].join(';');
}

function resetTokenState() {
  stepSeq = 0;
  tokenStack = [BASELINE_TOKEN];
  tokenRedo = [];
}

function popTokenForUndo() {
  if (tokenStack.length > 1) tokenRedo.push(tokenStack.pop()!);
}

function pushTokenForRedo() {
  if (tokenRedo.length) tokenStack.push(tokenRedo.pop()!);
}

function isBridgeEvent(ev: Event) {
  if (!bridge || !ev) return false;
  return ev.target === bridge || isBridge(ev.target) || document.activeElement === bridge;
}

function applyNativeHistoryEvent(ev: InputEvent) {
  if (nativeHistorySuppressed()) return;
  const type = ev.inputType;
  if (type === 'historyUndo' && !handlers.canUndo()) return;
  if (type === 'historyRedo' && !handlers.canRedo()) return;
  const now = Date.now();
  if (now < nativeHistoryLockUntil) {
    if (ev.cancelable) ev.preventDefault();
    return;
  }
  nativeHistoryLockUntil = now + NATIVE_HISTORY_BURST_MS;
  applyingNativeHistory = true;
  try {
    if (type === 'historyUndo') {
      handlers.undo();
      popTokenForUndo();
    } else {
      handlers.redo();
      pushTokenForRedo();
    }
  } finally {
    applyingNativeHistory = false;
  }
}

function onBridgeBeforeInput(ev: Event) {
  if (!isBridgeEvent(ev)) return;
  if (syncingBridge) return;
  const input = ev as InputEvent;
  const type = input.inputType;
  if (type === 'historyUndo' || type === 'historyRedo') {
    applyNativeHistoryEvent(input);
    return;
  }
  ev.preventDefault();
}

function onBridgeInput(ev: Event) {
  if (syncingBridge || nativeHistorySuppressed() || applyingNativeHistory) return;
  if (!bridge) return;
  if (!isBridgeEvent(ev)) return;
  // Native history is handled only in beforeinput so a later input event
  // cannot call undo() / redo() a second time.
}

function createBridge() {
  const existing = document.getElementById(BRIDGE_ID);
  if (existing?.parentNode) existing.parentNode.removeChild(existing);
  const el = document.createElement('div');
  applyBridgeAttrs(el);
  el.textContent = BASELINE_TOKEN;
  document.body.appendChild(el);
  bridge = el;
  return el;
}

function ensureBridge() {
  if (bridge?.isConnected) return bridge;
  return createBridge();
}

function focusBridge() {
  const el = ensureBridge();
  if (!canFocusBridge()) return false;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
  placeCaretAtEnd(el);
  return document.activeElement === el;
}

function breakOpenTypingCommand(el: HTMLElement) {
  try { el.blur(); } catch { /* already blurred */ }
  if (!canFocusBridge() && document.activeElement !== el) return false;
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
  return document.activeElement === el;
}

function replaceBridgeToken(token: string) {
  const el = ensureBridge();
  if (!focusBridge()) {
    pendingRecord = true;
    return false;
  }
  if (!breakOpenTypingCommand(el)) {
    pendingRecord = true;
    return false;
  }
  pendingRecord = false;
  syncingBridge = true;
  try {
    selectAllContents(el);
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, token);
    } catch {
      ok = false;
    }
    if (!ok) el.textContent = token;
    placeCaretAtEnd(el);
  } finally {
    syncingBridge = false;
  }
  return true;
}

function insertSyntheticStep(reuseToken = false) {
  let token = expectedToken();
  if (!reuseToken) {
    stepSeq += 1;
    token = String(stepSeq);
    tokenStack.push(token);
    tokenRedo = [];
  }
  return replaceBridgeToken(token);
}

function scheduleReclaim() {
  if (reclaimTimer) clearTimeout(reclaimTimer);
  reclaimTimer = window.setTimeout(() => {
    reclaimTimer = 0;
    if (!canFocusBridge()) return;
    if (pendingRecord) insertSyntheticStep(true);
    else if (handlers.canUndo() || handlers.canRedo()) focusBridge();
  }, 0);
}

export function bindIosUndoBridge(next: IosUndoBridgeHandlers) {
  handlers = next;
}

export function isIosUndoBridgeFocused() {
  return !!(bridge && document.activeElement === bridge);
}

export function setupIosUndoBridge() {
  ensureBridge();
  if (bridgeReady) return;
  bridgeReady = true;
  document.addEventListener('beforeinput', onBridgeBeforeInput, true);
  document.addEventListener('input', onBridgeInput, true);
  document.addEventListener('focusout', scheduleReclaim, true);
  document.addEventListener('pointerup', scheduleReclaim, true);
}

export function recordBridgeUndoStep() {
  ensureBridge();
  insertSyntheticStep();
}

export function syncBridgeAfterAppUndo() {
  if (applyingNativeHistory) return;
  if (!handlers.canUndo() && !handlers.canRedo()) resetIosUndoBridge();
}

export function syncBridgeAfterAppRedo() {
  // App Redo must never synthesize a native historyRedo event.
}

export function resetIosUndoBridge() {
  pendingRecord = false;
  resetTokenState();
  createBridge();
}

export function suppressIosUndoBridgeHistory(on: boolean) {
  if (on) suppressNativeHistory += 1;
  else suppressNativeHistory = Math.max(0, suppressNativeHistory - 1);
}
