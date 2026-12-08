import type { BsEnterpriseColumnConfig, BsEnterpriseDataType, BsEnterpriseFilterOperator, BsEnterpriseFilterRule } from '../../core/types';

/** All standard condition choices belong to the grid, NOT to individual column JSON files. */
export type FilterInputKind = 'text' | 'number' | 'date' | 'time' | 'datetime-local' | 'select' | 'boolean';
export type FilterValueCount = 0 | 1 | 2;
export interface FilterOperatorDefinition {
  id: BsEnterpriseFilterOperator;
  label: string;
  labelKey: string;
  values: FilterValueCount;
}

const definitions: Record<BsEnterpriseFilterOperator, FilterOperatorDefinition> = {
  contains: { id: 'contains', label: 'Text contains', labelKey: 'TextContains', values: 1 },
  notContains: { id: 'notContains', label: 'Text does not contain', labelKey: 'TextDoesNotContain', values: 1 },
  startsWith: { id: 'startsWith', label: 'Text starts with', labelKey: 'TextStartsWith', values: 1 },
  endsWith: { id: 'endsWith', label: 'Text ends with', labelKey: 'TextEndsWith', values: 1 },
  equals: { id: 'equals', label: 'Equals', labelKey: 'Equals', values: 1 },
  notEquals: { id: 'notEquals', label: 'Does not equal', labelKey: 'DoesNotEqual', values: 1 },
  gt: { id: 'gt', label: 'Greater than', labelKey: 'GreaterThan', values: 1 },
  gte: { id: 'gte', label: 'Greater than or equal to', labelKey: 'GreaterThanOrEqualTo', values: 1 },
  lt: { id: 'lt', label: 'Less than', labelKey: 'LessThan', values: 1 },
  lte: { id: 'lte', label: 'Less than or equal to', labelKey: 'LessThanOrEqualTo', values: 1 },
  between: { id: 'between', label: 'Is between', labelKey: 'IsBetween', values: 2 },
  notBetween: { id: 'notBetween', label: 'Is not between', labelKey: 'IsNotBetween', values: 2 },
  isEmpty: { id: 'isEmpty', label: 'Is empty', labelKey: 'IsEmpty', values: 0 },
  isNotEmpty: { id: 'isNotEmpty', label: 'Is not empty', labelKey: 'IsNotEmpty', values: 0 },
  isTrue: { id: 'isTrue', label: 'Is true', labelKey: 'IsTrue', values: 0 },
  isFalse: { id: 'isFalse', label: 'Is false', labelKey: 'IsFalse', values: 0 },
  today: { id: 'today', label: 'Today', labelKey: 'Today', values: 0 },
  yesterday: { id: 'yesterday', label: 'Yesterday', labelKey: 'Yesterday', values: 0 },
  tomorrow: { id: 'tomorrow', label: 'Tomorrow', labelKey: 'Tomorrow', values: 0 },
  thisWeek: { id: 'thisWeek', label: 'This week', labelKey: 'ThisWeek', values: 0 },
  lastWeek: { id: 'lastWeek', label: 'Last week', labelKey: 'LastWeek', values: 0 },
  thisMonth: { id: 'thisMonth', label: 'This month', labelKey: 'ThisMonth', values: 0 },
  lastMonth: { id: 'lastMonth', label: 'Last month', labelKey: 'LastMonth', values: 0 },
  thisYear: { id: 'thisYear', label: 'This year', labelKey: 'ThisYear', values: 0 },
  lastYear: { id: 'lastYear', label: 'Last year', labelKey: 'LastYear', values: 0 }
};
const EMPTY = ['isEmpty', 'isNotEmpty'] as const;
const EQUALITY = ['equals', 'notEquals'] as const;
const NUMERIC = [...EQUALITY, 'gt', 'gte', 'lt', 'lte', 'between', 'notBetween', ...EMPTY] as const;
const TEXT = ['contains', 'notContains', 'startsWith', 'endsWith', ...EQUALITY, ...EMPTY] as const;
const RELATIVE = ['today', 'yesterday', 'tomorrow', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'thisYear', 'lastYear'] as const;

