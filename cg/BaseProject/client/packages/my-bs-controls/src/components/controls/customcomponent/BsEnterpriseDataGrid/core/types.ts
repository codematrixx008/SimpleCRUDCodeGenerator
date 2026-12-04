import { readTemporalKind, type ValueKind, type ValueFormat } from '../../../shared/temporalFormatting';
import type { BsRecordPreviewConfig, BsRecordPreviewRequest } from '../../BsRecordPreview/types';
import type { ReactNode, MouseEvent } from 'react';
import type { SchemaColumnDef } from '../types';
/** A row may use an entity-specific primary key; supply getRowKey when id is absent. */
export type BsEnterpriseGridRow = { id?: string | number; [key: string]: unknown };
export type BsEnterpriseDataType = 'text' | 'number' | 'integer' | 'float' | 'decimal' | 'currency' | 'percent' | 'date' | 'time' | 'datetime' | 'boolean' | 'email' | 'url' | 'select';
export type BsEnterprisePinSide = 'left' | 'right' | null;
export interface BsEnterpriseColumnConfig {
  id: string; field: string; headerName: string; displayValueLabel?: (value: string) => string; dataType?: BsEnterpriseDataType;
  valueKind?: ValueKind; format?: ValueFormat;
  width?: number; minWidth?: number; maxWidth?: number; visible?: boolean;
  sortable?: boolean; filterable?: boolean; searchable?: boolean; resizable?: boolean;
  reorderable?: boolean; hideable?: boolean; pinnable?: boolean; pinned?: BsEnterprisePinSide; editable?: boolean;
  required?: boolean; readOnly?: boolean; copyable?: boolean; exportable?: boolean;
  align?: 'left' | 'center' | 'right'; headerAlignment?: 'left' | 'center' | 'right';
  formatterKey?: string; editorKey?: string; rendererKey?: string;
  className?: string; cellClassName?: string; headerClassName?: string;
  choices?: string[]; choiceOptions?: { value: string | number; label: string }[];
  allowedOperators?: BsEnterpriseFilterOperator[];
  link?: boolean; openTab?: string | number; showPopup?: boolean;
  preview?: BsRecordPreviewConfig;
  schema?: SchemaColumnDef<any>;
  /** Schema-specific render/edit metadata stays outside persisted Redux state. */
  customFormat?: (value: unknown) => string;
  customValidate?: (value: unknown, row: any) => string | null;
  optionProviderKey?: string;
  optionParams?: SchemaColumnDef<any>['optionParams'];
  validationRules?: { minLength?: number; maxLength?: number; min?: number; max?: number; pattern?: string };
}
export type BsEnterpriseSortDirection = 'asc' | 'desc';
export interface BsEnterpriseSortRule { columnId: string; direction: BsEnterpriseSortDirection }
export type BsEnterpriseFilterOperator = 'contains' | 'notContains' | 'equals' | 'notEquals' | 'startsWith' | 'endsWith' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'notBetween' | 'isTrue' | 'isFalse' | 'today' | 'yesterday' | 'tomorrow' | 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'lastYear' | 'isEmpty' | 'isNotEmpty';
export interface BsEnterpriseFilterRule { id: string; columnId: string; operator: BsEnterpriseFilterOperator; value?: string; value2?: string }
export interface BsEnterpriseFilterGroup { id: string; combinator: 'and' | 'or'; rules: (BsEnterpriseFilterRule | BsEnterpriseFilterGroup)[] }
export interface BsAppliedGridSearch { text: string; criteria?: BsEnterpriseFilterGroup }
export type BsGridFilterClearMode = 'search' | 'all';
export interface BsEnterpriseColumnFilter { selectedValues?: string[]; rule?: BsEnterpriseFilterRule }
export interface BsEnterpriseGridFilterModel { columns: Record<string, BsEnterpriseColumnFilter>; advanced: BsEnterpriseFilterGroup }
export interface BsEnterpriseColumnState { width: number; visible: boolean; pinned: BsEnterprisePinSide }
export interface BsEnterpriseGridAppearance { density: 'compact' | 'normal' | 'comfortable'; cellWrap: boolean; horizontalLines: boolean; verticalLines: boolean; verticalAlign?: 'top' | 'middle' | 'bottom' }
/** Session view state only: never a server column preference or a row-data cache. */
export interface BsGridViewportState {
  queryKey: string;
  scrollTop: number;
  scrollLeft: number;
  anchorRowId?: string;
  anchorRowIndex?: number;
  anchorOffset?: number;
}
export interface BsEnterpriseGridState {
  viewport?: BsGridViewportState;
  sort: BsEnterpriseSortRule[]; filters: BsEnterpriseGridFilterModel; search: string;
  columns: Record<string, BsEnterpriseColumnState>; columnOrder: string[];
  selectedRowIds: string[]; page: number; pageSize: number;
  appearance?: BsEnterpriseGridAppearance;
  /** Inherit application-wide appearance or explicitly override for this grid. */
  appearanceMode?: 'inherit' | 'custom';
}
export interface BsGridToolbarCapabilities {
  advancedFiltering?: boolean;
  exportFormats?: readonly BsEnterpriseExportFormat[];
}

