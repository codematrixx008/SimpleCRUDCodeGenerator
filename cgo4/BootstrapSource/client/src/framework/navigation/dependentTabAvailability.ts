import { bsPruneDependentContexts, type BsContextRelationship } from 'my-bs-controls';
import type { AppNavigationState } from './appNavigation';
import { moduleRequiredContexts, type AppModuleDefinition, type AppPageDefinition } from '../registry/moduleTypes';

/** The committed URL context is authoritative; checkboxes change it only on user intent. */
export function resolveEffectiveTabContexts(
  navigation: AppNavigationState,
  activeModule: AppModuleDefinition,
  activePage: AppPageDefinition,
  _selectedRowIds: readonly string[],
  workspaceModules: readonly AppModuleDefinition[],
  relations: readonly BsContextRelationship[],
): Record<string, string> {
  const contexts = { ...navigation.contextIds };
  const key = activeModule.contextKey;
  if (!key || activePage.kind === 'list') return contexts;
  if (navigation.recordId || activePage.kind === 'details' || activePage.requiresRecord || activePage.allowsCreate)
    return replaceContextRecord(contexts, key, navigation.recordId ?? null,
      workspaceModules, navigation.workspace, relations);
  return contexts;
}

/** Derived tab state only. Never change the registered module definitions. */
export function availableWorkspaceTabs(
  modules: readonly AppModuleDefinition[],
  workspace: string,
  contextIds: Readonly<Record<string, string>>,
): AppModuleDefinition[] {
  return modules.map(module => {
    const missingRequiredContext = moduleRequiredContexts(module, workspace)
      .some(contextKey => !contextIds[contextKey]);
    return missingRequiredContext ? { ...module, disabled: true } : module;
  });
}

/**
 * Dependencies declared by requiredContextsByWorkspace also invalidate child records.
 * These module dependencies work even when no explicit record relationship graph exists.
 */
export function clearDependentModuleContexts(
  contextIds: Record<string, string>,
  changedKey: string,
  modules: readonly AppModuleDefinition[],
  workspace: string,
): Record<string, string> {
  const next = { ...contextIds };
  const invalidatedKeys = new Set([changedKey]);
  let changed = true;

  // Continue until grandchildren have been cleared as well as direct children.
  while (changed) {
    changed = false;
    for (const module of modules) {
      if (!module.contextKey || invalidatedKeys.has(module.contextKey)) continue;
      if (!moduleRequiredContexts(module, workspace).some(key => invalidatedKeys.has(key))) continue;

      invalidatedKeys.add(module.contextKey);
      delete next[module.contextKey];
      changed = true;
    }
  }
  return next;
}

/** Apply an explicit record/context change and prune only its descendants. */
export function replaceContextRecord(
  contextIds: Readonly<Record<string, string>>,
  contextKey: string,
  recordId: string | null,
  modules: readonly AppModuleDefinition[],
  workspace: string,
  relations: readonly BsContextRelationship[],
): Record<string, string> {
  let next = { ...contextIds };
  if ((next[contextKey] ?? null) === recordId) return next;
  next = bsPruneDependentContexts(next, contextKey, relations);
  next = clearDependentModuleContexts(next, contextKey, modules, workspace);
  if (recordId) next[contextKey] = recordId;
  else delete next[contextKey];
  return next;
}
