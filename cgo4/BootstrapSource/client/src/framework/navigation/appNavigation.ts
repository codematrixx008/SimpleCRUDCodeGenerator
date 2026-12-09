import { defaultNavigation } from './navigationDefaults';
import { workspaceDefaultParent } from '../registry/workspaceRegistry';
import type { BsTabId } from 'my-bs-controls';
import {
  defaultAppTab,
  registeredModules,
  resolveAppTab,
  type AppModuleDefinition,
} from '../registry/moduleRegistry';

/** Canonical state: captions and component names are derived from registry metadata. */
export interface AppNavigationState {
  workspace: string;
  parentId: BsTabId;
  childId: BsTabId;
  recordId: string | null;
  contextIds?: Record<string, string>;
  /** Applied navbar search belongs only to an eligible List location. */
  listSearchText?: string;
}
/** Existing page/data contracts consume Employee context; route record is entity-specific. */
export function contextRecordId(navigation: AppNavigationState, key: string,
  registry: readonly AppModuleDefinition[] = registeredModules): string | null {
  const owner = registry.find(module => module.contextKey === key);
  return owner?.id === navigation.parentId
    ? navigation.recordId ?? navigation.contextIds?.[key] ?? null
    : navigation.contextIds?.[key] ?? null;
}
export function initialAppNavigation(
  recordId: string | null,
  registry?: readonly AppModuleDefinition[],
): AppNavigationState {
  const root = workspaceDefaultParent(defaultNavigation.workspace);
  const selected = root === undefined ? null : defaultAppTab(root, registry);
  if (!selected) throw new Error('No available default Employee tab.');
  return {
    workspace: defaultNavigation.workspace,
    parentId: selected.parent.id,
    childId: selected.leaf.id,
    recordId,
  };
}
export function appNavigationTarget(
  workspace: string,
  parentId: BsTabId,
  childId: BsTabId | undefined,
  recordId: string | null,
  registry?: readonly AppModuleDefinition[],
): AppNavigationState | null {
  const selected =
    childId === undefined
      ? defaultAppTab(parentId, registry)
      : resolveAppTab(parentId, childId, registry);
  return selected
    ? { workspace, parentId: selected.parent.id, childId: selected.leaf.id, recordId }
    : null;
}
export function pageScopeKey(
  workspace: string,
  parentId: BsTabId,
  childId: BsTabId,
  recordId: string | null,
) {
  return JSON.stringify([workspace, parentId, childId, recordId]);
}
export function gridScopeKey(
  parentId: BsTabId,
  childId: BsTabId,
  recordId: string | null,
  scope: 'record' | 'collection',
) {
  return JSON.stringify([parentId, childId, scope === 'record' ? recordId : null]);
}