export interface BsEnterpriseGridFeatures {
  sorting: boolean; filtering: boolean; conditionFiltering?: boolean; advancedFiltering: boolean; selection: boolean;
  editing: boolean; pagination: boolean; columnResizing: boolean; columnReordering: boolean;
  columnPinning: boolean; columnChooser: boolean; rowContextMenu: boolean;
  exporting: boolean; importing: boolean; keyboard: boolean; printing: boolean; virtualization: boolean;
}
export type BsEnterpriseGridMode = 'client-pagination' | 'client-infinite' | 'server-pagination' | 'server-infinite';
/** SmartOffice mode aliases are interpreted by BsBaseDataGrid, never by a second engine. */
export type BsEnterpriseModeInput = BsEnterpriseGridMode | 'paged' | 'infinite';
export type BsEnterpriseColumnInput<T = BsEnterpriseGridRow> = BsEnterpriseColumnConfig | SchemaColumnDef<T>;
export type BsEnterpriseScrollMode = 'pagination' | 'infinite';
export interface BsEnterpriseGridPageRequest { page: number; pageSize: number; sort: BsEnterpriseSortRule[]; filters: BsEnterpriseGridFilterModel; search: string; signal: AbortSignal; refreshToken?: number; criteriaAdvanced?: BsEnterpriseFilterGroup; queryTag?: string }
/** Serializable query identity shared by all List modules. Lifecycle controls stay on PageRequest. */
export type BsEnterpriseGridQuery = Omit<BsEnterpriseGridPageRequest, 'signal' | 'refreshToken'>;
export type BsGridDownloadFormat = 'csv' | 'xlsx' | 'pdf';
export interface BsGridExportSource {
  gridId: number;
  contextIds: Readonly<Record<string, string | number>>;
  dateRangeLabel?: string;
  formats?: readonly BsGridDownloadFormat[];
  allowSelected?: boolean;
  allowAllMatching?: boolean;
}
export interface BsGridExportContext extends BsGridExportSource {
  query: BsEnterpriseGridQuery;
  selectedIds: string[];
  /** Current visible ColumnIds in rendered order; optional for legacy export callers. */
  columnIds?: string[];
}

