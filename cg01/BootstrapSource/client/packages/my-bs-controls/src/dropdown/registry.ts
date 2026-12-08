import type { BsDropdownBatchLoader, BsDropdownFilters, BsDropdownItem, BsDropdownLoaders, BsDropdownSourceConfig, BsSourceValue } from './types';
import type { DropdownOption } from '../components/controls/basecontrol/BsDropdownControl/BsDropdownControl';

/** Per-application registry; consumers extend it without patching the npm package. */
export function createBsDropdownRegistry(loaders: BsDropdownLoaders = {}): BsDropdownLoaders {
  return { ...loaders };
}

export function bsDropdownOptions(items: readonly BsDropdownItem[], config: BsDropdownSourceConfig): DropdownOption[] {
  const mode = config.valueMode ?? 'id';
  return items.map(item => ({
    value: String(mode === 'name' ? (item.value ?? item.text) : item.id),
    label: item.text,
    disabled: Boolean(item.disabled),
  }));
}

/** Merge same-key parent filters, or use an unrestricted query if one subscriber needs all rows. */
export function bsMergeBatchFilters(requests: readonly {key: string; filters: BsDropdownFilters}[]): Record<string, BsDropdownFilters> {
  const groups = new Map<string, BsDropdownFilters[]>();
  for (const request of requests) groups.set(request.key, [...(groups.get(request.key) ?? []), request.filters]);
  const result: Record<string, BsDropdownFilters> = {};
  for (const [key, filters] of groups) {
    if (filters.some(f => Object.keys(f).length === 0)) continue;
    const names = [...new Set(filters.flatMap(f => Object.keys(f)))];
    const merged: BsDropdownFilters = {};
    for (const name of names) {
      // The current SQL batch API accepts stateId(s) and companyId(s).
      // Arbitrary new filters may be registered by an application-specific loader.
      if (filters.some(f => f[name] == null || f[name] === '')) continue;
      const values = [...new Set(filters.flatMap(f => {
        const v = f[name];
        return Array.isArray(v) ? v.map(String) : [String(v)];
      }))];
      if (values.length === 1) merged[name] = isPositiveInteger(values[0]) ? Number(values[0]) : values[0];
      else {
        const plural = name.endsWith('Id') ? `${name}s` : `${name}Values`;
        merged[plural] = values.map(v => isPositiveInteger(v) ? Number(v) : v);
      }
    }
    if (Object.keys(merged).length) result[key] = merged;
  }
  return result;
}
function isPositiveInteger(value: string): boolean { return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)); }

/** Restrict each subscriber to its requested parent, even when other subscribers share a batch. */
export function bsFilterParent(items: readonly BsDropdownItem[], parentKey: string, parentId: BsSourceValue): BsDropdownItem[] {
  return items.filter(item => item.parentKey?.toLowerCase() === parentKey.toLowerCase() && String(item.parentId) === String(parentId));
}

export type { BsDropdownBatchLoader };
