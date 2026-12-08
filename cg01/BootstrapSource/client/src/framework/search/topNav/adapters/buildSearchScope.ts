import type { BsAppliedGridSearch, BsEnterpriseColumnInput, BsEnterpriseFilterGroup, BsEnterpriseGridQuery } from 'my-bs-controls/enterprise-grid';
import type { TopSearchDefinition } from '../../../registry/topSearchDefinition';

/** One description of the search used by the request, grid headers and toolbar. */
export function resolveListSearchScope(
  term: string, definition: TopSearchDefinition,
): BsAppliedGridSearch | undefined {
  const text = term.trim();
  if (!text) return undefined;
  const fields = definition.searchFields ?? [];
  if (!fields.length) return { text };
  const seen = new Set<string>();
  const rules = fields.map((field, index) => {
    const columnId = String(field);
    if (!columnId.trim() || (definition.kind === 'gridId' && (!Number.isSafeInteger(Number(columnId)) || Number(columnId) <= 0))) {
      throw new Error(`Invalid configured search field: ${columnId}`);
    }
    if (seen.has(columnId)) throw new Error(`Duplicate configured search field: ${columnId}`);
    seen.add(columnId);
    return {id:`navbar-${index}`,columnId,operator:'contains' as const,value:text};
  });
  return { text, criteria: {id:'navbar',combinator:'or',rules} };
}

export function validateListSearchColumns(scope: BsAppliedGridSearch | undefined, availableColumns: readonly BsEnterpriseColumnInput<any>[]) {
  for (const rule of scope?.criteria?.rules ?? []) {
    if ('rules' in rule) continue;
    const { columnId } = rule;
    const candidate = availableColumns.find(column =>
      ('ColumnName' in column ? column.ColumnName : column.id) === columnId);
    if (!candidate) throw new Error(`Unregistered searchable column: ${columnId}`);
    const type = ('ColumnName' in candidate ? candidate.DataType : candidate.dataType ?? 'text').toLowerCase();
    if (!['text','varchar','nvarchar','char','nchar','email','url','select'].includes(type)) {
      throw new Error(`Column ${columnId} does not support contains search`);
    }
    if (!('ColumnName' in candidate) && candidate.searchable === false) {
      throw new Error(`Column ${columnId} is not searchable`);
    }
  }
}

/** The List owns its editable filters and the provider owns request serialization. */
export function mapListSearchScope(query: BsEnterpriseGridQuery, scope: BsAppliedGridSearch | undefined, kind: TopSearchDefinition['kind']): BsEnterpriseGridQuery {
  if (!scope) return query;
  const {text, criteria: navbar} = scope;
  if (!navbar) return {...query, search:text};
  if (kind === 'gridId') {
    return {...query, search:'', criteriaAdvanced:navbar};
  }
  const old = query.filters.advanced;
  const advanced: BsEnterpriseFilterGroup = old.rules.length ? {
    id:'navbar-and-existing',combinator:'and',rules:[old,navbar],
  } : {id:'navbar-and-existing',combinator:'and',rules:[navbar]};
  return {...query, search:'', filters:{...query.filters,advanced}};
}

export function buildSearchScope(
  query: BsEnterpriseGridQuery, term: string, definition: TopSearchDefinition,
  availableColumns?: readonly BsEnterpriseColumnInput<any>[],
): BsEnterpriseGridQuery {
  const scope = resolveListSearchScope(term, definition);
  if (definition.kind === 'normal' && availableColumns) validateListSearchColumns(scope, availableColumns);
  return mapListSearchScope(query, scope, definition.kind);
}