export const filterTypeRegistry: Record<BsEnterpriseDataType, { defaultOperator: BsEnterpriseFilterOperator; operators: readonly BsEnterpriseFilterOperator[]; input: FilterInputKind }> = {
  text: { defaultOperator: 'contains', operators: TEXT, input: 'text' },
  email: { defaultOperator: 'contains', operators: TEXT, input: 'text' },
  url: { defaultOperator: 'contains', operators: TEXT, input: 'text' },
  number: { defaultOperator: 'equals', operators: NUMERIC, input: 'number' },
  integer: { defaultOperator: 'equals', operators: NUMERIC, input: 'number' },
  float: { defaultOperator: 'equals', operators: NUMERIC, input: 'number' },
  decimal: { defaultOperator: 'equals', operators: NUMERIC, input: 'number' },
  currency: { defaultOperator: 'equals', operators: NUMERIC, input: 'number' },
  percent: { defaultOperator: 'equals', operators: NUMERIC, input: 'number' },
  date: { defaultOperator: 'equals', operators: [...NUMERIC, ...RELATIVE], input: 'date' },
  time: { defaultOperator: 'equals', operators: NUMERIC, input: 'time' },
  datetime: { defaultOperator: 'equals', operators: [...NUMERIC, ...RELATIVE], input: 'datetime-local' },
  boolean: { defaultOperator: 'isTrue', operators: ['isTrue', 'isFalse', ...EQUALITY, ...EMPTY], input: 'boolean' },
  select: { defaultOperator: 'equals', operators: [...EQUALITY, ...EMPTY], input: 'select' }
};

export const operatorLabels: Record<BsEnterpriseFilterOperator, string> = Object.fromEntries(
  Object.values(definitions).map(item => [item.id, item.label])
) as Record<BsEnterpriseFilterOperator, string>;
export const operatorsFor = (type?: string): BsEnterpriseFilterOperator[] => [...(filterTypeRegistry[type as BsEnterpriseDataType] ?? filterTypeRegistry.text).operators];
export const defaultOperatorFor = (type?: string): BsEnterpriseFilterOperator => (filterTypeRegistry[type as BsEnterpriseDataType] ?? filterTypeRegistry.text).defaultOperator;
export const operatorDefinition = (operator: BsEnterpriseFilterOperator): FilterOperatorDefinition => definitions[operator];
export const operatorValueCount = (operator: BsEnterpriseFilterOperator): FilterValueCount => definitions[operator]?.values ?? 1;
export const inputForColumn = (column: BsEnterpriseColumnConfig): FilterInputKind => (filterTypeRegistry[column.dataType ?? 'text'] ?? filterTypeRegistry.text).input;
export const allowedOperatorsFor = (column: BsEnterpriseColumnConfig): BsEnterpriseFilterOperator[] => {
  const supported = operatorsFor(column.dataType);
  if (!column.allowedOperators?.length) return supported;
  const selected = supported.filter(op => column.allowedOperators!.includes(op));
  return selected.length ? selected : supported; // unknown legacy operators must not disable filtering
};
export const allowsOperator = (column: BsEnterpriseColumnConfig, operator: BsEnterpriseFilterOperator): boolean => allowedOperatorsFor(column).includes(operator);

/** Keep a previously applied condition when editing another part of the filter. */
export function freshColumnRule(column: BsEnterpriseColumnConfig): BsEnterpriseFilterRule {
  return { id: `column-${column.id}`, columnId: column.id, operator: allowedOperatorsFor(column)[0] ?? defaultOperatorFor(column.dataType), value: '' };
}

export function isValidCondition(rule: BsEnterpriseFilterRule | undefined, column: BsEnterpriseColumnConfig): boolean {
  if (!rule || rule.columnId !== column.id || !allowsOperator(column, rule.operator)) return false;
  const count = operatorValueCount(rule.operator);
  if (count >= 1 && (!rule.value || !String(rule.value).trim())) return false;
  if (count === 2 && (!rule.value2 || !String(rule.value2).trim())) return false;
  if (count === 0) return true;
  // Type-check the entered operands, not only their presence. Avoid silently
  // accepting invalid dates/NaN as a filter that returns zero records.
  const type = column.dataType ?? 'text';
  const validValue = (value: string | undefined): boolean => {
    if (!value?.trim()) return false;
    if (['number', 'integer', 'float', 'decimal', 'currency', 'percent'].includes(type)) {
      const numeric = value.trim().replace(/,/g, '').replace(/^[$€£₹]\s*/, '').replace(/%$/, '');
      return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(numeric) && Number.isFinite(Number(numeric)) &&
        (type !== 'integer' || Number.isInteger(Number(numeric)));
    }
    if (type === 'time') {
      const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
      return !!match && Number(match[1]) < 24 && Number(match[2]) < 60 && Number(match[3] ?? 0) < 60;
    }
    if (type === 'boolean') return ['true', 'false', '1', '0'].includes(value.trim().toLowerCase());
    if (type === 'date' || type === 'datetime') {
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
      if (!match) return false;
      const y = Number(match[1]), m = Number(match[2]), day = Number(match[3]);
      const date = new Date(y, m - 1, day);
      if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== day) return false;
      return type === 'date' ? /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) :
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(value.trim()) && !Number.isNaN(Date.parse(value.trim()));
    }
    return true;
  };
  return validValue(rule.value) && (count < 2 || validValue(rule.value2));
}
