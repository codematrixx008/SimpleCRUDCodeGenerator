import { gridScopeKey, pageScopeKey } from '../navigation/appNavigation';
import { parentById } from './moduleRegistry';
import { registeredModules } from './moduleRegistry';
import { appContextKey } from '../data/context/appContextRelations';
import { moduleRequiredContexts } from './moduleTypes';
import type { AppNavigationState } from '../navigation/appNavigation';
/** Resource declarations do not fetch. Only the requested leaf and explicit ancestor IDs are included. */
export function pageResources(navigation: AppNavigationState) {
  const module = parentById(navigation.parentId),
    page = module?.children.find((page) => page.id === navigation.childId);
  const collections = [
    ...new Set([
      ...(module?.collection && page?.kind === 'list' && page.preloadCollection !== false
        ? [module.collection.id]
        : []),
      ...(page?.collections ?? []),
    ]),
  ];
  const records: Array<{ moduleId: string | number; id: string }> = [];
  if ((page?.requiresRecord || page?.allowsCreate) && navigation.recordId)
    records.push({ moduleId: navigation.parentId, id: navigation.recordId });
  for (const [key, id] of Object.entries(navigation.contextIds ?? {})) {
    const owner = registeredModules.find((module) => module.contextKey === key);
    if (owner && !records.some((record) => record.moduleId === owner.id && record.id === id))
      records.push({ moduleId: owner.id, id });
  }
  return { collections, records };
}
export function pageRecordScope(navigation: AppNavigationState) {
  const module = parentById(navigation.parentId),
    key = module ? moduleRequiredContexts(module, navigation.workspace)[0] ?? module.headerContextKey : undefined;
  return navigation.recordId ?? (key ? navigation.contextIds?.[key] : null) ?? null;
}

export function pageIdentityScope(navigation: AppNavigationState) {
  const module = parentById(navigation.parentId),
    required = module ? moduleRequiredContexts(module, navigation.workspace) : [];
  const extras = required
    .filter((_key, index) => module?.requiredContextsByWorkspace?.[navigation.workspace] !== undefined
      || navigation.recordId !== null || index > 0)
    .map((key) => [key, navigation.contextIds?.[key] ?? null]);
  const base = pageScopeKey(
    navigation.workspace,
    navigation.parentId,
    navigation.childId,
    pageRecordScope(navigation),
  );
  const relationKey = appContextKey(navigation);
  return relationKey || extras.length ? JSON.stringify([base, extras, relationKey]) : base;
}

/** Keep existing persisted keys; extend record-scoped grids only for additional ancestors. */
export function pageGridScope(navigation: AppNavigationState) {
  const module = parentById(navigation.parentId);
  const scope = module?.listScope ?? 'collection';
  const gridKey = gridScopeKey(
    navigation.parentId,
    navigation.childId,
    pageRecordScope(navigation),
    scope,
  );
  // Preserve existing Employee keys; the same entity in a different workspace owns a distinct view.
  const base = navigation.workspace === 'employee' ? gridKey : JSON.stringify([navigation.workspace, gridKey]);
  const relationKey = appContextKey(navigation);
  if (scope !== 'record' && !relationKey && !module?.requiredContextsByWorkspace?.[navigation.workspace]?.length) return base;
  const extraKeys = (module ? moduleRequiredContexts(module, navigation.workspace) : []).filter(
    (_key, index) => module?.requiredContextsByWorkspace?.[navigation.workspace] !== undefined
      || navigation.recordId !== null || index > 0,
  );
  return extraKeys.length || relationKey
    ? JSON.stringify([base, extraKeys.map((key) => [key, navigation.contextIds?.[key] ?? null]), relationKey])
    : base;
}
