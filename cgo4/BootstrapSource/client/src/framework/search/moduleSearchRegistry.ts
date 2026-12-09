import { bsContextQueryKey } from 'my-bs-controls';
import { appContextRelations } from '../data/context/appContextRelations';
import type { BsModuleSearchDefinition } from 'my-bs-controls';
import type { AppModuleDefinition } from '../registry/moduleTypes';
/** Module metadata is canonical. Common collection form is fallback for ordinary list-only modules. */
const collectionSearch: BsModuleSearchDefinition = {
  title: 'Search records', initialCriteria: { text: '' },
  loadForm: () => import('./CollectionSearchForm'),
};
export function moduleSearchDefinition(module: AppModuleDefinition): BsModuleSearchDefinition {
  return module.search ?? { ...collectionSearch, title: `Search ${module.label}` };
}
export function moduleListLeaf(module: AppModuleDefinition) {
  return module.children.find(page => page.kind === 'list');
}

/** Same owner scope is used in the toolbar, popup and List page. */
export function moduleSearchOwner(module: AppModuleDefinition, contextIds: Record<string, string> | undefined, _recordId?: string | null) {
  if (module.contextRelations?.length && module.contextKey)
    return bsContextQueryKey(module.contextKey, contextIds ?? {}, appContextRelations());
  return (module.requiredContexts ?? []).map(key => contextIds?.[key] ?? '').join(':');
}
