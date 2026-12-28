import { useApp } from '../app/context';
import { Icon } from '../ui/Icon';

/** One-tap show / hide for the reference image, so iPad artists need not reopen the Images panel. */
export function ReferencePeek() {
  const app = useApp();
  const has = app.reference.has.value;
  const visible = app.reference.visible;
  if (!has) return null;
  return (
    <button class={`ref-peek${visible ? ' on' : ''}`} data-ref-peek=""
      title={visible ? 'Hide the reference image' : 'Show the reference image'}
      aria-pressed={visible}
      onClick={() => app.reference.toggleVisible()}>
      <Icon name="image" size={18} />
      <span>{visible ? 'Hide ref' : 'Show ref'}</span>
    </button>
  );
}
