import { BsButtonControl } from 'my-bs-controls';
import { useState, type ReactNode } from 'react';
import { BsAnchoredPopover } from 'my-bs-controls/popover';

export interface AppNavbarPopupState {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}

interface Props extends AppNavbarPopupState {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  width: number | string;
  triggerClassName?: string;
  popupClassName?: string;
  closeOnEscape?: boolean;
}

export function AppNavbarPopup({
  label, trigger, open, onToggle, onClose, children, width, triggerClassName = '', popupClassName = '', closeOnEscape,
}: Props) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);

  return (
    <>
      <BsButtonControl variant="secondary"
        type="button"
        ref={setAnchor}
        className={`top-action ${triggerClassName}`.trim()}
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onToggle}
      >
        {trigger}
      </BsButtonControl>
      <BsAnchoredPopover
        open={open}
        anchorEl={anchor}
        onClose={onClose}
        ariaLabel={label}
        width={width}
        placement="bottom-end"
        closeOnEscape={closeOnEscape}
        className={`app-navbar-card ${popupClassName}`.trim()}
        showCloseButton={false}
      >
        {children}
      </BsAnchoredPopover>
    </>
  );
}
