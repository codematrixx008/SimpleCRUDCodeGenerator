import { Icon } from '../ui/icons';

interface DockPinButtonProps {
  label: string;
  pinned: boolean;
  onToggle: () => void;
}

/** Shared pin control for the Designer edge docks. */
export default function DockPinButton({ label, pinned, onToggle }: DockPinButtonProps) {
  return (
    <button
      type="button"
      className={'dock-pin' + (pinned ? ' is-pinned' : '')}
      aria-label={`${pinned ? 'Auto-hide' : 'Pin'} ${label}`}
      aria-pressed={pinned}
      title={`${pinned ? 'Auto-hide' : 'Pin'} ${label}`}
      onClick={onToggle}
    >
      <Icon name="pin" />
    </button>
  );
}
