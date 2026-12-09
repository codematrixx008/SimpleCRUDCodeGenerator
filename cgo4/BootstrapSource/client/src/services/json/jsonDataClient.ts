/** Browser-side queries for rows already loaded by the application. */
import type { BsEnterpriseGridQuery } from 'my-bs-controls/enterprise-grid';
export function applyJsonGridSearch<T extends Record<string, unknown>>(
  records: T[], query: BsEnterpriseGridQuery, searchFields?: readonly (keyof T)[],
): { rows: T[]; totalCount: number; hasMore: boolean } {
  const filters = (query.filters ?? {}) as { columns?: Record<string, {
    selectedValues?: unknown[]; rule?: JsonRule;
  }>; advanced?: JsonRuleGroup };
  const text = query.search.trim().toLocaleLowerCase();
  let rows = records.filter(r => !text || (searchFields ? searchFields.map(field => r[field]) : Object.values(r)).some(value => String(value ?? '').toLocaleLowerCase().includes(text)));
  rows = rows.filter(r => Object.entries(filters.columns ?? {}).every(([field, filter]) =>
    (!filter.selectedValues?.length || filter.selectedValues.some(value => String(value) === String(r[field] ?? '')))
    && (!filter.rule || matchesRule(r, { ...filter.rule, columnId: filter.rule.columnId || field })))
    && matchesGroup(r, filters.advanced));
  const sorts = Array.isArray(query.sort) ? query.sort as { columnId: string; direction: 'asc'|'desc' }[] : [];
  rows = [...rows].sort((left, right) => {
    for (const item of sorts) {
      const av = left[item.columnId], bv = right[item.columnId];
      const comparison = typeof av === 'number' && typeof bv === 'number' ? av-bv
        : String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true });
      if (comparison) return item.direction === 'desc' ? -comparison : comparison;
    }
    return 0;
  });
  const totalCount = rows.length;
  const page = Math.max(0, Math.floor(query.page));
  const pageSize = Math.max(1, Math.floor(query.pageSize));
  return { rows: rows.slice(page * pageSize, (page+1) * pageSize), totalCount, hasMore: (page+1)*pageSize < totalCount };
}

type JsonRule = { columnId: string; operator: string; value?: unknown };
type JsonRuleGroup = { combinator?: 'and'|'or'; rules: Array<JsonRule | JsonRuleGroup> };
function matchesRule(row: Record<string, unknown>, rule: JsonRule): boolean {
  const original = row[rule.columnId];
  const value = String(original ?? '').toLocaleLowerCase();
  const target = String(rule.value ?? '').toLocaleLowerCase();
  switch(rule.operator) {
    case 'contains': return value.includes(target);
    case 'notContains': return !value.includes(target);
    case 'equals': return value === target;
    case 'notEquals': return value !== target;
    case 'startsWith': return value.startsWith(target);
    case 'endsWith': return value.endsWith(target);
    case 'isTrue': return original === true;
    case 'isFalse': return original === false;
    case 'isEmpty': return original == null || original === '';
    case 'isNotEmpty': return original != null && original !== '';
    case 'gt': return Number(original) > Number(rule.value);
    case 'lt': return Number(original) < Number(rule.value);
    default: return true;
  }
}
function matchesGroup(row: Record<string, unknown>, group?: JsonRuleGroup): boolean {
  if (!group?.rules?.length) return true;
  const tests = group.rules.map(child => 'rules' in child
    ? matchesGroup(row, child) : matchesRule(row, child));
  return group.combinator === 'or' ? tests.some(Boolean) : tests.every(Boolean);
}
