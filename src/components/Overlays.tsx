import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { useApp } from '../app/context';
import { toast } from '../app/toast';
import { ghostPath } from '../draw/ghost';
import { Icon } from '../ui/Icon';

export function Toast() {
  const text = toast.value;
  return <div class="toast" hidden={text === null} aria-live="polite">{text}</div>;
}

/** Dashed outline of where a scripted drawing (text, shape) will land. */
export function Ghost() {
  const d = ghostPath.value;
  return <svg class="ghost" style={{ display: d === null ? 'none' : '' }}><path d={d ?? ''} /></svg>;
}

/** Asks what a dropped image is for, next to where it was dropped. */
export function DropChoice() {
  const app = useApp();
  const drop = app.dropped.value;
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = el.current;
    if (!drop || !node) return;
    const r = node.getBoundingClientRect();
    node.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, drop.x - r.width / 2))}px`;
    node.style.top = `${Math.max(8, Math.min(innerHeight - r.height - 8, drop.y - r.height / 2))}px`;
  }, [drop]);
  useEffect(() => {
    if (!drop) return;
    const away = (e: PointerEvent) => { if (!el.current?.contains(e.target as Node)) app.closeDrop(); };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [drop, app]);
  return (
    <div ref={el} class="panel drop-choice" hidden={!drop} role="dialog" aria-label="Use the dropped image">
      <button onClick={() => app.resolveDrop('reference')}><Icon name="image" size={16} /><span>Use as reference</span></button>
      <button onClick={() => app.resolveDrop('lineart')}><Icon name="pen" size={16} /><span>Use as line art</span></button>
      <button onClick={() => app.resolveDrop('brush')}><Icon name="brush" size={16} /><span>Make a brush</span></button>
    </div>
  );
}

/** Asks before wiping a painted sheet. Confirming clears the canvas and undo history. */
export function ClearConfirm() {
  const app = useApp();
  const open = app.confirmClear.value;
  return (
    <div class="confirm-backdrop" hidden={!open} data-confirm-modal="" role="presentation"
      onClick={e => { if (e.target === e.currentTarget) app.cancelClear(); }}>
      <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="clear-title" aria-describedby="clear-body">
        <h2 id="clear-title">Are you sure?</h2>
        <p id="clear-body">This will clear the canvas and reset undo history.</p>
        <div class="confirm-actions">
          <button type="button" class="confirm-cancel" onClick={() => app.cancelClear()}>Cancel</button>
          <button type="button" class="confirm-ok" onClick={() => app.confirmClearNow()}>Clear</button>
        </div>
      </div>
    </div>
  );
}

/** After a reference is imported: should the Fill tool trace it? */
export function FillChoice() {
  const ref = useApp().reference;
  const ask = ref.askFill.value && ref.has.value;
  return (
    <div class="panel fill-choice" hidden={!ask} role="dialog" aria-label="Use the reference for fills">
      <p>Reference added. Use it as the tracing for fills?</p>
      <div class="row">
        <button class="on" onClick={() => ref.useForFill(true)}><Icon name="image" size={16} /><span>Trace for fills</span></button>
        <button onClick={() => ref.useForFill(false)}><span>Just a reference</span></button>
      </div>
    </div>
  );
}
