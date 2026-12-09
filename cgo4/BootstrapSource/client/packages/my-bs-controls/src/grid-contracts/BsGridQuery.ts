/**
 * Canonical, serializable Grid API envelope for ALL modules.
 * The UI Grid's request (which contains AbortSignal) is deliberately separate.
 * System predicates are framework-owned; they are not user-editable Grid filters.
 */
export interface BsGridFilterRule {
  id: string;
  columnId: string;
  operator: string;
  value?: string;
  value2?: string;
}
export interface BsGridFilterGroup<TRule extends BsGridFilterRule = BsGridFilterRule> {
  id: string;
  combinator: 'and' | 'or';
  rules: (TRule | BsGridFilterGroup<TRule>)[];
}
export interface BsGridQuery<
  TRule extends BsGridFilterRule = BsGridFilterRule,
  TColumnFilter = unknown,
> {
  scopeKey: string;
  page: number;
  pageSize: number;
  sort: { columnId: string; direction: 'asc' | 'desc' }[];
  filters: {
    system: BsGridFilterGroup<TRule>;
    columns: Record<string, TColumnFilter>;
    advanced: BsGridFilterGroup<TRule>;
  };
  search: string;
}

/** Compact, JSON-serializable wire representation. In-memory grid state remains
 * complete and is never mutated by transport optimization. */
export interface BsCompactGridQuery<
  TRule extends BsGridFilterRule = BsGridFilterRule,
  TColumnFilter = unknown,
> {
  scopeKey: string;
  page: number;
  pageSize: number;
  sort?: { columnId: string; direction: 'asc' | 'desc' }[];
  filters?: {
    system?: BsGridFilterGroup<TRule>;
    columns?: Record<string, TColumnFilter>;
    advanced?: BsGridFilterGroup<TRule>;
  };
  search?: string;
}

/** Drop only inactive/null values from column filters, not meaningful falsy
 * operands (0, false, or even an explicit empty string for equals/isEmpty). */
function bsNonEmptyValue(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    const items = value.map(bsNonEmptyValue).filter(item => item !== undefined);
    return items.length ? items : undefined;
  }
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      const next = bsNonEmptyValue(child);
      if (next !== undefined) result[key] = next;
    }
    return Object.keys(result).length ? result : undefined;
  }
  return value;
}

/** Remove empty nested filter groups recursively. Keep leaf predicates intact,
 * including explicit empty-string operands and value-less unary operators. */
function bsCompactFilterGroup<TRule extends BsGridFilterRule>(
  group: BsGridFilterGroup<TRule>,
): BsGridFilterGroup<TRule> | undefined {
  if (!group || !Array.isArray(group.rules)) throw new Error('Invalid Grid filter group');
  const rules: (TRule | BsGridFilterGroup<TRule>)[] = [];
  for (const rule of group.rules) {
    if ('rules' in rule) {
      const nested = bsCompactFilterGroup(rule);
      if (nested) rules.push(nested);
      continue;
    }
    // Ignore incomplete UI placeholder predicates; preserve valid explicit
    // empty-string values and unary predicates (isEmpty/today/...).
    if (typeof rule.columnId !== 'string' || !rule.columnId.trim() ||
        typeof rule.operator !== 'string' || !rule.operator.trim()) continue;
    const leaf = bsNonEmptyValue(rule) as TRule | undefined;
    if (leaf) rules.push(leaf);
  }
  return rules.length ? { id: group.id, combinator: group.combinator, rules } : undefined;
}

/** All List, distinct, export and adjacent Grid requests must call this
 * at the HTTP boundary. Omitted filters mean no user filters; scoped
 * endpoints still REQUIRE their system context and fail closed if absent. */
export function bsCompactGridQuery<TRule extends BsGridFilterRule, TColumnFilter>(
  query: BsGridQuery<TRule, TColumnFilter>,
): BsCompactGridQuery<TRule, TColumnFilter> {
  const result: BsCompactGridQuery<TRule, TColumnFilter> = {
    scopeKey: query.scopeKey,
    page: query.page,
    pageSize: query.pageSize,
  };
  if (query.sort?.length) result.sort = query.sort.map(rule => ({ ...rule }));
  const filters: NonNullable<BsCompactGridQuery<TRule, TColumnFilter>['filters']> = {};
  const system = query.filters?.system && bsCompactFilterGroup(query.filters.system);
  const advanced = query.filters?.advanced && bsCompactFilterGroup(query.filters.advanced);
  const columns: Record<string, TColumnFilter> = {};
  for (const [columnId, value] of Object.entries(query.filters?.columns ?? {})) {
    const compact = bsNonEmptyValue(value);
    if (compact !== undefined) columns[columnId] = compact as TColumnFilter;
  }
  if (system) filters.system = system;
  if (Object.keys(columns).length) filters.columns = columns;
  if (advanced) filters.advanced = advanced;
  if (Object.keys(filters).length) result.filters = filters;
  if (query.search?.trim()) result.search = query.search;
  return result;
}

export const bsEmptyFilterGroup = (id: string): BsGridFilterGroup => ({ id, combinator: 'and', rules: [] });

/** Reserved virtual columns are NOT ordinary grid columns. The server maps
 * @context.* values to registered module relationships, and independently
 * verifies the resulting scope. It MUST NOT trust a client-provided row ID set.
 */
