/* =========================================================================
   Top menu buttons — the backend ActionId catalogue plus the List / Detail
   defaults shown above each child tab.
   ========================================================================= */

import type { ChildNode, ChildTabType, SectionNode, TopMenuButton } from '../types/model';

export const ActionId = {
  Add: 1,
  Edit: 2,
  Delete: 3,
  Search: 8,
  Save: 9,
  Cancel: 10,
  Previous: 11,
  Forward: 12,
  Filter: 14,
  Sort: 15,
  ExportCsv: 16,
  ExportXls: 17,
  ChooseColumns: 101,
  Settings: 102,
  Print: 103,
  Refresh: 104,
  BackToList: 105,
  AdvancedFilter: 106,
  ExportJson: 107,
} as const;

export type ActionId = (typeof ActionId)[keyof typeof ActionId];

export interface MenuActionDefaults {
  label: string;
  icon: string;
}

/** One source of display defaults for every backend action. */
export const GC_STANDARD_ACTIONS: Readonly<Record<ActionId, MenuActionDefaults>> = {
  [ActionId.Add]: { label: 'Add record', icon: 'plus' },
  [ActionId.Edit]: { label: 'Edit selected', icon: 'pencil' },
  [ActionId.Delete]: { label: 'Delete selected', icon: 'trash' },
  [ActionId.Search]: { label: 'Search rows', icon: 'search' },
  [ActionId.Save]: { label: 'Save', icon: 'save' },
  [ActionId.Cancel]: { label: 'Cancel', icon: 'x' },
  [ActionId.Previous]: { label: 'Previous', icon: 'arrowLeft' },
  [ActionId.Forward]: { label: 'Forward', icon: 'arrowRight' },
  [ActionId.Filter]: { label: 'Clear filters', icon: 'filter' },
  [ActionId.Sort]: { label: 'Sorting', icon: 'sort' },
  [ActionId.ExportCsv]: { label: 'Export CSV', icon: 'download' },
  [ActionId.ExportXls]: { label: 'Export Excel XML (.xls)', icon: 'fileSpreadsheet' },
  [ActionId.ChooseColumns]: { label: 'Choose Grid Columns', icon: 'columns' },
  [ActionId.Settings]: { label: 'Grid settings', icon: 'settings' },
  [ActionId.Print]: { label: 'Print', icon: 'printer' },
  [ActionId.Refresh]: { label: 'Refresh', icon: 'refresh' },
  [ActionId.BackToList]: { label: 'Back to List', icon: 'arrowLeft' },
  [ActionId.AdvancedFilter]: { label: 'Advanced filters', icon: 'sliders' },
  [ActionId.ExportJson]: { label: 'Export JSON', icon: 'fileJson' },
};

/**
 * Every backend action is offered for every child tab. Type only changes which
 * ones are visible by default; the sidebar always lists the full catalogue.
 */
export const ALL_MENU_ACTIONS: readonly ActionId[] = [
  ActionId.Add,
  ActionId.Edit,
  ActionId.Delete,
  ActionId.Search,
  ActionId.Save,
  ActionId.Cancel,
  ActionId.Previous,
  ActionId.Forward,
  ActionId.Filter,
  ActionId.Sort,
  ActionId.ExportCsv,
  ActionId.ExportXls,
  ActionId.ChooseColumns,
  ActionId.Settings,
  ActionId.Print,
  ActionId.Refresh,
  ActionId.BackToList,
  ActionId.AdvancedFilter,
  ActionId.ExportJson,
];

export function menuActionsForType(_type: ChildTabType = 'List'): readonly ActionId[] {
  return ALL_MENU_ACTIONS;
}

/** Actions visible by default for List child tabs. */
const LIST_DEFAULT_VISIBLE: readonly ActionId[] = [
  ActionId.Edit,
  ActionId.Delete,
  ActionId.Search,
  ActionId.Print,
  ActionId.Refresh,
  ActionId.BackToList,
  ActionId.AdvancedFilter,
  ActionId.ExportJson,
];

/** Actions visible by default for Detail child tabs. */
const DETAIL_DEFAULT_VISIBLE: readonly ActionId[] = [
  ActionId.Save,
  ActionId.Previous,
  ActionId.Forward,
];