export interface BsEnterpriseGridPageResult<T extends BsEnterpriseGridRow> { rows: T[]; totalCount?: number; hasMore?: boolean }
export interface BsEnterpriseGridDataSource<T extends BsEnterpriseGridRow> {
  loadPage(request: BsEnterpriseGridPageRequest): Promise<BsEnterpriseGridPageResult<T>>;
  loadDistinctValues?(request: Omit<BsEnterpriseGridPageRequest, 'page' | 'pageSize'> & {columnId: string}): Promise<{values: string[]; totalDistinct?: number; truncated?: boolean}>;
  exportRows?(request: Omit<BsEnterpriseGridPageRequest, 'page' | 'pageSize'> & {format: BsEnterpriseExportFormat; selectedIds?: string[]; columnIds?: string[]; headerLanguage?: string}): Promise<{content: string; mimeType: string; fileName: string}>;
}
export interface BsEnterpriseAcceptedPage<T extends BsEnterpriseGridRow> {
  request: BsEnterpriseGridPageRequest;
  rows: readonly T[];
  totalCount?: number;
  rowId?: string;
}
export interface BsEnterpriseGridLoadState { loading: boolean; error: string | null; hasMore: boolean; loadedCount: number; totalCount?: number; firstPage: number }
export interface BsEnterpriseGridConfig {
  exportFormats?: readonly BsEnterpriseExportFormat[];
  mode?: BsEnterpriseModeInput; maxPages?: number; infiniteThresholdPx?: number; virtualOverscan?: number; refreshKey?: number;
  title?: string; addLabel?: string; height?: string | number; rowHeight?: number;
  density?: 'compact' | 'normal' | 'comfortable'; cellVerticalAlign?: 'top' | 'middle' | 'bottom'; pageSize?: number;
  pageSizeOptions?: number[]; showToolbar?: boolean; showFooter?: boolean;
  /** Default false: row clicks never change checkbox selection. */
  rowClickSelection?: boolean;
  /** Legacy sizing flag, used only with columnWidthMode: 'fixed'. */
  stretchColumns?: boolean;
  /** Default stretch-last. Fit-last can also narrow the last column down to its minimum. */
  columnWidthMode?: 'fixed' | 'stretch-last' | 'fit-last';
  striped?: boolean; readOnly?: boolean; features?: Partial<BsEnterpriseGridFeatures>;
  defaultSort?: BsEnterpriseSortRule[]; defaultFilters?: Partial<BsEnterpriseGridFilterModel>;
  locale?: string; emptyText?: string; searchPlaceholder?: string;
}
export type BsEnterpriseCellRenderer<T extends BsEnterpriseGridRow> = (args: { value: unknown; row: T; column: BsEnterpriseColumnConfig }) => ReactNode;
export type BsEnterpriseCellValidator<T extends BsEnterpriseGridRow> = (value: unknown, row: T, column: BsEnterpriseColumnConfig) => string | undefined;
export interface BsEnterpriseGridAction<T extends BsEnterpriseGridRow> { id: string; label: string; danger?: boolean; disabled?: (row: T) => boolean; onClick: (row: T) => void }
export type BsEnterpriseExportFormat = 'csv' | 'json' | 'xls';
export interface BsEnterpriseGridApi<T extends BsEnterpriseGridRow> {
  getGridExportContext?(): BsGridExportContext | undefined;
  getState(): BsEnterpriseGridState; setState(next: Partial<BsEnterpriseGridState>): void; resetState(): void;
  getSortModel(): BsEnterpriseSortRule[]; setSortModel(model: BsEnterpriseSortRule[]): void; clearSort(): void;
  getFilterModel(): BsEnterpriseGridFilterModel; setFilterModel(model: BsEnterpriseGridFilterModel): void; clearFilters(): void;
  getColumnFilter(columnId: string): BsEnterpriseColumnFilter | undefined; setColumnFilter(columnId: string, filter?: BsEnterpriseColumnFilter): void; clearColumnFilter(columnId: string): void;
  getSearchText(): string; setSearchText(value: string): void;
  getColumnState(): BsEnterpriseGridState['columns']; setColumnState(value: BsEnterpriseGridState['columns']): void;
  showColumn(id: string): void; hideColumn(id: string): void; setColumnWidth(id: string, width: number): void;
  pinColumn(id: string, side: BsEnterprisePinSide): void; moveColumn(id: string, targetIndex: number): void;
  getSelectedRowIds(): string[]; setSelectedRowIds(ids: string[]): void; clearSelection(): void;
  getPagination(): { page: number; pageSize: number }; setPagination(page: number, pageSize?: number): void;
  getRows(): T[]; getVisibleRows(): T[]; refresh(): void;
  /** Explicit user Refresh; normal refresh() remains row-only. */
  refreshConfiguration?(): void;
  loadNextPage(): void; getLoadState(): BsEnterpriseGridLoadState;
  scrollToRow(id: string): void; scrollToColumn(id: string): void; focusCell(rowId: string, columnId: string): void;
  startEdit(rowId: string, columnId: string): void; cancelEdit(): void;
  openAdvancedFilters(): void; openColumnChooser(): void;
  exportData(format: BsEnterpriseExportFormat, selectedOnly?: boolean, headerLanguage?: string): void;
}
/** User selection intent is distinct from hydration/schema/programmatic view changes. */
export interface BsGridStateChangeMeta { selectionOrigin?: 'user' | 'programmatic'; columnLayoutCommit?: boolean; viewportOnly?: boolean }

