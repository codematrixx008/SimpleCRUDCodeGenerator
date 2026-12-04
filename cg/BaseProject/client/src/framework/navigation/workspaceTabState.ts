import type { BsTabId, BsContextRelationship } from 'my-bs-controls';
import type { AppNavigationState } from './appNavigation';
import type { AppModuleDefinition } from '../registry/moduleTypes';
import { moduleAcceptedContextKeys, moduleRequiredContexts } from '../registry/moduleTypes';
import { registeredModules, resolveAppTab } from '../registry/moduleRegistry';
import { moduleNavigationTarget } from './moduleNavigation';
import { appContextRelations } from '../data/context/appContextRelations';

/** One latest location per parent, inside the current resettable data session. */
export type LastLocationByScope = Record<string, AppNavigationState>;
export const workspaceVisitKey = (workspace: string, parentId: BsTabId) =>
  JSON.stringify([workspace, parentId]);

export function locationContexts(
  location: AppNavigationState,
  modules: readonly AppModuleDefinition[] = registeredModules,
): Record<string, string> {
  const contexts = { ...location.contextIds };
  const module = modules.find(item => item.id === location.parentId);
  const page = module?.children.find(item => item.id === location.childId);
  if (!module?.contextKey || !page) return contexts;
  if (location.recordId) contexts[module.contextKey] = location.recordId;
  else if (page.allowsCreate || page.requiresRecord || page.kind === 'details')
    delete contexts[module.contextKey];
  return contexts;
}

/** Includes metadata dependencies even when no explicit record-link graph exists. */
function dependentKeys(
  keys: Set<string>, workspace: string, modules: readonly AppModuleDefinition[],
  relations: readonly BsContextRelationship[],
) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const relation of relations) {
      if (keys.has(relation.sourceContextKey) && !keys.has(relation.targetContextKey)) {
        keys.add(relation.targetContextKey); changed = true;
      }
    }
    for (const module of modules) {
      if (module.contextKey && !keys.has(module.contextKey) &&
          moduleRequiredContexts(module, workspace).some(key => keys.has(key))) {
        keys.add(module.contextKey); changed = true;
      }
    }
  }
  return keys;
}

export function rememberWorkspaceLocation(
  memory: LastLocationByScope, previous: AppNavigationState, target: AppNavigationState,
  modules: readonly AppModuleDefinition[] = registeredModules,
  relations: readonly BsContextRelationship[] = appContextRelations(),
): LastLocationByScope {
  const key = workspaceVisitKey(target.workspace, target.parentId);
  const module = modules.find(item => item.id === target.parentId);
  const oldContexts = {
    ...locationContexts(memory[key] ?? target, modules),
    ...(previous.workspace === target.workspace ? locationContexts(previous, modules) : {}),
  };
  const nextContexts = locationContexts(target, modules);
  const relevant = module ? moduleAcceptedContextKeys(module, target.workspace) : new Set<string>();
  const changed = new Set([...relevant].filter(name => oldContexts[name] !== nextContexts[name]));
  const invalidated = dependentKeys(changed, target.workspace, modules, relations);
  const next = Object.fromEntries(Object.entries(memory).filter(([, entry]) => {
    if (entry.workspace !== target.workspace) return true;
    const contexts = locationContexts(entry, modules);
    return ![...invalidated].some(name => contexts[name] !== undefined &&
      (changed.has(name) ? contexts[name] !== nextContexts[name] : true));
  }));
  next[key] = { ...target, contextIds: { ...target.contextIds } };
  return next;
}

export function forgetWorkspaceRecord(
  memory: LastLocationByScope, contextKey: string, recordIds: readonly string[],
  modules: readonly AppModuleDefinition[] = registeredModules,
): LastLocationByScope {
  const invalidIds = new Map<string, Set<string>>([[contextKey, new Set(recordIds)]]);
  const next = { ...memory };
  let changed = true;
  while (changed) {
    changed = false;
    for (const [key, entry] of Object.entries(next)) {
      const contexts = locationContexts(entry, modules);
      if (![...invalidIds].some(([name, ids]) => ids.has(contexts[name]))) continue;
      delete next[key];
      const ownKey = modules.find(module => module.id === entry.parentId)?.contextKey;
      if (ownKey && contexts[ownKey]) {
        const ids = invalidIds.get(ownKey) ?? new Set<string>();
        ids.add(contexts[ownKey]); invalidIds.set(ownKey, ids);
      }
      changed = true;
    }
  }
  return next;
}

/** Explicit URLs/child commands never call this function. No data is fetched here. */
export function resolveParentTabTarget(
  current: AppNavigationState, parentId: BsTabId, memory: LastLocationByScope,
  sourceContexts: Readonly<Record<string, string>>,
): AppNavigationState | null {
  if (current.parentId === parentId) return { ...current, contextIds: { ...current.contextIds } };
  const saved = memory[workspaceVisitKey(current.workspace, parentId)];
  const module = registeredModules.find(item => item.id === parentId);
  if (saved && module) {
    const keys = moduleRequiredContexts(module, current.workspace);
    const savedContexts = locationContexts(saved);
    const compatible = keys.every(key => savedContexts[key] === sourceContexts[key]) &&
      (!module.contextKey || !sourceContexts[module.contextKey] ||
        !savedContexts[module.contextKey] || sourceContexts[module.contextKey] === savedContexts[module.contextKey]);
    const page = resolveAppTab(parentId, saved.childId)?.leaf;
    if (compatible && page && (!page.requiresRecord || saved.recordId)) {
      const target = moduleNavigationTarget(current, current.workspace, parentId,
        saved.childId, saved.recordId, { ...saved.contextIds, ...sourceContexts });
      if (target) return page.kind === 'list' && page.topSearch && saved.listSearchText
        ? { ...target, listSearchText: saved.listSearchText }
        : target;
    }
  }
  return moduleNavigationTarget(current, current.workspace, parentId, undefined, undefined, sourceContexts);
}
