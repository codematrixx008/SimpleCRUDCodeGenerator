import type { BsEnterpriseFilterGroup, BsEnterpriseFilterRule, BsEnterpriseGridQuery, BsAppliedGridSearch } from 'my-bs-controls/enterprise-grid';
import type { GridChooserMetadata } from '../../../../packages/grid-query-core/src/index.mjs';
import type { CustomSearchDefinition, CustomSearchDraft, CustomSearchFieldMapping } from './customSearch.types';
import { mapListSearchScope } from '../topNav/adapters/buildSearchScope';

const equality = ['equals', 'notEquals'];
const ordered = [...equality, 'gt', 'gte', 'lt', 'lte', 'between', 'notBetween'];
const operators = {
  text: [...equality, 'contains', 'notContains', 'startsWith', 'endsWith'],
  integer: ordered, decimal: ordered, boolean: equality, date: ordered, datetime: ordered,
};
const metadataTypes = {
  text: ['text', 'varchar', 'nvarchar', 'char', 'nchar', 'email', 'url'],
  integer: ['integer', 'int', 'bigint', 'smallint', 'tinyint'],
  decimal: ['decimal', 'numeric', 'number', 'float', 'currency', 'percent'],
  boolean: ['boolean', 'bit'], date: ['date'], datetime: ['datetime', 'datetime2', 'datetimeoffset'],
};
const isRange = (field: CustomSearchFieldMapping) => ['between', 'notBetween'].includes(field.operator);
const positiveId = (value: number) => Number.isSafeInteger(value) && value > 0;

export function validateDefinition(definition: CustomSearchDefinition) {
  if (!/^[a-zA-Z0-9_-]+$/.test(definition.id) || !definition.title.trim() || !definition.titleKey || !positiveId(definition.gridId) || typeof definition.loadForm !== 'function' || (!definition.fields.length && !definition.contextAdapter) || (definition.combinator !== undefined && !['and', 'or'].includes(definition.combinator))) {
    throw Error('Invalid custom search registration.');
  }
  if (definition.contextAdapter) {
    if (definition.fields.length || !Object.keys(definition.initialValues).length ||
      Object.values(definition.initialValues).some(value => typeof value !== 'string')) {
      throw Error('Invalid protected search registration.');
    }
    return;
  }
  const keys = new Set<string>();
  for (const field of definition.fields) {
    if (!positiveId(field.columnId) || !operators[field.valueKind]?.includes(field.operator) || isRange(field) !== Boolean(field.value2Field)) throw Error(`Invalid mapping: ${field.field}`);
    for (const key of [field.field, field.value2Field]) {
      if (key === undefined) continue;
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(key) || ['constructor', 'prototype'].includes(key) || keys.has(key) || !Object.hasOwn(definition.initialValues, key) || typeof definition.initialValues[key] !== 'string') throw Error(`Invalid or duplicate search field: ${key}`);
      keys.add(key);
    }
  }
  if (Object.keys(definition.initialValues).some(key => !keys.has(key))) throw Error('Unmapped initial search field.');
}

