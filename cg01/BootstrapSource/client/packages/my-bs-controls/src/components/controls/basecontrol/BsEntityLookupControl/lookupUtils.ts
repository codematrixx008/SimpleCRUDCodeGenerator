import type { BsLookupFilters, BsLookupItem, BsLookupSelection, BsLookupValue, BsLookupCascade } from './types';
/** Stable serialization means equivalent filter objects do not trigger additional requests. */
export function bsLookupFilterKey(filters: BsLookupFilters = {}): string {
  return JSON.stringify(Object.entries(filters)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b)));
}
/** IDs remain opaque. 1 (number) and '1' (string) compare for dropdown selection only. */
export function bsLookupSameId(a: BsLookupSelection, b: BsLookupSelection): boolean {
  return a !== '' && b !== '' && String(a) === String(b);
}
export function bsLookupNormalizeItems(items: BsLookupItem[]): BsLookupItem[] {
  if (!Array.isArray(items)) throw new Error('Entity lookup must return an array of {id,text}.');
  const seen = new Set<string>();
  return items.map((item) => {
    if (!item || !['string', 'number'].includes(typeof item.id) || !Number.isFinite(typeof item.id === 'number' ? item.id : 0) || typeof item.text !== 'string') {
      throw new Error('Invalid lookup item: expected {id: string | number, text: string}.');
    }
    const key = String(item.id);
    if (key === '' || seen.has(key)) throw new Error(`Invalid or duplicate lookup key: ${key}`);
    seen.add(key);
    return item;
  });
}
export function bsLookupSelectByString(items: BsLookupItem[], value: string): BsLookupValue | '' {
  return items.find(item => String(item.id) === value)?.id ?? '';
}

/** Filter relational rows on the client, using the same normalized SP response.
 * No global cache: options are kept only by the mounted lookup hook.
 */
export function bsLookupCascadeOptions(items: BsLookupItem[], cascade: BsLookupCascade | undefined,
  mode: 'client'|'server', filters: BsLookupFilters): BsLookupItem[] {
  if (!cascade || mode !== 'client') return items;
  const parent = filters[cascade.filterName];
  if (parent === null || parent === undefined || parent === '') return [];
  return items.filter(item => item.parentKey === cascade.parentKey &&
    item.parentId !== null && item.parentId !== undefined && String(item.parentId) === String(parent));
}
