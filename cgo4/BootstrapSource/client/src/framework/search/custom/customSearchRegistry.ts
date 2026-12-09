import type { AppModuleDefinition, AppPageDefinition } from '../../registry/moduleTypes';
import { validateDefinition } from './customSearchCriteria';
import type { CustomSearchDefinition } from './customSearch.types';

const empty: readonly CustomSearchDefinition[] = [];

/** Initial port supports unowned GridId Lists only; fail closed for other targets. */
export function resolveCustomSearchForms(module: AppModuleDefinition, leaf: AppPageDefinition, workspace: string) {
  const forms = leaf.customSearchForms;
  if (!forms?.length) return empty;
  if (leaf.kind !== 'list' || (!forms.every(form => form.contextAdapter) && leaf.topSearch?.kind !== 'gridId') || leaf.toolbar === 'page' || leaf.gridActions === 'page' || leaf.requiresRecord || module.listScope !== 'collection' || (module.requiredContextsByWorkspace?.[workspace] ?? module.requiredContexts ?? []).length || module.requiresContextPolicy) return empty;
  const ids = new Set<string>();
  for (const form of forms) {
    validateDefinition(form);
    if (ids.has(form.id) || form.gridId !== (leaf.topSearch?.kind === 'gridId' ? leaf.topSearch.gridId : forms[0].gridId)) throw Error(`Invalid custom search target: ${form.id}`);
    ids.add(form.id);
  }
  return forms;
}
