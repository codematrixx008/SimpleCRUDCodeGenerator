export const OPTION_SOURCES = ['Department', 'Country', 'Skill', 'State', 'StateByCountry', 'City', 'CityByState', 'Currency', 'TimeZone', 'PhoneOwner', 'Role', 'EmployeeManager'] as const;
export type SourceKey = typeof OPTION_SOURCES[number];
export type OptionValue = number | string;
// Current catalog value policy is deliberately separate from the generic OptionItem contract.
const stringValueSources: ReadonlySet<SourceKey> = new Set(['PhoneOwner']);
/** Current source policy, separate from generic number/string OptionItem semantics. */
export function sourceParentPolicy(source: SourceKey): { key: string; required: boolean } | undefined {
  if (source === 'State' || source === 'StateByCountry') return { key: 'countryId', required: source === 'StateByCountry' };
  if (source === 'City' || source === 'CityByState') return { key: 'stateId', required: source === 'CityByState' };
  return undefined;
}
export function sourceStoredValue(source: SourceKey, value: unknown): OptionValue | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[1-9]\d*$/.test(value))) return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) return null;
  return stringValueSources.has(source) ? String(id) : id;
}
/** Preserve multi-select order and numeric/string identity; do not coerce arrays to one ID. */
export function sourceStoredValues(source: SourceKey, value: unknown): OptionValue[] {
  const values = Array.isArray(value) ? value : [value];
  return [...new Set(values.map(item => sourceStoredValue(source, item)).filter((item): item is OptionValue => item !== null))];
}
export type FilterValue = OptionValue | boolean | null;
export interface OptionItem {
  id: OptionValue;
  value: OptionValue;
  displayText: string;
  disabled?: boolean;
  cells?: Record<string, unknown>;
}
export type OptionQuery = { sourceKey: SourceKey; filters?: Record<string, FilterValue> } & (
  { mode: 'list' } | { mode: 'search'; searchText: string; limit?: number } | { mode: 'resolve'; selectedValues: OptionValue[] }
);
export type CorrelatedQuery = OptionQuery & { requestKey: string };
export type OptionSourceResult = { requestKey: string; sourceKey: SourceKey } & (
  { status: 'ok'; items: OptionItem[]; hasMore: boolean } | { status: 'error'; code: string; retryable: boolean }
);
export type OptionResult = Extract<OptionSourceResult, { status: 'ok' }>;
export interface OptionBatchResult { sources: OptionSourceResult[] }
export type OptionTransport = (queries: CorrelatedQuery[], signal: AbortSignal) => Promise<OptionBatchResult>;
export const queryKey = (q: OptionQuery): string => JSON.stringify([
  q.sourceKey, q.mode, Object.entries(q.filters ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  q.mode === 'search' ? [q.searchText.trim(), q.limit ?? 100] : q.mode === 'resolve' ? q.selectedValues : null,
]);
export const queryWeight = (q: OptionQuery) => q.mode === 'list' ? 500 : q.mode === 'search' ? q.limit ?? 100 : 100;
/** Runtime boundary for typed JSON and developer-owned popup results. Numeric/string
 * identities remain distinct, and display metadata cannot masquerade as a selection. */
export function isOptionItem(item: unknown): item is OptionItem {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const row = item as Partial<OptionItem>;
  const scalar = (value: unknown) => typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && value.trim().length > 0;
  return scalar(row.id) && scalar(row.value) && typeof row.displayText === 'string' &&
    (row.disabled === undefined || typeof row.disabled === 'boolean') &&
    (row.cells == null || typeof row.cells === 'object' && !Array.isArray(row.cells));
}
/** Current SQL sources use a positive INT identity and a source-specific scalar value. */
export function isSourceOptionItem(item: unknown, query: OptionQuery): item is OptionItem {
  if (!isOptionItem(item) || typeof item.id !== 'number' || sourceStoredValue(query.sourceKey, item.id) !== item.value ||
      (query.mode !== 'resolve' && item.disabled)) return false;
  const parent = sourceParentPolicy(query.sourceKey);
  const expected = parent && query.filters?.[parent.key];
  if (expected != null && item.cells?.[parent!.key] !== expected) return false;
  return query.mode !== 'resolve' || query.selectedValues.includes(item.value);
}
export function optionLookupItem(item: OptionItem) {
  const cells = Object.fromEntries(Object.entries(item.cells ?? {}).filter((entry): entry is [string, string | number | null] =>
    entry[1] === null || typeof entry[1] === 'string' || typeof entry[1] === 'number'));
  return { id: item.value, recordId: item.id, text: item.displayText, disabled: item.disabled, cells };
}
export function optionDropdownItem(item: OptionItem) {
  const lookup = optionLookupItem(item);
  return { value: String(item.value), label: item.displayText, disabled: item.disabled, cells: lookup.cells };
}
export function requireCompleteList(result: OptionResult): OptionItem[] {
  if (result.hasMore) throw Error('The configured local option source exceeds its approved bound. Use server search.');
  return result.items;
}