export function bsSystemContextFilters(contextIds: Readonly<Record<string, string>> = {}): BsGridFilterGroup {
  return {
    id: 'gc-system', combinator: 'and',
    rules: Object.entries(contextIds).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => {
      if (!/^[a-zA-Z][\w-]{0,63}$/.test(key) || typeof value !== 'string' || !value.trim())
        throw new Error('Invalid entity context');
      return { id: `gc-context-${key}`, columnId: `@context.${key}`, operator: 'equals', value };
    }),
  };
}

/** Server-side, fail-closed decoding. Only an AND of unique, direct context
 * equality rules is valid. OR/nested/invented operators cannot widen scope.
 */
export function bsContextFromSystemFilters(group: BsGridFilterGroup): Record<string, string> {
  if (!group || group.combinator !== 'and' || !Array.isArray(group.rules))
    throw new Error('Invalid system filter group');
  const contextIds: Record<string, string> = {};
  for (const rule of group.rules) {
    if (!rule || !('columnId' in rule) || typeof rule.columnId !== 'string' ||
        !/^@context\.[a-zA-Z][\w-]{0,63}$/.test(rule.columnId) ||
        rule.operator !== 'equals' || typeof rule.value !== 'string' || !rule.value.trim() ||
        (rule.value2 !== undefined && rule.value2 !== ''))
      throw new Error('Unsupported system context filter');
    const key = rule.columnId.slice('@context.'.length);
    if (Object.hasOwn(contextIds, key)) throw new Error('Duplicate context filter');
    contextIds[key] = rule.value;
  }
  return contextIds;
}

/** Module Search is a separate AND branch of the user's advanced filters.
 * @search-text is a reserved server/local adapter predicate over searchable
 * record fields, rather than an extra `criteria` payload property.
 */
export function bsWithModuleTextSearch<TRule extends BsGridFilterRule>(
  advanced: BsGridFilterGroup<TRule>, text?: string,
): BsGridFilterGroup<TRule> {
  const q = text?.trim();
  if (!q) return advanced;
  const rule = { id: 'gc-module-search-text', columnId: '@search-text', operator: 'contains', value: q } as TRule;
  return { id: 'gc-effective-query', combinator: 'and', rules: [advanced, {
    id: 'gc-module-search', combinator: 'and', rules: [rule],
  }] };
}

/** Pure serializer: values are deliberately copied to avoid leaking grid state
 * mutations between requests. Backend-specific endpoints consume this DTO.
 */
export function bsCreateGridQuery<TRule extends BsGridFilterRule, TColumnFilter>(input: {
  scopeKey: string;
  page: number;
  pageSize: number;
  sort: { columnId: string; direction: 'asc' | 'desc' }[];
  filters: { columns: Record<string, TColumnFilter>; advanced: BsGridFilterGroup<TRule> };
  search: string;
  system?: BsGridFilterGroup<TRule>;
  moduleText?: string;
}): BsGridQuery<TRule, TColumnFilter> {
  return {
    scopeKey: input.scopeKey, page: input.page, pageSize: input.pageSize,
    sort: input.sort.map(item => ({ ...item })),
    filters: {
      system: input.system ?? bsEmptyFilterGroup('gc-system') as BsGridFilterGroup<TRule>,
      columns: { ...input.filters.columns },
      advanced: bsWithModuleTextSearch(input.filters.advanced, input.moduleText),
    },
    search: input.search,
  };
}

/** Parse only the compiler-generated, conjunctive Search Form subgroup.
 * Virtual text rules in OR/nested user branches are refused, not silently
 * ignored or accidentally treated as a broader query.
 */
export function bsSplitModuleTextSearch<TRule extends BsGridFilterRule>(
  advanced: BsGridFilterGroup<TRule>,
): { advanced: BsGridFilterGroup<TRule>; moduleText: string } {
  if (!advanced || !Array.isArray(advanced.rules)) throw new Error('Invalid advanced filters');
  const groups = advanced.rules.filter((entry): entry is BsGridFilterGroup<TRule> => 'rules' in entry);
  // Contact advanced search also uses `gc-module-search` for ordinary column
  // rules; only a subgroup containing the reserved virtual predicate is special.
  const search = groups.find(entry => entry.id === 'gc-module-search' &&
    entry.rules.some(rule => 'columnId' in rule && rule.columnId === '@search-text'));
  let clean = advanced;
  let moduleText = '';
  if (search) {
    if (advanced.id !== 'gc-effective-query' || advanced.combinator !== 'and' ||
      groups.filter(entry => entry.id === 'gc-module-search').length !== 1 ||
      search.combinator !== 'and' || search.rules.length !== 1 ||
      !('columnId' in search.rules[0]) || search.rules[0].columnId !== '@search-text' ||
      search.rules[0].operator !== 'contains' || typeof search.rules[0].value !== 'string')
      throw new Error('Invalid module search group');
    moduleText = search.rules[0].value.trim();
    clean = { ...advanced, rules: advanced.rules.filter(entry => entry !== search) };
  }
  const hasVirtualText = (group: BsGridFilterGroup<TRule>): boolean => group.rules.some(rule =>
    'rules' in rule ? hasVirtualText(rule) : rule.columnId === '@search-text');
  if (hasVirtualText(clean)) throw new Error('Unexpected virtual search predicate');
  return { advanced: clean, moduleText };
}