/** Default buttons for a type: only the default subset is visible. */
export function defaultMenuButtons(type: ChildTabType = 'List'): TopMenuButton[] {
  const visible = new Set<ActionId>(
    type === 'Detail' ? DETAIL_DEFAULT_VISIBLE : LIST_DEFAULT_VISIBLE
  );
  return menuActionsForType(type).map((actionId) => {
    const defaults = GC_STANDARD_ACTIONS[actionId];
    return {
      id: `action-${actionId}`,
      actionId,
      label: defaults.label,
      icon: defaults.icon,
      visible: visible.has(actionId),
    };
  });
}

/** Buttons for one child tab: full catalogue, with saved visibility/order. */
export function childMenuButtons(
  child: Pick<ChildNode, 'childTabType' | 'menuButtons'> | null | undefined
): TopMenuButton[] {
  if (!child) return defaultMenuButtons('List');
  const type = child.childTabType ?? 'List';
  const defaults = defaultMenuButtons(type);
  if (!child.menuButtons) return defaults;

  const defaultById = new Map(defaults.map((button) => [button.id, button]));
  const result: TopMenuButton[] = [];
  const seen = new Set<string>();

  // Preserve the user's saved order (including custom buttons).
  for (const saved of child.menuButtons) {
    const def = defaultById.get(saved.id);
    if (def) {
      result.push({ ...def, ...saved });
      seen.add(saved.id);
    } else if (saved.custom || saved.actionId != null) {
      result.push(saved);
      seen.add(saved.id);
    }
  }
  // Append any newly added default actions that were not saved yet.
  for (const def of defaults) {
    if (!seen.has(def.id)) result.push(def);
  }
  return result;
}

/** Buttons shown directly in the top-right bar; hidden ones stay in All Menu. */
export function quickMenuButtons(buttons: TopMenuButton[]): TopMenuButton[] {
  return buttons.filter((button) => button.visible);
}

/** Section toolbars are opt-in; an absent configuration must not create actions. */
export function sectionMenuButtons(section: SectionNode): TopMenuButton[] {
  const defaults = defaultMenuButtons(section.sectionType).map((button) => ({ ...button, visible: false }));
  const saved = section.menuButtons ?? [];
  const ids = new Set(saved.map((button) => button.id));
  return [...saved, ...defaults.filter((button) => !ids.has(button.id))];
}

/** Preserve registered actions not represented by the current display catalogue. */
export function restoreToolbarButtons(type: ChildTabType, actions: readonly { ActionId: number; ActionOrder: number; IsVisible?: boolean }[]): TopMenuButton[] {
  const defaults = defaultMenuButtons(type);
  const ordered = actions.filter(action => action.IsVisible !== false).sort((a, b) => a.ActionOrder - b.ActionOrder);
  const visible = ordered.map((action) => ({
    ...(defaults.find((button) => button.actionId === action.ActionId) ?? {
      id: `action-${action.ActionId}`, actionId: action.ActionId, label: `Action ${action.ActionId}`, icon: 'settings',
    }), visible: true,
  }));
  return [...visible, ...defaults.filter((button) => !visible.some((item) => item.id === button.id))
    .map((button) => ({ ...button, visible: false }))];
}

/** Restore standard visibility/order from relational ToolbarActions, while retaining
 * configured labels, icons and custom buttons from placement settings. */
export function restoreConfiguredToolbarButtons(
  type: ChildTabType,
  actions: readonly { ActionId: number; ActionOrder: number; IsVisible?: boolean }[],
  configured?: TopMenuButton[],
): TopMenuButton[] {
  if (!configured) return restoreToolbarButtons(type, actions);
  const ordered = actions.filter(action => action.IsVisible !== false).sort((a, b) => a.ActionOrder - b.ActionOrder);
  const visibleIds = ordered.map((action) => action.ActionId);
  const configuredIds = configured.filter((button) => button.visible && button.actionId != null)
    .map((button) => button.actionId!);
  if (JSON.stringify(visibleIds) === JSON.stringify(configuredIds)) return configured;

  const defaults = restoreToolbarButtons(type, actions);
  const visible = ordered.map((action) => ({
    ...(configured.find((button) => button.actionId === action.ActionId)
      ?? defaults.find((button) => button.actionId === action.ActionId)!),
    visible: true,
  }));
  const result: TopMenuButton[] = [];
  for (const button of configured) {
    if (button.actionId == null) {
      result.push(button);
    } else if (button.visible && visible.length) {
      result.push(visible.shift()!);
    } else if (!visibleIds.includes(button.actionId)) {
      result.push({ ...button, visible: false });
    }
  }
  result.push(...visible);
  return result.concat(defaults.filter((button) => !result.some((row) => row.actionId === button.actionId)));
}
