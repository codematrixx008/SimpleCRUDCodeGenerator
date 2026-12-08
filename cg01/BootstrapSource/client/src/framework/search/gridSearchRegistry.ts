import { bsSearchScope, type BsSearchCriteria } from 'my-bs-controls';
import { registeredModules } from '../registry/moduleRegistry';
import { moduleListLeaf, moduleSearchOwner } from './moduleSearchRegistry';
import type { NumericFilterGroup } from '../../../packages/grid-query-core/src/index.mjs';
/** Employee's module-level Search popup is disabled; column-header search remains active. */
export const GRID_SEARCH_IDS: Readonly<Record<string, number>> = {};
export function gridIdForSearch(_moduleKey: string): number | null { return null; }
export function gridSearchScope(moduleKey: string, dataSource: string, scopeKey: string, contextIds: Record<string,string> = {}): string | null {
  const module = registeredModules.find(item => item.key === moduleKey);
  const list = module && moduleListLeaf(module);
  if (!module || !list) return null;
  const owner = moduleSearchOwner(module, contextIds);
  return bsSearchScope(module.id, list.id, `${dataSource}:${scopeKey}`, owner);
}
export function readNumericSearchCriteria(criteria: BsSearchCriteria | undefined, gridId: number): { Advanced: NumericFilterGroup } | undefined {
  if (!criteria?.expression) return undefined;
  const parsed: unknown = JSON.parse(criteria.expression);
  if (!parsed || typeof parsed !== 'object' || !('GridId' in parsed) || !('Advanced' in parsed) || parsed.GridId !== gridId) throw Error('Applied search does not match this GridId');
  return { Advanced: parsed.Advanced as NumericFilterGroup };
}