export function validateMetadata(definition: CustomSearchDefinition, metadata: GridChooserMetadata) {
  validateDefinition(definition);
  if (metadata.GridId !== definition.gridId) throw Error('Search metadata does not match the registered grid.');
  const columns = metadata.Tables.flatMap(table => table.Columns);
  for (const field of definition.fields) {
    const column = columns.find(item => item.ColumnId === field.columnId);
    if (!column || column.IsRowId || !column.Selectable || field.columnId === metadata.RowIdColumnId || !metadataTypes[field.valueKind].includes(column.DataType.toLowerCase())) throw Error(`Unavailable or incompatible search column: ${field.columnId}`);
  }
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateValue(kind: CustomSearchFieldMapping['valueKind'], value: string) {
  if (value.length > 500) return false;
  switch (kind) {
    case 'text': return true;
    case 'integer': return /^-?\d{1,19}$/.test(value) && BigInt(value) >= -9223372036854775808n && BigInt(value) <= 9223372036854775807n;
    case 'decimal': return /^-?\d+(\.\d+)?$/.test(value) && value.replace(/[-.]/g, '').length <= 38;
    case 'boolean': return value === 'true' || value === 'false';
    case 'date': return validDate(value);
    case 'datetime': return validDate(value.slice(0, 10)) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(value) && !Number.isNaN(Date.parse(value));
  }
}

// Compare exact decimal strings without converting to a lossy JS number.
function numericOrder(a: string, b: string) {
  const scale = Math.max(a.split('.')[1]?.length ?? 0, b.split('.')[1]?.length ?? 0);
  const scaled = (value: string) => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole + fraction.padEnd(scale, '0')); };
  const left = scaled(a), right = scaled(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

function compare(kind: CustomSearchFieldMapping['valueKind'], a: string, b: string) {
  if (kind === 'integer' || kind === 'decimal') return numericOrder(a, b);
  if (kind === 'datetime') return Date.parse(a) - Date.parse(b);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function buildCustomCriteria(definition: CustomSearchDefinition, draft: CustomSearchDraft) {
  validateDefinition(definition);
  const errors: Record<string, string> = {};
  const rules: BsEnterpriseFilterRule[] = [];
  if (Object.keys(draft).some(key => !Object.hasOwn(definition.initialValues, key) || typeof draft[key] !== 'string')) throw Error('Unknown search draft field.');
  if (definition.contextAdapter) {
    const errors = definition.contextAdapter.validate(draft);
    return { criteria: { id: definition.id, combinator: 'and' as const, rules }, errors, valid: Object.keys(errors).length === 0 };
  }
  for (const [index, field] of definition.fields.entries()) {
    const value = draft[field.field]?.trim() ?? '';
    const value2 = field.value2Field ? draft[field.value2Field]?.trim() ?? '' : undefined;
    if (!value && !value2) continue;
    if (!value || !validateValue(field.valueKind, value)) errors[field.field] = 'Enter a valid search value.';
    if (field.value2Field && (!value2 || !validateValue(field.valueKind, value2))) errors[field.value2Field] = 'Enter a valid range end.';
    if (errors[field.field] || (field.value2Field && errors[field.value2Field])) continue;
    if (value2 && compare(field.valueKind, value, value2) > 0) { errors[field.value2Field!] = 'Range end must not precede start.'; continue; }
    rules.push({ id: `${definition.id}-${index}`, columnId: String(field.columnId), operator: field.operator, value, ...(value2 !== undefined ? { value2 } : {}) });
  }
  // Also validate separately authored lower and upper bounds for the same column.
  for (const lower of definition.fields.filter(field => field.operator === 'gte' || field.operator === 'gt')) {
    const upper = definition.fields.find(field => field.columnId === lower.columnId && ['lte', 'lt'].includes(field.operator));
    const a = draft[lower.field]?.trim(), b = upper && draft[upper.field]?.trim();
    if (upper && a && b && !errors[lower.field] && !errors[upper.field] && definition.combinator !== 'or' && compare(lower.valueKind, a, b) > 0) errors[upper.field] = 'Range end must not precede start.';
  }
  const criteria: BsEnterpriseFilterGroup = { id: definition.id, combinator: definition.combinator ?? 'and', rules };
  return { criteria, errors, valid: rules.length > 0 && Object.keys(errors).length === 0 };
}

export function combineCriteria(...groups: (BsEnterpriseFilterGroup | undefined)[]) {
  const active = groups.filter((group): group is BsEnterpriseFilterGroup => Boolean(group?.rules.length));
  return active.length > 1 ? { id: 'combined-search', combinator: 'and' as const, rules: active } : active[0];
}

export function mapCustomSearchQuery(query: BsEnterpriseGridQuery, navbar: BsAppliedGridSearch | undefined, custom: BsEnterpriseFilterGroup | undefined): BsEnterpriseGridQuery {
  const mapped = mapListSearchScope(query, navbar, 'gridId');
  return { ...mapped, criteriaAdvanced: combineCriteria(query.criteriaAdvanced, navbar?.criteria, custom) };
}

export function definitionRevision(definition: CustomSearchDefinition) {
  return JSON.stringify([definition.gridId, definition.fields, definition.combinator, definition.initialValues, ...(definition.contextAdapter ? ['protected-context'] : [])]);
}

export function encodeApplied(definition: CustomSearchDefinition, draft: CustomSearchDraft) {
  return { formId: definition.id, revision: definitionRevision(definition), draftJson: JSON.stringify(draft) };
}

export function decodeApplied(definitions: readonly CustomSearchDefinition[], stored?: Record<string, string>) {
  const definition = definitions.find(item => item.id === stored?.formId);
  if (!definition || !stored || stored.revision !== definitionRevision(definition)) return undefined;
  try {
    const draft = JSON.parse(stored.draftJson) as CustomSearchDraft;
    const built = buildCustomCriteria(definition, draft);
    return built.valid ? { definition, draft, criteria: built.criteria } : undefined;
  } catch { return undefined; }
}
