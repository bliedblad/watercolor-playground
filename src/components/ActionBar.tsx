import { useEffect } from 'preact/hooks';
import { useApp } from '../app/context';
import type { PopoverId } from '../app/store';
import { Icon } from '../ui/Icon';
import { Panel } from '../ui/Panel';

function Action({ icon, label, title, ariaLabel, onClick, disabled, danger, popover }: {
  icon: string; label: string; title: string; ariaLabel?: string; onClick(): void; disabled?: boolean; danger?: boolean; popover?: PopoverId;
}) {
  const app = useApp();
  const on = popover !== undefined && app.popover.value === popover;
  return (
    <button class={`${on ? 'on' : ''}${danger ? ' danger' : ''}`} title={title} aria-label={ariaLabel} disabled={disabled} onClick={onClick}
      aria-expanded={popover !== undefined ? on : undefined}>
      <Icon name={icon} /><span>{label}</span>
    </button>
  );
}

export function ActionBar() {
  const app = useApp();
  const historyEmpty = app.history.value.list.length === 0;
  const historyOpen = app.popover.value === 'history';
  useEffect(() => {
    if (historyEmpty && historyOpen) app.closePopovers();
  }, [app, historyEmpty, historyOpen]);
  return (
    <Panel class="actions">
      <div class="actions-zone actions-left">
        <Action icon="menu" label="File" title="File: export, share, save or open project" popover="save" onClick={() => app.togglePopover('save')} />
      </div>
      <div class="actions-zone actions-center">
        <Action icon="undo" label="Undo" title="Undo (⌘Z)" disabled={!app.canUndo.value} onClick={() => app.undo()} />
        <Action icon="redo" label="Redo" title="Redo (⇧⌘Z)" disabled={!app.canRedo.value} onClick={() => app.redo()} />
        <Action icon="history" label="History" title="History: every step, click one to go back or forward to it" disabled={historyEmpty} popover="history" onClick={() => app.togglePopover('history')} />
        <Action icon="clear" label="Clear" title="Clear the paper" disabled={!app.hasPaint.value} onClick={() => app.clear()} />
      </div>
      <div class="actions-zone actions-right">
        <Action icon="paper" label="Paper" title="Paper texture: swap the sheet at any time" popover="paper" onClick={() => app.togglePopover('paper')} />
        <Action icon="image" label="Images" title="Images (reference, line art, and gallery)" ariaLabel="Images (reference, line art, and gallery)" popover="reference" onClick={() => app.togglePopover('reference')} />
        <Action icon="sliders" label="Settings" title="Settings" popover="settings" onClick={() => app.togglePopover('settings')} />
      </div>
    </Panel>
  );
}
