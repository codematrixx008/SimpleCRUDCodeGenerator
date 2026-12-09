import { isFilterGroup, type BsEnterpriseColumnConfig, type BsEnterpriseFilterGroup, type BsEnterpriseFilterRule, type BsEnterpriseGridFilterModel, type BsEnterpriseGridRow } from '../../core/types';
import { allowsOperator, operatorValueCount } from './FilterTypeRegistry';
import { asBoolean, isNumericType, timeSeconds } from '../../core/valueTypes';
export { operatorLabels, operatorsFor } from './FilterTypeRegistry';

const normalized = (value: unknown): string => value == null ? '' : String(value);
const empty = (value: unknown): boolean => value == null || (typeof value === 'string' && value.trim() === '');
const lower = (value: unknown): string => normalized(value).toLocaleLowerCase();
const numerical = (value: unknown): number | null => {
  if (empty(value)) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  // Thousands separators and a leading currency symbol are accepted; arbitrary text is not.
  const trimmed = String(value).trim().replace(/,/g, '').replace(/^[$€£₹]\s*/, '').replace(/%$/, '');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) return null;
  const result = Number(trimmed);
  return Number.isFinite(result) ? result : null;
};
const bool = asBoolean;
// The `date` column compares local calendar days; `datetime` compares instants.
// ISO dates start with YYYY-MM-DD and are treated as calendar dates independent of UTC offset.
const calendarDay = (value: unknown): number | null => {
  if (empty(value)) return null;
  const iso = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(value);
  if (iso) {
    const year = Number(iso[1]), month = Number(iso[2]), day = Number(iso[3]);
    const d = new Date(year, month - 1, day);
    return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? Math.floor(Date.UTC(year, month - 1, day) / 86400000) : null;
  }
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
};
const instant = (value: unknown): number | null => {
  if (empty(value)) return null;
  const result = value instanceof Date ? value.getTime() : new Date(String(value)).getTime();
  return Number.isFinite(result) ? result : null;
};
const relativeDateRange = (operator: BsEnterpriseFilterRule['operator'], now: Date): [number, number] | null => {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  switch (operator) {
    case 'today': break;
    case 'yesterday': start.setDate(start.getDate() - 1); break;
    case 'tomorrow': start.setDate(start.getDate() + 1); break;
    case 'thisWeek': start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); end.setDate(start.getDate() + 6); break;
    case 'lastWeek': start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7); end.setDate(start.getDate() + 6); break;
    case 'thisMonth': start.setDate(1); end.setMonth(start.getMonth() + 1, 0); break;
    case 'lastMonth': start.setMonth(start.getMonth() - 1, 1); end.setFullYear(start.getFullYear(), start.getMonth() + 1, 0); break;
    case 'thisYear': start.setMonth(0, 1); end.setMonth(11, 31); break;
    case 'lastYear': start.setFullYear(start.getFullYear() - 1, 0, 1); end.setFullYear(start.getFullYear(), 11, 31); break;
    default: return null;
  }
  return [calendarDay(start)!, calendarDay(end)!];
};

export function matchRule<T extends BsEnterpriseGridRow>(row: T, rule: BsEnterpriseFilterRule, lookup: Map<string, BsEnterpriseColumnConfig>, now = new Date()): boolean {
  const column = lookup.get(rule.columnId);
  if (!column) return true;
  if (!allowsOperator(column, rule.operator)) return false;
  const raw = row[column.field];
  if (rule.operator === 'isEmpty') return empty(raw);
  if (rule.operator === 'isNotEmpty') return !empty(raw);
  if (rule.operator === 'isTrue') return bool(raw) === true;
  if (rule.operator === 'isFalse') return bool(raw) === false;

  const type = column.dataType ?? 'text';
  const date = type === 'date' || type === 'datetime';
  const range = date ? relativeDateRange(rule.operator, now) : null;
  if (range) {
    const parsedInstant = type === 'datetime' ? instant(raw) : null;
    const actualDay = type === 'datetime' ? parsedInstant === null ? null : calendarDay(new Date(parsedInstant)) : calendarDay(raw);
    return actualDay !== null && actualDay >= range[0] && actualDay <= range[1];
  }
  const required = operatorValueCount(rule.operator);
  if (required >= 1 && empty(rule.value)) return false;
  if (required === 2 && empty(rule.value2)) return false;
  if (empty(raw)) return false;

  const actualText = lower(raw), expectedText = lower(rule.value);
  switch (rule.operator) {
    case 'contains': return actualText.includes(expectedText);
    case 'notContains': return !actualText.includes(expectedText);
    case 'startsWith': return actualText.startsWith(expectedText);
    case 'endsWith': return actualText.endsWith(expectedText);
  }
  let a: number | boolean | string | null, b: number | boolean | string | null, c: number | boolean | string | null;
  if (type === 'boolean') { a = bool(raw); b = bool(rule.value); c = bool(rule.value2); }
  else if (date) { const parse = type === 'date' ? calendarDay : instant; a = parse(raw); b = parse(rule.value); c = parse(rule.value2); }
  else if (isNumericType(type)) { a = numerical(raw); b = numerical(rule.value); c = numerical(rule.value2); }
  else if (type === 'time') {
    const convert = (value: unknown) => { const seconds = timeSeconds(value); return Number.isFinite(seconds) ? seconds : null; };
    a = convert(raw); b = convert(rule.value); c = convert(rule.value2);
  }
  else { a = actualText; b = expectedText; c = lower(rule.value2); }
  if (a === null || b === null) return false;
  switch (rule.operator) {
    case 'equals': return a === b;
    case 'notEquals': return a !== b;
    case 'gt': return a > b;
    case 'gte': return a >= b;
    case 'lt': return a < b;
    case 'lte': return a <= b;
    case 'between': return c !== null && a >= b && a <= c;
    case 'notBetween': return c !== null && (a < b || a > c);
    default: return false;
  }
}
function matchGroup<T extends BsEnterpriseGridRow>(row: T, group: BsEnterpriseFilterGroup, lookup: Map<string, BsEnterpriseColumnConfig>, now: Date): boolean {
  if (!group.rules.length) return true;
  const matches = group.rules.map(rule => isFilterGroup(rule) ? matchGroup(row, rule, lookup, now) : matchRule(row, rule, lookup, now));
  return group.combinator === 'and' ? matches.every(Boolean) : matches.some(Boolean);
}
export function filterRows<T extends BsEnterpriseGridRow>(rows: T[], filters: BsEnterpriseGridFilterModel, search: string, columns: BsEnterpriseColumnConfig[], now = new Date()): T[] {
  const lookup = new Map(columns.map(c => [c.id, c]));
  const q = search.trim().toLocaleLowerCase();
  return rows.filter(row => {
    if (q && !columns.some(c => c.searchable !== false && lower(row[c.field]).includes(q))) return false;
    for (const [id, filter] of Object.entries(filters.columns)) {
      const column = lookup.get(id); if (!column) continue;
      if (filter.selectedValues && !filter.selectedValues.includes(normalized(row[column.field]))) return false;
      if (filter.rule && !matchRule(row, filter.rule, lookup, now)) return false;
    }
    return matchGroup(row, filters.advanced, lookup, now);
  });
}
