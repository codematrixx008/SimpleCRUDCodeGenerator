import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Menu, MoreHorizontal } from 'lucide-react';
import { bsAvailableActions, bsQuickAccessActions, type BsToolbarAction } from './BsActionTypes';
import { bsActionSlotWidth, bsVisibleQuickActionCount } from './bsActionSizing';
import './BsResponsiveActionToolbar.css';

interface ResponsiveActionToolbarProps {
  actions: readonly BsToolbarAction[];
  label: string;
  disabled?: boolean;
  /** All actions always remain in the text menu, even when quick icons overflow. */
  menuVariant?: 'dots' | 'hamburger';
  /** Compact sections are deliberately separate from page-level toolbar layout. */
  compact?: boolean;
  /** Section Grid uses 25px icons with 3px gaps; other toolbar sizing is unchanged. */
  sectionGrid?: boolean;
  className?: string;
}

/** CP20-inspired presentation of the existing ActionList, not a second action registry.
 * Only the width of quick buttons changes. Commands and active records never change.
 */
export function BsResponsiveActionToolbar({
  actions,
  label,
  disabled = false,
  menuVariant = 'hamburger',
  compact = true,
  sectionGrid = false,
  className = '',
}: ResponsiveActionToolbarProps) {
  const translate = useBsMessages();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [width, setWidth] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const eligible = bsAvailableActions(actions);
  const quick = bsQuickAccessActions(actions);
  const slot = bsActionSlotWidth(compact, sectionGrid);
  const desired = (quick.length + 1) * slot; // Quick icons + always-visible All Menu.
  const visibleCount = bsVisibleQuickActionCount(width, quick.length, compact, sectionGrid);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => { if (disabled) setMenuOpen(false); }, [disabled]);

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menuOpen]);

  if (!eligible.length) return null;
  const run = (action: BsToolbarAction) => {
    if (disabled || action.disabled) return;
    setMenuOpen(false);
    action.onClick();
  };
  // The width is only a presentation hint; flex can shrink it without overflow.
  // Never pin an icon when space cannot accommodate it and the always-visible menu.
  const style = { '--bs-section-actions-desired-width': `${desired}px` } as CSSProperties;
  return <div className={`bs-responsive-actions ${compact ? 'bs-responsive-actions-compact' : ''} ${className}`}
    style={style} ref={rootRef} aria-label={`${label} actions`}>
    <div className="bs-responsive-actions-quick">
      {quick.slice(0, visibleCount).map(action => {
        const Icon = action.icon;
        return <button key={action.id} type="button"
          className={`bs-responsive-action grid-icon-button ${action.className ?? ''} ${action.danger ? 'bs-responsive-danger' : ''} ${action.active ? 'bs-responsive-active' : ''}`}
          title={translate(action.title ? `text.${action.title}` : action.labelKey ?? `text.${action.label}`, action.title ?? action.label)} aria-label={translate(action.ariaLabel ? `text.${action.ariaLabel}` : action.labelKey ?? `text.${action.label}`, action.ariaLabel ?? action.label)}
          disabled={disabled || action.disabled} aria-expanded={action.expanded} aria-controls={action.controls}
          onClick={() => run(action)}>
          {Icon ? <Icon size={compact ? 16 : 19}/> : <span className="bs-responsive-action-label">{translate(action.labelKey ?? `text.${action.label}`, action.label)}</span>}
          {action.indicator}
        </button>;
      })}
    </div>
    <div className="bs-responsive-actions-menu" ref={menuRef}>
      <button ref={triggerRef} type="button" className="bs-responsive-all-trigger section-menu-button"
        title={`${label}: All actions`} aria-label={`${label}: All actions`}
        disabled={disabled} aria-haspopup="menu" aria-expanded={!disabled && menuOpen}
        onClick={() => { if (!disabled) setMenuOpen(open => !open); }}>
        {menuVariant === 'hamburger' ? <Menu size={19}/> : <MoreHorizontal size={18}/>}
      </button>
      {!disabled && menuOpen && <div role="menu" className="bs-responsive-all-popup dropdown-menu-panel align-right"
        aria-label={`${label}: All actions`}
        onKeyDown={event => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          const enabled = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
          if (!enabled.length) return;
          const current = enabled.indexOf(document.activeElement as HTMLButtonElement);
          enabled[(current + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length]?.focus();
          event.preventDefault();
        }}>
        {eligible.map(action => <button key={action.id} type="button" role="menuitem"
          className={action.danger ? 'danger-text' : ''} disabled={disabled || action.disabled}
          onClick={() => run(action)}>{translate(action.labelKey ?? `text.${action.label}`, action.label)}</button>)}
      </div>}
    </div>
  </div>;
}
