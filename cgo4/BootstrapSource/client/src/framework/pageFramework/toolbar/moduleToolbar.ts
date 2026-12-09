import { createCollectionListCommands, type AppCommandContext } from '../../entityRuntime/commands/moduleCommands';
import { ActionId, composeBsToolbarActions, type BsPageAction } from 'my-bs-controls';
import type { BsToolbarAction } from 'my-bs-controls/actions';
import type { AppModuleDefinition } from '../../registry/moduleTypes';

/** Module declarative toolbar policy; registered leaf actions take precedence by stable ID. */
export function resolveAppToolbarActions(args: {
  module: AppModuleDefinition;
  childId: string | number;
  shared: readonly BsToolbarAction[];
  page: readonly BsPageAction[];
  writable: boolean;
  exportable: boolean;
  toolbarActionIds?: readonly number[];
}): BsToolbarAction[] {
  const { module, childId, shared, page, writable, exportable, toolbarActionIds } = args;
  const allowedSave = module.toolbar?.savePageIds?.includes(childId) ?? false;
  const base = module.useGlobalActions
    ? shared.filter(action => (action.id !== 'save' && action.id !== ActionId.Save) || allowedSave)
    : [];
  // Gc page contributions carry the same action contract; module policy cannot silently
  // hide a page-registered Save action used by the generic Entity Details controller.
  const merged = composeBsToolbarActions(
    base,
    page.map(action => ({ ...action, icon: action.icon as BsToolbarAction['icon'] })),
    action => {
      // Legacy string commands remain supported by unaffected modules.
      const legacyId = typeof action.id === 'string' ? action.id : '';
      const isMutation = [ActionId.Save, ActionId.Delete].includes(action.id as ActionId) ||
        ['save', 'new', 'phone', 'email', 'address', 'notes', 'delete', 'reset'].includes(legacyId);
      const isExport = [ActionId.ExportCsv, ActionId.ExportXls, ActionId.ExportJson, ActionId.ExportXlsx, ActionId.ExportPdf, ActionId.ExportOptions, ActionId.Print]
        .includes(action.id as ActionId) || ['export', 'print'].includes(legacyId);

      return !((!writable && isMutation) || (!exportable && isExport));
    },
  );
  if (toolbarActionIds === undefined) return merged;
  const allowed = new Set(toolbarActionIds);
  const leaf = module.children.find(child => child.id === childId);
  const aliases: Readonly<Record<string, number>> = { save: ActionId.Save, new: ActionId.Add, add: ActionId.Add, edit: ActionId.Edit, delete: ActionId.Delete, export: ActionId.ExportCsv, print: ActionId.Print, refresh: ActionId.Refresh, search: ActionId.Search, cancel: ActionId.Cancel, 'back-to-list': ActionId.BackToList };
  return merged.filter(action => {
    if (typeof action.id === 'number') return allowed.has(action.id);
    const id = Object.hasOwn(aliases, action.id) ? aliases[action.id] : leaf?.toolbarCustomActionIds?.[action.id];
    return id !== undefined && allowed.has(id);
  });
}

/** Resolve the active module's public actions; new entities need no host branches. */
export function resolveAppGridCommands(context: AppCommandContext) {
  const module = context.module;
  const commands = module.listCommands?.(context) ?? createCollectionListCommands(context);
  return { ...commands, title: module.toolbar?.gridTitle ?? module.label,
    verticalAlign: module.toolbar?.gridVerticalAlign ?? 'top' };
}
