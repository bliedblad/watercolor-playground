/** A labelled On/Off switch: caption and helper on the left, a pill with visible On/Off text on the right. */
export function Switch({ label, note, checked, disabled, title, onChange }: {
  label: string;
  note?: string;
  checked: boolean;
  disabled?: boolean;
  title?: string;
  onChange(on: boolean): void;
}) {
  return (
    <div class="switch-row" title={title}>
      <div class="switch-copy">
        <span class="switch-label">{label}</span>
        {note && <span class="switch-note">{note}</span>}
      </div>
      <button type="button" class={`switch${checked ? ' on' : ''}`} role="switch" aria-checked={checked}
        aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}>
        <span class="switch-text">{checked ? 'On' : 'Off'}</span>
        <span class="switch-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}
