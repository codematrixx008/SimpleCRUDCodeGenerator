import type { ValueKind, ValueFormat } from 'my-bs-controls';

/** Employee-only transport type contracts. No local query catalog, SQL planner or runtime engine. */
export type NumericGridRow = Record<string, unknown>;
export type NumericGridColumn = {
  ColumnId: number;
  ColumnHeader: string;
  DataType: string;
  ColumnOrder: number;
  IsHidden?: boolean;
  Searchable?: boolean;
  isLink?: boolean;
  openTab?: number;
  displayType?: string;
  valueKind?: ValueKind;
  format?: ValueFormat;
  rendererKey?: string;
  width?: number;
  minWidth?: number;
  align?: string;
  headerAlignment?: string;
  pinned?: 'left' | 'right' | null;
  options?: { value: string | number; label: string }[];
};
export type NumericGridSchema = { RowIdColumnId: number; Columns: NumericGridColumn[] };
export type NumericFilterRule = { Id: string; ColumnId: number; Operator: string; Value?: string | number | boolean | null; Value2?: string | number | boolean | null };
export type NumericFilterGroup = { Id: string; Combinator: 'and' | 'or'; Rules: (NumericFilterRule | NumericFilterGroup)[] };
export type NumericFilters = { Columns: Record<string, { SelectedValues?: (string | number | boolean | null)[]; Rule?: NumericFilterRule }>; Advanced: NumericFilterGroup };
export type GridQueryRequest = {
  ColumnIds?: number[];
  GridId: number;
  PageNumber: number;
  PageSize: number;
  IncludeSchema: boolean;
  Sort: { ColumnId: number; Direction: 'asc' | 'desc' }[];
  Filters: NumericFilters;
  Search: string;
  TimeZone?: string;
  ContextIds?: Record<string, string | number>;
  Criteria?: Record<string, unknown>;
};
export type GridQueryResponse = {
  GridId: number;
  SchemaVersion: number;
  Schema?: NumericGridSchema;
  ExportCapabilities?: { DateRangeLabel?: string; Formats?: ('csv' | 'xlsx' | 'pdf')[]; AllowSelected?: boolean; AllowAllMatching?: boolean };
  Data: { PageNumber: number; PageSize: number; TotalCount: number; TotalPages: number; Rows: NumericGridRow[] };
};
export type GridChooserMetadata = {
  GridId: number;
  SchemaVersion: number;
  RowIdColumnId: number;
  DefaultVisibleColumnIds: number[];
  Tables: {
    TableId: number;
    TableName: string;
    TableLabel: string;
    Columns: { ColumnId: number; ColumnHeader: string; DataType: string; IsRowId: boolean; Selectable: boolean; DefaultVisible: boolean }[];
  }[];
};
