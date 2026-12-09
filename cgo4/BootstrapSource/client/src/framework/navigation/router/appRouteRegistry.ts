import type { BsUrlRegistry } from 'my-bs-controls/navigation/routing';
import { registeredModules } from '../../registry/moduleRegistry';
import { appWorkspaces } from '../../registry/workspaceRegistry';

/** Stable aliases are metadata. Captions and child order never generate paths. */
export function appRouteRegistry(): BsUrlRegistry {
  return {
    workspaces: appWorkspaces.map(workspace => ({
      key: workspace.key,
      allowedParentIds: workspace.parentIds,
      ...(workspace.parentIds.length ? { defaultParentId: workspace.parentIds[0] } : {}),
    })),
    contextKeys: registeredModules.flatMap((module) =>
      module.contextKey ? [module.contextKey] : [],
    ),
    maxIdLength: 200,
    maxUrlLength: 4096,
    parents: registeredModules.map((parent) => ({
      id: parent.id,
      aliases: parent.routeKey ? [parent.routeKey] : [],
      defaultChildId: parent.defaultChildId,
      ...(parent.contextKey ? { contextKey: parent.contextKey } : {}),
      visible: parent.access?.view !== false,
      disabled: parent.disabled || parent.access?.enabled === false,
      children: parent.children.map((leaf) => ({
        id: leaf.id,
        aliases: leaf.routeKey ? [leaf.routeKey] : [],
        requiresRecord: leaf.requiresRecord,
        acceptsRecord: leaf.requiresRecord === true || leaf.allowsCreate === true,
        visible: leaf.access?.view !== false,
        disabled: leaf.disabled || leaf.access?.enabled === false,
      })),
    })),
  };
}
