import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface ModalProps {
  labelId: string;
  compact?: boolean;
  wide?: boolean;
  className?: string;
  maximized?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export default function Modal({ labelId, compact, wide, className, maximized, onClose, children }: ModalProps) {
  const surface = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const opener = document.activeElement;
    const dialog = surface.current;
    const initial = dialog?.querySelector<HTMLElement>('[data-initial-focus]') ?? dialog;
    initial?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="modal-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div
        ref={surface}
        className={`${compact ? 'modal dialog' : wide ? 'modal modal-wide' : 'modal'}${className ? ` ${className}` : ''}${maximized ? ' modal-maximized' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelId}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
            'button, input, select, textarea, summary, a[href], [tabindex]'
          )).filter((item) => item.tabIndex >= 0 && !item.matches(':disabled') && item.getClientRects().length > 0);
          const first = items[0] ?? event.currentTarget;
          const last = items[items.length - 1] ?? first;
          const active = document.activeElement;
          if (active === event.currentTarget ||
            (event.shiftKey && active === first) || (!event.shiftKey && active === last)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
