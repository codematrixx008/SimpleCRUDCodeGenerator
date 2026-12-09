import type { ComponentType } from 'react';
import type { BsToolbarCommand } from '../../../../page-framework/toolbar/BsToolbarActions';
import type { ReactNode } from 'react';
import type { BsMenuItem } from '../BsActionMenu/BsActionMenu';

/** One action definition drives its text menu entry and optional quick-access icon.
 * Declare availability here: responsive layout must preserve every available action.
 */
export interface BsToolbarAction extends BsMenuItem, BsToolbarCommand {
  id: string | number;
  icon?: ComponentType<{ size?: number | string }>;
  title?: string;
  ariaLabel?: string;
  quickOrder?: number; // Undefined means menu only. Numeric order is used for the icon toolbar.
  className?: string;
  indicator?: ReactNode; // Optional filter/sort status overlay in quick-access icon.
  active?: boolean;
  expanded?: boolean;
  controls?: string;
  visible?: boolean;  // False means unavailable; excludes BOTH menu and toolbar.
}

export function bsAvailableActions(actions: readonly BsToolbarAction[]): BsToolbarAction[] {
  return actions.filter(action => action.visible !== false);
}

export function bsQuickAccessActions(actions: readonly BsToolbarAction[]): BsToolbarAction[] {
  return bsAvailableActions(actions)
    .filter(action => action.quickOrder !== undefined)
    .sort((a, b) => (a.quickOrder ?? 0) - (b.quickOrder ?? 0));
}

/** The BsActionMenu already renders text labels; no separate menu command handlers. */
export function bsActionMenuItems(actions: readonly BsToolbarAction[]): BsMenuItem[] {
  return bsAvailableActions(actions).map(({label, labelKey, onClick, danger, disabled}) => ({ label, labelKey, onClick, danger, disabled }));
}
