import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useRef, type ReactNode } from 'react';
import './BsSections.css';

/** Portable action metadata; callers own availability, commands and business results. */
export interface BsSectionToolbarAction {
  id: string;
  label: string;
  icon?: ReactNode;
  title?: string;
  disabled?: boolean;
  hidden?: boolean;
  danger?: boolean;
  /** Lower numbers appear earlier; unspecified actions retain declaration order. */
  quickOrder?: number;
  onClick?: () => void;
}
export interface BsFixedSectionToolbarProps {
  actions: readonly BsSectionToolbarAction[];
  onAction?: (id: string) => void;
  /** Number of inline actions; additional actions move to accessible overflow. */
  maxQuickActions?: number;
  ariaLabel?: string;
  className?: string;
}

/** Optional toolbar for new Gc consumers. Existing application responsive toolbar remains intact. */
function BsFixedSectionToolbar({ actions, onAction, maxQuickActions = 2,
  ariaLabel = 'Section actions', className }: BsFixedSectionToolbarProps) {
  const translate = useBsMessages();
  const menu = useRef<HTMLDetailsElement>(null);
  const items = actions.map((action, index) => ({ action, index }))
    .filter(({ action }) => !action.hidden)
    .sort((a, b) => (a.action.quickOrder ?? Number.MAX_SAFE_INTEGER) -
      (b.action.quickOrder ?? Number.MAX_SAFE_INTEGER) || a.index - b.index);
  if (!items.length) return null;
  const inline = items.slice(0, Math.max(0, maxQuickActions));
  const overflow = items.slice(inline.length);
  const invoke = (action: BsSectionToolbarAction) => {
    if (action.disabled) return;
    action.onClick?.();
    if (!action.onClick) onAction?.(action.id);
    if (menu.current) menu.current.open = false;
  };
  return <div role="toolbar" aria-label={translate(`text.${ariaLabel}`, ariaLabel)}
    className={['bs-section-toolbar', className].filter(Boolean).join(' ')}>
    {inline.map(({ action }) => <button key={action.id} type="button"
      className={`bs-section-toolbar__button ${action.danger ? 'bs-section-toolbar__button--danger' : ''}`}
      title={translate('text.' + (action.title ?? action.label), action.title ?? action.label)} aria-label={translate('text.' + action.label, action.label)} disabled={action.disabled}
      onClick={() => invoke(action)}>{action.icon ?? translate(`text.${action.label}`, action.label)}</button>)}
    {!!overflow.length && <details ref={menu} className="bs-section-toolbar__overflow">
      <summary aria-label={translate('MoreSectionActions','More section actions')} title={translate('MoreSectionActions','More section actions')}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
      </summary>
      <div className="bs-section-toolbar__menu" role="group" aria-label={translate('AdditionalSectionActions','Additional section actions')}>
        {overflow.map(({ action }) => <button key={action.id} type="button"
          className={action.danger ? 'bs-section-toolbar__button--danger' : undefined}
          disabled={action.disabled} onClick={() => invoke(action)}>
          {action.icon}<span>{translate('text.' + action.label, action.label)}</span>
        </button>)}
      </div>
    </details>}
  </div>;
}

import { BsResponsiveActionToolbar } from '../BsActionToolbar/BsResponsiveActionToolbar';
import { resolveBsSectionActions, type BsSectionActionSchema, type BsSectionActionHandler } from '../BsActionToolbar/BsSectionActions';
import type { BsToolbarAction } from '../BsActionToolbar/BsActionTypes';
export { resolveBsSectionActions, bsSectionOptionsToActions } from '../BsActionToolbar/BsSectionActions';
export type { BsSectionActionSchema, BsSectionActionHandler, BsLegacySectionOption } from '../BsActionToolbar/BsSectionActions';
export interface BsResponsiveSectionToolbarProps {
  title: string;
  disabled?: boolean;
  /** Numeric standard actions and existing string-ID custom section actions. */
  actions?: readonly (BsToolbarAction | BsSectionActionSchema)[];
  onAction?: BsSectionActionHandler;
  menuVariant?: 'dots' | 'hamburger';
  /** Use the Section Grid's compact 25px icon sizing instead of standard section sizing. */
  sectionGrid?: boolean;
  className?: string;
}
export type BsSectionToolbarProps = BsFixedSectionToolbarProps | BsResponsiveSectionToolbarProps;
export function BsSectionToolbar(props: BsSectionToolbarProps) {
  if (!('title' in props)) return <BsFixedSectionToolbar {...props} />;
  const {
    title,
    disabled = false,
    actions = [],
    onAction,
    menuVariant = 'dots',
    sectionGrid = false,
    className,
  } = props;

  if (!actions.length) return null;

  return (
    <BsResponsiveActionToolbar
      actions={resolveBsSectionActions(actions, onAction)}
      disabled={disabled}
      label={title}
      menuVariant={menuVariant}
      sectionGrid={sectionGrid}
      className={className}
    />
  );
}
