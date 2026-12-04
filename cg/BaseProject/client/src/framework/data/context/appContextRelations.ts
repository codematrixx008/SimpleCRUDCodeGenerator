import { currentAppContextLinks } from './appContextState';
import { bsResolveContextScope, bsContextQueryKey } from 'my-bs-controls';
import { registeredModules } from '../../registry/moduleRegistry';
import type { AppNavigationState } from '../../navigation/appNavigation';
import type { GenericRecord } from '../appData.types';
/** Module-owned definitions are collected by registration, not by visual tab ordering. */
export const appContextRelations = () => {
  const additional = currentAppContextLinks();
  return registeredModules.flatMap(module => (module.contextRelations ?? []).map(relation => ({
    ...relation, links: [...relation.links,
      ...(additional[`${relation.sourceContextKey}:${relation.targetContextKey}`] ?? [])],
  })));
};
export function appContextScope(moduleKey: string, contexts: Readonly<Record<string, string>> = {}) {
  return bsResolveContextScope(moduleKey, contexts, appContextRelations());
}
export function scopedModuleRecords<T extends GenericRecord>(
  records: readonly T[], moduleKey: string, contexts: Readonly<Record<string, string>> = {},
): T[] {
  const scope = appContextScope(moduleKey, contexts);
  if (scope.status === 'missing') return [];
  if (scope.status === 'unrestricted') return [...records];
  const allowed = new Set(scope.ids);
  return records.filter(record => allowed.has(record.id));
}
export function appContextKey(navigation: AppNavigationState) {
  const module = registeredModules.find(item => item.id === navigation.parentId);
  if (!module?.contextKey || !module.contextRelations?.length) return '';
  return bsContextQueryKey(module.contextKey, navigation.contextIds ?? {}, appContextRelations());
}
