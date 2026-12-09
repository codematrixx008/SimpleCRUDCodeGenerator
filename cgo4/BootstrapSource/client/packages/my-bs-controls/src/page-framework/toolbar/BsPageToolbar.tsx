import { useBsMessages } from '../../localization/BsMessagesProvider';
import type { ReactNode } from 'react';
import type { BsToolbarAction } from '../../components/controls/customcomponent/BsActionToolbar/BsActionTypes';
export interface BsPageAction extends BsToolbarAction { hidden?: boolean }
/** Generic toolbar presentation. Business-specific grid/menu controls are slots. */
export function BsPageToolbar({ actions = [], visibleCount, children, overflow, className = 'heading-tools' }: {
  actions?: readonly BsPageAction[]; visibleCount?: number; children?: ReactNode; overflow?: ReactNode; className?: string;
}) {
  const translate = useBsMessages();
  return <div className={className} role='toolbar' aria-label='Page actions'>
    {actions.map((action, index) => {
      const Icon = action.icon;
      return <button key={action.id} type='button' hidden={action.hidden || (visibleCount != null && index >= visibleCount)}
        className={`small-tool ${action.className ?? ''}`.trim()} title={translate(action.title ? `text.${action.title}` : action.labelKey ?? `text.${action.label}`, action.title ?? action.label)}
        aria-label={translate(action.ariaLabel ? `text.${action.ariaLabel}` : action.labelKey ?? `text.${action.label}`, action.ariaLabel ?? action.label)} disabled={action.disabled} onClick={action.onClick}>
        {Icon ? <Icon size={20} /> : translate(action.labelKey ?? `text.${action.label}`, action.label)}
      </button>;
    })}
    {children}{overflow}
  </div>;
}
