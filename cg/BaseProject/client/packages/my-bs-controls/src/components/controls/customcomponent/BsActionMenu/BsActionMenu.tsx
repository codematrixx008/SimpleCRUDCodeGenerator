import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Menu, MoreHorizontal } from 'lucide-react';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';

export interface BsMenuItem { label: string; labelKey?: string; title?: string; onClick: () => void; danger?: boolean; disabled?: boolean }
interface Props { items?: BsMenuItem[]; getItems?: () => BsMenuItem[]; label?: string; compact?: boolean; align?: 'left' | 'right'; iconOnly?: boolean; hamburger?: boolean; className?: string; triggerIcon?: ReactNode; triggerClassName?: string; keyboardNavigation?: boolean; onOpenChange?: (open: boolean) => void }

export function BsActionMenu({ items = [], getItems, label = 'Menu', compact, align = 'right', iconOnly, hamburger = false, className = '', triggerIcon, triggerClassName, keyboardNavigation = false, onOpenChange }: Props) {
  const translate = useBsMessages();
  const caption = translate(`text.${label}`, label);
  const [open, setOpen] = useState(false);
  useEffect(() => { onOpenChange?.(open); }, [open, onOpenChange]);
  useEffect(() => () => onOpenChange?.(false), [onOpenChange]);
  const [menuItems, setMenuItems] = useState<BsMenuItem[]>([]);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstOrLast = useRef<'first' | 'last'>('first');
  const enabledItems = () => Array.from(container.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
  useLayoutEffect(() => {
    if (!open || !keyboardNavigation) return;
    const buttons = Array.from(container.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
    (firstOrLast.current === 'last' ? buttons.at(-1) : buttons[0])?.focus({ preventScroll: true });
    firstOrLast.current = 'first';
  }, [open, keyboardNavigation]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div className={`action-menu ${className}`} ref={container} onBlur={event => {
    if (keyboardNavigation && open && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (open && event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
      return;
    }
    if (!keyboardNavigation || event.nativeEvent.isComposing || event.defaultPrevented) return;
    if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      event.stopPropagation();
      firstOrLast.current = event.key === 'ArrowUp' ? 'last' : 'first';
      setMenuItems(getItems ? getItems() : items);
      setOpen(true);
      return;
    }
    if (open && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      const buttons = enabledItems();
      if (!buttons.length) return;
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : event.key === 'ArrowDown' ? (index + 1) % buttons.length
        : (index < 0 ? buttons.length - 1 : (index - 1 + buttons.length) % buttons.length);
      buttons[next].focus({ preventScroll: true });
    }
  }}>
    <button ref={trigger} type="button" className={triggerClassName ?? (compact ? 'section-menu-button' : 'main-menu-button')} title={iconOnly ? caption : undefined} aria-haspopup="menu" aria-expanded={open} aria-label={iconOnly ? translate('menu.options', '{{label}} options', { label: caption }) : undefined} onClick={() => { if (!open) setMenuItems(getItems ? getItems() : items); setOpen(!open); }}>
      {iconOnly ? (triggerIcon ?? (hamburger ? <Menu size={19}/> : <MoreHorizontal size={18}/>)) : <>{caption}<ChevronDown size={12} /></>}
    </button>
    {open && <div className={`dropdown-menu-panel align-${align}`} role="menu">
      {(getItems ? menuItems : items).map((item, i) => <button key={`${item.label}-${i}`} role="menuitem" type="button" title={item.title} disabled={item.disabled} className={item.danger ? 'danger-text' : ''} onClick={() => { setOpen(false); if (keyboardNavigation) trigger.current?.focus({ preventScroll: true }); item.onClick(); }}>{translate(item.labelKey ?? `text.${item.label}`, item.label)}</button>)}
    </div>}
  </div>;
}
