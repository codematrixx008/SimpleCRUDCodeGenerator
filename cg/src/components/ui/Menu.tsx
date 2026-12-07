import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { MenuItem } from '../../types/ui';
import { Icon, type IconName } from './icons';

type LeafEntry = (MenuItem & { icon?: IconName }) | '-';
export interface MenuSubmenu {
  label: string;
  icon?: IconName;
  disabled?: boolean;
  submenu: LeafEntry[];
}
/** A menu supports one level of grouped secondary actions. */
export type MenuEntry = LeafEntry | MenuSubmenu;

interface MenuProps {
  label: string;
  items: MenuEntry[];
  className?: string;
}

const enabledItems = (panel: HTMLElement | null) =>
  Array.from(panel?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);

function placePanel(panel: HTMLElement, anchor: HTMLElement, nested: boolean) {
  const pad = 6;
  const a = anchor.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  panel.style.maxHeight = `${Math.max(0, vh - pad * 2)}px`;
  panel.style.maxWidth = `${Math.max(0, vw - pad * 2)}px`;
  const width = panel.getBoundingClientRect().width;
  const height = panel.getBoundingClientRect().height;
  const left = nested ? (a.right + width + pad <= vw ? a.right : a.left - width) : a.left;
  const top = nested ? a.top : (a.bottom + 2 + height + pad <= vh ? a.bottom + 2 : a.top - height - 2);
  panel.style.left = `${Math.max(pad, Math.min(left, vw - width - pad))}px`;
  panel.style.top = `${Math.max(pad, Math.min(top, vh - height - pad))}px`;
}

export default function Menu({ label, items, className = '' }: MenuProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [submenuIndex, setSubmenuIndex] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const childPanel = useRef<HTMLDivElement>(null);
  const childTrigger = useRef<HTMLButtonElement | null>(null);
  const initialFocus = useRef<'first' | 'last'>('first');
  const group = submenuIndex === null ? undefined : items[submenuIndex];
  const submenu = group && group !== '-' && 'submenu' in group ? group : undefined;

  function close(restoreFocus = false) {
    setOpen(false);
    setSubmenuIndex(null);
    if (restoreFocus) trigger.current?.focus();
  }
  function closeChild() {
    childTrigger.current?.focus();
    setSubmenuIndex(null);
  }
  useLayoutEffect(() => {
    if (!open || !panel.current || !trigger.current) return;
    placePanel(panel.current, trigger.current, false);
    const choices = enabledItems(panel.current);
    choices[initialFocus.current === 'last' ? choices.length - 1 : 0]?.focus();
  }, [open]);
  useLayoutEffect(() => {
    if (submenuIndex === null || !childPanel.current || !childTrigger.current) return;
    placePanel(childPanel.current, childTrigger.current, true);
    enabledItems(childPanel.current)[0]?.focus();
  }, [submenuIndex]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const dismiss = () => close();
    const scroll = (event: Event) => {
      if (event.target !== panel.current && event.target !== childPanel.current && panel.current && trigger.current)
        placePanel(panel.current, trigger.current, false);
      if (childPanel.current && childTrigger.current) placePanel(childPanel.current, childTrigger.current, true);
    };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', scroll, true);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [open]);

  function onKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) return;
    const insideChild = !!childPanel.current?.contains(document.activeElement);
    const choices = enabledItems(insideChild ? childPanel.current : panel.current);
    const index = choices.indexOf(document.activeElement as HTMLButtonElement);
    const consume = () => { event.preventDefault(); event.stopPropagation(); };
    switch (event.key) {
      case 'Escape':
        consume(); if (submenuIndex !== null) closeChild(); else close(true); break;
      case 'ArrowLeft':
        if (submenuIndex !== null) { consume(); closeChild(); } break;
      case 'ArrowRight': {
        const item = document.activeElement as HTMLButtonElement;
        if (!insideChild && item.dataset.submenuIndex !== undefined) {
          consume(); childTrigger.current = item; setSubmenuIndex(Number(item.dataset.submenuIndex));
        }
        break;
      }
      case 'ArrowDown': case 'ArrowUp': case 'Home': case 'End': {
        consume();
        if (!choices.length) break;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1 :
          event.key === 'ArrowDown' ? (index + 1) % choices.length : (index < 0 ? choices.length - 1 : (index - 1 + choices.length) % choices.length);
        choices[next]?.focus();
        break;
      }
      case 'Delete': case 'Backspace': consume(); break;
      case 'Tab': close(true); break;
    }
  }

  function renderEntry(item: MenuEntry, index: number) {
    if (item === '-' || ('separator' in item && item.separator))
      return <div key={index} className="menu-sep" role="separator" />;
    if ('submenu' in item) return (
      <button type="button" key={index} className="menu-item" role="menuitem" tabIndex={-1}
        aria-haspopup="menu" aria-expanded={submenuIndex === index} aria-controls={submenuIndex === index ? `${id}-child` : undefined}
        data-submenu-index={index} disabled={item.disabled}
        onClick={(event) => {
          if (submenuIndex === index) { closeChild(); return; }
          childTrigger.current = event.currentTarget; setSubmenuIndex(index);
        }}>
        <span className="menu-label">{item.icon && <Icon name={item.icon} />}{item.label}</span><Icon name="chevron" className="menu-chevron" />
      </button>
    );
    return (
      <button type="button" key={index} className={'menu-item' + (item.danger ? ' danger' : '')}
        role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={item.checked} tabIndex={-1}
        disabled={item.disabled} onClick={() => { close(true); item.onClick(); }}>
        <span className="menu-label">
          {item.checked !== undefined ? <span className="tick">{item.checked ? '✓' : ''}</span> : item.icon ? <Icon name={item.icon} /> : null}
          {item.label}
        </span>
        {item.shortcut && <kbd>{item.shortcut}</kbd>}
      </button>
    );
  }

  return (
    <div className={'menu ' + className} ref={root} onKeyDown={onKeys}
      onBlur={(event) => { if (event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) close(); }}>
      <button type="button" ref={trigger} className="menu-btn" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => { if (open) close(); else { initialFocus.current = 'first'; setOpen(true); } }}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault(); event.stopPropagation(); initialFocus.current = event.key === 'ArrowUp' ? 'last' : 'first'; setOpen(true);
          }
        }}>{label}</button>
      {open && <div ref={panel} id={`${id}-menu`} className="menu-pop" role="menu" aria-label={label}>{items.map((item, i) => renderEntry(item, i))}</div>}
      {open && submenu && <div ref={childPanel} id={`${id}-child`} className="menu-pop menu-sub-pop" role="menu" aria-label={submenu.label}>{submenu.submenu.map((item, i) => renderEntry(item, i))}</div>}
    </div>
  );
}