export interface BsBaseDataGridProps<T extends BsEnterpriseGridRow> {
  /** Standalone consumers without BsToastProvider can supply their feedback owner. */
  onOperationFeedback?: (kind: import('../../../basecontrol/BsToastQueue').BsToastKind, message: string) => void;
  gridExportSource?: BsGridExportSource;
  /** GridId adapter supplies the explicit configuration reload command. */
  onRefreshConfiguration?: () => void;
  rows?: T[]; dataSource?: BsEnterpriseGridDataSource<T>; columns: BsEnterpriseColumnInput<T>[]; config?: BsEnterpriseGridConfig;
  /** Stable identity across pages/batches. Internal selection remains selectedRowIds. */
  getRowKey?: (row: T, index: number) => string | number;
  selectedRowKeys?: (string | number)[]; onSelectedRowKeysChange?: (keys: (string | number)[], selectedRows?: T[]) => void;
  /** Gc emits link intent; host handles numeric ID navigation. */
  onHyperlinkClick?: (args: { row: T; rowIndex: number; columnKey: string; value: unknown; openTab?: string | number; event: MouseEvent<HTMLButtonElement> }) => void;
  onRecordPreviewVisibleCandidates?: (batch:{viewKey:string;requests:BsRecordPreviewRequest<T>[]})=>void;
  onRecordPreviewPrefetchCandidate?: (request: BsRecordPreviewRequest<T>) => void;
  onRecordPreviewPrefetchCancel?: () => void;
  onRecordPreviewHoverStart?: (request: BsRecordPreviewRequest<T>) => void;
  onRecordPreviewHoverEnd?: (request: {rowId:string;previewKey:string;reason?:'leave'|'navigate'}) => void;
  onRecordPreviewRequest?: (request: BsRecordPreviewRequest<T>) => void;
  onCellHover?: (args: { row: T; rowIndex: number; columnKey: string; value: unknown; anchorEl: HTMLElement; event: MouseEvent<HTMLTableCellElement> }) => void;
  /** SmartOffice row-context contracts; existing Gc actions remain available. */
  rowContextMenuItems?: import('../types').RowContextMenuItem<T>[];
  getRowContextMenuItems?: import('../types').GetRowContextMenuItems<T>;
  onRowContextAction?: (args: import('../types').RowContextActionArgs<T>) => void;
  editMode?: import('../types').EditMode; modificationMode?: import('../types').ModificationMode;
  /** Resolve dynamic schema dropdown options without a grid-specific network dependency. */
  resolveColumnOptions?: (args: { providerKey: string; column: SchemaColumnDef<T>; row: T; params?: Record<string, unknown> }) => Promise<{ value: string | number; label: string }[]>;
  renderPopover?: (args: { row: T; column: SchemaColumnDef<T>; value: unknown }) => ReactNode;
  /** Optional pre-existing editor registry, no hard dependency on the Bs grid engine. */
  customEditors?: Record<string, (args: { column: BsEnterpriseColumnConfig; row: T; value: unknown; onSave: (value: unknown) => void; onCancel: () => void }) => ReactNode>;
  /** Optional async schema/rows loaders use the same status UI as the grid's remote provider. */
  loading?: boolean; error?: string | null; onRetry?: () => void;
  state?: BsEnterpriseGridState; defaultState?: Partial<BsEnterpriseGridState>;
  onStateChange?: (next: BsEnterpriseGridState, meta?: BsGridStateChangeMeta) => void;
  /** Application-neutral mapping applied to page, distinct and export requests, never to editable grid state. */
  appliedGridSearch?: BsAppliedGridSearch;
  /** Optional independent authored search; ordinary grid filters remain separate. */
  onClearCustomSearch?: () => void;
  onClearAppliedFilters?: (mode: BsGridFilterClearMode) => Promise<boolean>;
  mapRemoteQuery?: (query: BsEnterpriseGridQuery) => BsEnterpriseGridQuery;
  /** Stable, non-authorizing viewport identity; independent of refresh/projection. */
  viewportScopeKey?: string;
  /** Emitted only after the accepted non-aborted, non-stale remote rows response. */
  onPageAccepted?: (event: BsEnterpriseAcceptedPage<T>) => void;
  /** Optional notification for an accepted remote page failure; does not alter grid error UI. */
  onPageError?: (event: {request: BsEnterpriseGridPageRequest; error: unknown}) => void;
  onRowsChange?: (rows: T[]) => void;
  onCellValueChange?: (args: { row: T; column: BsEnterpriseColumnConfig; value: unknown; previousValue: unknown }) => void | boolean | Promise<void | boolean>;
  onRowClick?: (row: T) => void; onRowDoubleClick?: (row: T) => void;
  onAdd?: () => void; onEdit?: (row: T) => void; onDelete?: (ids: string[]) => void | boolean | Promise<void | boolean>;
  onImport?: (rows: Record<string, string>[]) => void;
  rowActions?: BsEnterpriseGridAction<T>[];
  renderers?: Record<string, BsEnterpriseCellRenderer<T>>;
  validators?: Record<string, BsEnterpriseCellValidator<T>>;
  formatters?: Record<string, (value: unknown, row: T) => string>;
  className?: string;
}
export const isFilterGroup = (entry: BsEnterpriseFilterGroup | BsEnterpriseFilterRule): entry is BsEnterpriseFilterGroup => 'rules' in entry;
export const defaultFeatures: BsEnterpriseGridFeatures = {
  sorting: true, filtering: true, advancedFiltering: true, selection: true,
  editing: true, pagination: true, columnResizing: true, columnReordering: true,
  columnPinning: true, columnChooser: true, rowContextMenu: true,
  exporting: true, importing: true, keyboard: true, printing: true, virtualization: true
};
export const emptyFilters = (): BsEnterpriseGridFilterModel => ({ columns: {}, advanced: { id: 'root', combinator: 'and', rules: [] } });
export function bsInitialGridState<T extends BsEnterpriseGridRow>(columns: BsEnterpriseColumnInput<T>[], config: BsEnterpriseGridConfig = {}, overrides?: Partial<BsEnterpriseGridState>): BsEnterpriseGridState {
  const configuredColumns = [...columns].sort((a, b) =>
    ('ColumnOrder' in a ? a.ColumnOrder : 0) - ('ColumnOrder' in b ? b.ColumnOrder : 0));
  const meta = configuredColumns.map(c => 'ColumnName' in c ? {
    id: c.ColumnName, width: typeof c.width === 'number' ? c.width : typeof c.minWidth === 'number' ? c.minWidth : 160,
    visible: !(c.IsHidden ?? c.isHidden ?? false), pinned: c.pin ?? (c.IsFreeze ? 'left' : null)
  } : { id: c.id, width: c.width ?? 160, visible: c.visible !== false, pinned: c.pinned ?? null });
  const initial: BsEnterpriseGridState = {
    sort: config.defaultSort ?? [],
    filters: { ...emptyFilters(), ...config.defaultFilters }, search: '',
    columns: Object.fromEntries(meta.map(c => [c.id, { width: c.width, visible: c.visible, pinned: c.pinned }])),
    columnOrder: meta.map(c => c.id), selectedRowIds: [], page: 0, pageSize: config.pageSize ?? 25,
    appearance: { density: config.density ?? 'normal', cellWrap: false, horizontalLines: true, verticalLines: true, verticalAlign: config.cellVerticalAlign ?? 'top' },
    appearanceMode: 'inherit',
  };
  // Merge saved state with new schema columns; existing browser sessions must see added fields.
  const validIds = new Set(meta.map(c => c.id));
  const savedOrder = (overrides?.columnOrder ?? []).filter(id => validIds.has(id));
  const columnOrder = [...new Set([...savedOrder, ...meta.map(c => c.id)])];
  const legacyCustom = Boolean(overrides?.appearance) && Object.entries(initial.appearance!).some(([key,value]) =>
    overrides!.appearance![key as keyof BsEnterpriseGridAppearance] !== value);
  return { ...initial, ...overrides, columnOrder,
    appearanceMode: overrides?.appearanceMode ?? (legacyCustom ? 'custom' : 'inherit'),
    columns: { ...initial.columns, ...overrides?.columns },
    appearance: { ...initial.appearance!, ...overrides?.appearance } };
}

