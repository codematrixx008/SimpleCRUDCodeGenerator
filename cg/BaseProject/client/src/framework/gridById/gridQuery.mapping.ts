import { readTemporalKind } from 'my-bs-controls';
import type {
  BsEnterpriseColumnConfig,
  BsEnterpriseGridPageRequest,
  BsEnterpriseGridFilterModel,
  BsEnterpriseGridQuery,
  BsEnterpriseGridDataSource,
  BsEnterpriseGridRow,
  BsEnterpriseFilterGroup,
  BsEnterpriseFilterRule,
} from 'my-bs-controls/enterprise-grid';
import type {
  NumericGridSchema,
  NumericFilters,
  NumericFilterGroup,
  NumericFilterRule,
  GridQueryRequest,
} from '../../../packages/grid-query-core/src/index.mjs';

// #region 01 - Numeric identity: the Grid library remains string/UUID compatible
/** Only the opt-in GridId transport requires registered numeric ColumnIds. */
function toNumericColumnId(value: string): number {
  const numeric = Number(value);
  if (!Number.isSafeInteger(numeric) || numeric <= 0 || String(numeric) !== value) {
    throw Error(`GridId mode expects a registered numeric ColumnId (received: ${value})`);
  }
  return numeric;
}
// #endregion

// #region 02 - Existing Filter by Values, Condition and nested Advanced Filter
function toNumericRule(source: BsEnterpriseFilterRule): NumericFilterRule {
  return {
    Id: source.id,
    ColumnId: toNumericColumnId(source.columnId),
    Operator: source.operator,
    ...(source.value !== undefined ? { Value: source.value } : {}),
    ...(source.value2 !== undefined ? { Value2: source.value2 } : {}),
  };
}

function toNumericGroup(source: BsEnterpriseFilterGroup): NumericFilterGroup {
  return {
    Id: source.id,
    Combinator: source.combinator,
    Rules: source.rules.map(item =>
      'rules' in item ? toNumericGroup(item) : toNumericRule(item),
    ),
  };
}

/** Preserve absent vs empty selectedValues; they have different meanings. */
export function toNumericFilters(filters: BsEnterpriseGridFilterModel): NumericFilters {
  return {
    Columns: Object.fromEntries(
      Object.entries(filters.columns).map(([columnId, filter]) => [
        String(toNumericColumnId(columnId)), // JSON property keys are strings
        {
          ...(filter.selectedValues !== undefined
            ? { SelectedValues: filter.selectedValues }
            : {}),
          ...(filter.rule ? { Rule: toNumericRule(filter.rule) } : {}),
        },
      ]),
    ),
    Advanced: toNumericGroup(filters.advanced),
  };
}

function emptyFilters(): BsEnterpriseGridFilterModel {
  return {
    columns: {},
    advanced: { id: 'root', combinator: 'and', rules: [] },
  };
}
// #endregion

// #region 03 - Query and multi-column Sorting
export function toNumericRequest(
  gridId: number,
  request: BsEnterpriseGridQuery | BsEnterpriseGridPageRequest,
  includeSchema = false,
  selectedColumnIds?: number[],
  contextIds: Readonly<Record<string,string|number>> = {},
): GridQueryRequest {
  return {
    ...(selectedColumnIds !== undefined ? { ColumnIds: selectedColumnIds } : {}),
    GridId: gridId,
    PageNumber: request.page + 1,
    PageSize: request.pageSize,
    IncludeSchema: includeSchema,
    Sort: request.sort.map(sort => ({
      ColumnId: toNumericColumnId(sort.columnId),
      Direction: sort.direction,
    })),
    Filters: toNumericFilters(request.filters ?? emptyFilters()),
    Search: request.search ?? '',
    ContextIds: { ...contextIds },
    Criteria: request.criteriaAdvanced ? {Advanced: toNumericGroup(request.criteriaAdvanced)} : {},
  };
}
// #endregion

// #region 04 - Distinct Values and CSV Export use the same numeric query contract
type DistinctRequest = Parameters<
  NonNullable<BsEnterpriseGridDataSource<BsEnterpriseGridRow>['loadDistinctValues']>
>[0];

type ExportRequest = Parameters<
  NonNullable<BsEnterpriseGridDataSource<BsEnterpriseGridRow>['exportRows']>
>[0];

export function toNumericDistinctRequest(
  gridId: number,
  request: DistinctRequest,
  selectedColumnIds?: number[],
  contextIds: Readonly<Record<string,string|number>> = {},
) {
  return {
    ...toNumericRequest(
      gridId,
      { ...request, page: 0, pageSize: 1 },
      false,
      selectedColumnIds,
      contextIds,
    ),
    ColumnId: toNumericColumnId(request.columnId),
  };
}

export function toNumericExportRequest(
  gridId: number,
  request: ExportRequest,
  selectedColumnIds?: number[],
  contextIds: Readonly<Record<string,string|number>> = {},
) {
  return {
    ...toNumericRequest(
      gridId,
      { ...request, page: 0, pageSize: 1 },
      false,
      selectedColumnIds,
      contextIds,
    ),
    Format: request.format,
    ...(request.columnIds
      ? { ColumnIds: request.columnIds.map(toNumericColumnId) }
      : {}),
    ...(request.selectedIds ? { SelectedRowIds: request.selectedIds } : {}),
  };
}
// #endregion

// #region 05 - Numeric schema -> generic Grid column props
export function fromNumericSchema(
  schema: NumericGridSchema,
): { columns: BsEnterpriseColumnConfig[]; rowIdField: string } {
  return {
    rowIdField: String(schema.RowIdColumnId),
    columns: schema.Columns.map(column => {
      const dataType = (readTemporalKind(column.DataType) ?? column.displayType ?? column.DataType) as BsEnterpriseColumnConfig['dataType'];
      const numeric = ['number', 'integer', 'decimal', 'float', 'currency', 'percent'].includes(column.valueKind ?? dataType ?? '');
      // Numeric SQL seed alignments predate the app preference. FormatJson.align explicitly pins a grid column.
      return {
        id: String(column.ColumnId),
        field: String(column.ColumnId),
        headerName: column.ColumnHeader,
        dataType,
        valueKind: column.valueKind,
        format: column.format,
        visible: !column.IsHidden,
        sortable: true,
        filterable: true,
        searchable: !column.IsHidden && column.Searchable !== false,
        openTab: column.openTab,
        link: column.isLink,
        width: column.width,
        minWidth: column.minWidth,
        rendererKey: column.rendererKey,
        pinned: column.pinned,
        choiceOptions: column.options,
        headerAlignment: (column.headerAlignment ?? column.align) as BsEnterpriseColumnConfig['headerAlignment'],
        align: numeric ? column.format?.align : column.align as BsEnterpriseColumnConfig['align'],
      };
    }),
  };
}
// #endregion
