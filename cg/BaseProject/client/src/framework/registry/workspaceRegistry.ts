import type { LucideIcon } from 'lucide-react';
import type { BsTabId } from 'my-bs-controls';
import { approvedModules, configureModules, isNavigableModule, registeredModules } from './moduleRegistry';
import type { ModuleContextPolicy } from './moduleTypes';
import { projectWorkspaceModules } from './projectWorkspaceModules';
export type WorkspaceTabDisplayMode = 'parent-child' | 'child-only';

export interface AppWorkspaceDefinition {
  key: string;
  label: string;
  labelKey?: string;
  title: string;
  icon: LucideIcon;
  color: string;
  /** Ordered parent tabs. The first parent is this workspace's root/default. */
  parentIds: readonly BsTabId[];
  /** Presentation-only: keeps parent IDs, WTN routes and child selection unchanged. */
  tabDisplayMode?: WorkspaceTabDisplayMode;
  /** Keys are stable parent IDs, never visual tab positions. */
  requiredContexts?: Readonly<Record<string, readonly string[]>>;
  contextPolicies?: Readonly<Record<string, ModuleContextPolicy>>;
  /** Presentation-only Left Sidebar metadata. Never filters workspace registration/routes. */
  sidebar?: {
    visible?: boolean;
    iconStrokeWidth?: number;
    /** Registered root-module child, opened by existing WTN with no record. */
    entryPageId?: BsTabId;
  };
}

export const appWorkspaces: AppWorkspaceDefinition[] = [];
export const workspaceByKey = (key: string) => appWorkspaces.find(workspace => workspace.key === key);
export const workspaceDefaultParent = (key: string) => workspaceByKey(key)?.parentIds[0];
export const workspaceIncludesParent = (key: string, id: BsTabId) => workspaceByKey(key)?.parentIds.includes(id) === true;
/** Fail-safe: if an extension adds another parent, its navigation remains visible. */
export const workspaceUsesChildOnlyTabs = (key: string) => {
  const workspace = workspaceByKey(key);
  return workspace?.tabDisplayMode === 'child-only' && workspace.parentIds.length === 1;
};
export function workspaceModules(key: string) {
  return (workspaceByKey(key)?.parentIds ?? []).map(id => {
    const module = registeredModules.find(module => module.id === id);
    if (!module) throw Error(`Workspace ${key} references an unregistered parent: ${id}`);
    return module;
  });
}

/** Host extensions enroll explicitly, before mounting App; installation never exposes a tab everywhere. */
export function registerWorkspace(workspace: AppWorkspaceDefinition) {
  if (!/^[a-z][a-z0-9-]*$/.test(workspace.key) || workspaceByKey(workspace.key)) throw Error('Invalid or duplicate workspace key');
  configureWorkspaceModules([...appWorkspaces, workspace]);
  appWorkspaces.push(workspace);
}
export function includeWorkspaceParents(key: string, ids: readonly BsTabId[]) {
  const workspace = workspaceByKey(key);
  if (!workspace) throw Error(`Unknown workspace: ${key}`);
  const next = { ...workspace, parentIds:[...workspace.parentIds, ...ids] };
  configureWorkspaceModules(appWorkspaces.map(item => item === workspace ? next : item));
  workspace.parentIds = next.parentIds;
}
function validateWorkspace(workspace: AppWorkspaceDefinition) {
  if (workspace.tabDisplayMode !== undefined && workspace.tabDisplayMode !== 'parent-child' && workspace.tabDisplayMode !== 'child-only') {
    throw Error(`Workspace ${workspace.key}: invalid tabDisplayMode ${String(workspace.tabDisplayMode)}`);
  }
  if (workspace.tabDisplayMode === 'child-only' && workspace.parentIds.length !== 1) {
    throw Error(`Workspace ${workspace.key}: child-only requires exactly one parent module`);
  }
  if (new Set(workspace.parentIds).size !== workspace.parentIds.length) throw Error('Duplicate workspace parent');
  for (const id of workspace.parentIds) if (!registeredModules.some(module => module.id === id)) throw Error(`Unregistered workspace parent: ${id}`);
}


function configureWorkspaceModules(definitions: readonly AppWorkspaceDefinition[]) {
  const keys = definitions.map(workspace => workspace.key);
  if (new Set(keys).size !== keys.length) throw Error('Duplicate workspace key');
  definitions.forEach(validateWorkspace);
  const modules = projectWorkspaceModules(registeredModules, definitions);
  const byId = new Map(modules.map(module => [module.id, module]));
  // Preserve embedded business registrations and all stable exported array identities.
  configureModules(approvedModules.map(module => isNavigableModule(module) ? byId.get(module.id) ?? module : module));
}

export function configureWorkspaces(definitions: readonly AppWorkspaceDefinition[]) {
  configureWorkspaceModules(definitions);
  appWorkspaces.splice(0, appWorkspaces.length, ...definitions.map(workspace => ({
    ...workspace, parentIds: [...workspace.parentIds],
    ...(workspace.requiredContexts ? { requiredContexts: Object.fromEntries(
      Object.entries(workspace.requiredContexts).map(([id, keys]) => [id, [...keys]]),
    ) } : {}),
    ...(workspace.contextPolicies ? { contextPolicies: { ...workspace.contextPolicies } } : {}),
  })));
}

/** Resolve the ensured module's own policy, including when it is an ancestor. */
export const workspaceContextPolicy = (workspace: string, parentId: BsTabId) =>
  workspaceByKey(workspace)?.contextPolicies?.[String(parentId)];