/** Native SmartOffice metadata interpretation, owned by this grid — no external mapper. */
export function bsReadSchemaColumn<T extends BsEnterpriseGridRow>(c: SchemaColumnDef<T>): BsEnterpriseColumnConfig {
  const type = c.DataType?.toLowerCase();
  const component = c.ComponentType?.toLowerCase();
  const dataType = readTemporalKind(type) ?? (component === 'checkbox' || type === 'bit' ? 'boolean'
    : component === 'dropdown' ? 'select'
    : component === 'currencytextbox' ? 'currency'
    : component === 'number' || type === 'int' ? 'integer'
    : type === 'float' || type === 'double' ? 'float'
    : type === 'decimal' || type === 'numeric' ? 'decimal'
    : component === 'datepicker' ? 'date'
    : component === 'datetimepicker' ? 'datetime'
    : component === 'timepicker' ? 'time'
    : component === 'hyperlink' ? 'url' : 'text');
  const disabled = c.IsDisabled ?? c.isDisabled ?? false;
  const enabled = c.IsEnabled ?? c.isEnabled ?? true;
  const readOnly = c.IsReadOnly ?? c.isReadOnly ?? false;
  const numericWidth = (v: string | number | undefined): number | undefined => {
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && /^\d+(?:\.\d+)?px$/.test(v.trim())) return parseFloat(v);
    return undefined; // CSS expressions are intentionally not misinterpreted as pixel widths.
  };
  return {
    id: c.ColumnName, field: c.ColumnName, headerName: c.ColumnHeader,
    dataType: c.gridDataType ?? dataType, width: numericWidth(c.width), minWidth: numericWidth(c.minWidth), maxWidth: numericWidth(c.maxWidth),
    visible: !(c.IsHidden ?? c.isHidden ?? false),
    editable: c.IsEditable === true && enabled && !disabled && !readOnly,
    readOnly: readOnly || disabled || !enabled,
    sortable: c.enableSorting !== false, filterable: c.enableFiltering !== false, searchable: c.searchable !== false,
    pinned: c.pin ?? (c.IsFreeze ? 'left' : null), align: c.align, headerAlignment: c.headerAlignment,
    rendererKey: c.rendererKey,
    choices: c.options?.map(o => String(o.value)), choiceOptions: c.options,
    allowedOperators: c.filterOperators as BsEnterpriseColumnConfig['allowedOperators'],
    validationRules: c.validationRules ?? (c.Length && c.Length > 0 ? { maxLength: c.Length } : undefined),
    link: c.isLink || component === 'hyperlink', openTab: c.openTab,
    showPopup: c.showPopup || c.CustomPopover,
    preview: c.preview,
    customFormat: c.format, customValidate: c.validate,
    optionProviderKey: c.optionProviderKey, optionParams: c.optionParams,
    schema: c,
  };
}
