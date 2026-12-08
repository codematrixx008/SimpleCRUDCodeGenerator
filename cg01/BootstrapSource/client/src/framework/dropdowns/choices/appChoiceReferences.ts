import type { AppModuleDefinition } from '../../registry/moduleTypes';
import type { StoreState } from '../../data/appData.types';

/** Modules declare usage; the master service never knows Employee or Household fields. */
export function referencedChoiceNames(modules: readonly AppModuleDefinition[], data: StoreState, groupId: number) {
  const names = new Set<string>();
  for (const module of modules) {
    const usage = module.choiceUsage;
    if (!usage) continue;
    const fields = Object.entries(usage.bindings).filter(([, group]) => group === groupId).map(([field]) => field);
    if (!fields.length) continue;
    for (const row of usage.values(data)) for (const field of fields)
      if (typeof row[field] === 'string' && row[field]) names.add(row[field]);
  }
  return names;
}
