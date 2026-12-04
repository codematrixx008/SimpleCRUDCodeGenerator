import { useEffect, useRef, useState } from 'react';
import type { MenuItem } from '../../types/ui';

/** Dropdown menu entries; `'-'` renders a separator. */
export type MenuEntry = MenuItem | '-';

interface MenuProps {
  label: string;
  items: MenuEntry[];
  className?: string;
}

export default function Menu({ label, items, className = '' }: MenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const handler = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      if (ref.current?.contains(document.activeElement)) buttonRef.current?.focus();
    };
    window.addEventListener('pointerdown', handler);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div className={'menu ' + className} ref={ref}>
      <button ref={buttonRef} className="menu-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label}
      </button>
      {open && (
        <div className="menu-pop">
          {items.map((item, i) => {
            if (item === '-' || item.separator) {
              return <div key={i} className="menu-sep" />;
            }
            return (
              <button
                key={i}
                className="menu-item"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
              >
                <span>
                  {item.checked !== undefined && (
                    <span className="tick">{item.checked ? '✓' : ''}</span>
                  )}
                  {item.label}
                </span>
                {item.shortcut && <kbd>{item.shortcut}</kbd>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
