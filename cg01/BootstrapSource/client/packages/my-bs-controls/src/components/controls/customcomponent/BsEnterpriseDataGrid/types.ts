import type { BsRecordPreviewConfig } from '../BsRecordPreview/types';
/**
 * Gc Enterprise Grid compatibility contracts (checkpoint A1).
 * Derived from the ENTIRE original BsTanDataGrid/types.ts declaration inventory,
 * plus BsGridCommon.tsx's complete BsTanDataGridBaseProps contract.
 * This file exports TYPES ONLY. It does not opt in any runtime behavior.
 */
import type React from "react";
import type {
    ColumnOrderState, ColumnPinningPosition, ColumnPinningState,
    ColumnSizingState, OnChangeFn, VisibilityState,
} from "@tanstack/react-table";
import type { BsEnterpriseGridMode } from "./core/types";
// External filters: map columnKey -> FilterEntry
export type FiltersMap = Record<string, FilterEntry | undefined>;
export type FilterEntry = {
    filterType?: string;
    condition?: string;
    value?: any;
};
/**
 * A1 contract migration: "paged" / "infinite" are preserved from BsTanDataGrid.
 * The four explicit Enterprise modes are also represented in the Gc contract.
 * IMPORTANT: BsBaseDataGrid.config.mode accepts ONLY BsEnterpriseGridMode
 * and now accepts both historical aliases and four explicit Gc modes.
 */
export type BsEnterpriseSchemaGridMode = "paged" | "infinite" | BsEnterpriseGridMode;
export type Align = "left" | "right" | "center";
export type DbDataType = "Varchar" | "Int" | "Date" | "datetime" | "Bit" | string;
export type RowKey = string | number;
export type EditMode = "none" | "inline" | "external";
export type ModificationMode = "refetch" | "local";
// types.ts
export type RowContextActionId = "select" | "unselect" | "edit" | "delete" | "copyRow" | string;
export type RowContextMenuItem<T = any> = {
    id: string;
    label: string;
    icon?: React.ReactNode;
    danger?: boolean;
    disabled?: boolean | ((row: T) => boolean);
    hidden?: boolean | ((row: T) => boolean);
    children?: RowContextMenuItem<T>[]; // nested submenu
    divider?: boolean; // for separators
};
export type RowContextActionArgs<T> = {
    actionId: string;
    row: T;
    rowIndex: number;
    key: RowKey;
};
export type RowDoubleClickArgs<T> = {
    event: React.MouseEvent<HTMLTableRowElement>;
    row: T;
    rowIndex: number;
    key: RowKey;
};
export type GetRowContextMenuItems<T> = (row: T, rowIndex: number, key: RowKey, ctx?: {
    isSelected: boolean;
}) => RowContextMenuItem<T>[];
// // In your grid props (paged + infinite)
// export interface BsEnterpriseSchemaGridBaseProps<T> {
//   getRowKey?: (row: T, rowIndex: number) => RowKey;
//   /** Optional fixed list of menu items */
//   rowContextMenuItems?: RowContextMenuItem<T>[];
//   /** Optional per-row builder – wins over rowContextMenuItems */
//   getRowContextMenuItems?: GetRowContextMenuItems<T>;
//   /** Raised when a menu item is clicked */
//   onRowContextAction?: (args: RowContextActionArgs<T>) => void;
// }
export type SortExpr = {
    selector: string;
    desc?: boolean;
};
export type FilterExpr = {
    field: string;
    filterType?: string;
    operator: string;
    value?: any;
};
export type DataSourceLoadOptions = {
    skip?: number;
    take?: number;
    page?: number;
    pageSize?: number;
    sort?: SortExpr[];
    filter?: FilterExpr[];
};
export type DataSourceResult<T = any> = {
    data: T[];
    totalCount: number;
};
export type DataSource<T> = {
    load(options: DataSourceLoadOptions): Promise<DataSourceResult<T>>;
    insert?(entity: Partial<T>): Promise<T>;
    update?(key: unknown, changes: Partial<T>): Promise<T>;
    delete?(key: unknown): Promise<void>;
};
export interface SchemaColumnDef<Row = any> {
    /** Canonical generic identity; accepts numeric IDs, strings and UUIDs. */
    ColumnId?: string | number;
    /** Deprecated compatibility alias for existing static SchemaColumnDef consumers. */
    Id?: number;
    ColumnHeader: string;
    ColumnName: string;
    ColumnName_StrCode?: string;
    IsEditable?: boolean;
    IsHidden?: boolean;
    IsFreeze?: boolean;
    IsEnabled?: boolean;
    IsReadOnly?: boolean;
    IsDisabled?: boolean;
    isHidden?: boolean;
    isEnabled?: boolean;
    isReadOnly?: boolean;
    isDisabled?: boolean;
    isLink?: boolean;
    /** Per-column sorting switch; defaults to true when grid sorting is enabled. */
    enableSorting?: boolean;
    /** Per-column filter switch; defaults to true when grid filtering is enabled. */
    enableFiltering?: boolean;
    /** Optional whitelist for the filter popup. Values use the Bs grid condition ids. */
    filterOperators?: string[];
    preview?: BsRecordPreviewConfig;
    showPopup?: boolean;
    openTab?: string | number;
    DataType: DbDataType;
    ComponentType: "Textbox" | "Dropdown" | "Checkbox" | "Number" | "DatePicker" | "CurrencyTextbox" | "Hyperlink" | "Custom" | string;
    Length?: number;
    DbDateType?: DbDataType;
    CustomPopover?: boolean;
    Email?: string;
    options?: {
        value: string | number;
        label: string;
    }[];
    optionProviderKey?: string;
    optionParams?: Record<string, any> | ((row: Row) => Record<string, any>);
    format?: (val: any) => string;
    validate?: (val: any, row: Row) => string | null;
    editor?: string;
    ColumnOrder: number;
    /** Optional initial pinning position */
    pin?: "left" | "right";
    /** Preferred width (number = px, string = any CSS) */
    width?: number | string;
    /** Minimum allowed width (number = px, string = CSS, e.g. '10rem') */
    minWidth?: number | string;
    /** Maximum allowed width */
    maxWidth?: number | string;
    align?: Align;
    /** EnterpriseGrid-only presentation metadata for legacy-compatible native SchemaColumnDef. */
    gridDataType?: 'text' | 'number' | 'integer' | 'float' | 'decimal' | 'currency' | 'percent' | 'date' | 'time' | 'datetime' | 'boolean' | 'email' | 'url' | 'select';
    rendererKey?: string;
    headerAlignment?: 'left' | 'center' | 'right';
    searchable?: boolean;
    validationRules?: { minLength?: number; maxLength?: number; min?: number; max?: number; pattern?: string };
}
export interface BsEnterpriseSchemaColumnDef<Row = any> extends SchemaColumnDef<Row> {
    /** Unique key used by BsStack / grid */
    key: string;
    /** Overrides ColumnHeader if provided */
    title?: string;
    /** Optional custom renderer */
    render?: (row: Row) => React.ReactNode;
}
export type Column<Row = any> = BsEnterpriseSchemaColumnDef<Row>;
export type ToggleRowArgs<T = any> = {
    event?: React.SyntheticEvent;
    row: T;
    rowIndex: number;
    key: RowKey;
    isSelected: boolean;
};
export interface ShowPopupArgs<T = any> {
    event: React.MouseEvent<HTMLDivElement>;
    row: T;
    rowIndex: number;
    columnKey: string;
    columnDef?: BsEnterpriseSchemaColumnDef<T>;
    value: any;
    anchorEl: HTMLElement;
}
export type ToggleSelectAllArgs = {
    event?: React.SyntheticEvent;
    isChecked: boolean;
};
export type HyperlinkClickArgs<T> = {
    event: React.MouseEvent<HTMLButtonElement | HTMLAnchorElement>;
    row: T;
    rowIndex: number;
    columnKey: string;
    columnDef: BsEnterpriseSchemaColumnDef<T> | undefined;
    value: any;
};
export type CellRenderContext<T> = {
    row: T;
    rowIndex: number;
    columnKey: string;
    columnDef: BsEnterpriseSchemaColumnDef<T>;
    value: any;
};
export type CellRenderer<T> = (ctx: CellRenderContext<T>) => React.ReactNode;
export interface BsEnterpriseSchemaGridProps<T> extends BsEnterpriseSchemaGridBaseProps<T> {
    /** Which engine to use */
    mode?: BsEnterpriseSchemaGridMode;
}
export type ExportPayload = DataSourceLoadOptions & {
    // moduleId: number | null;   // allows null
    exportType: "CSV" | "XLS";
    exportAll?: boolean;
    dateFrom?: string; // or Date; but string is safer for API
    dateTo?: string;
    selectedIds?: number[];
};


/**
 * Complete Gc-owned copy of the original BsTanDataGridBaseProps contract.
 * A1: CONTRACT ONLY. These props are NOT yet accepted by the live
 * BsBaseDataGrid component; support is staged across A2/A3/B/C.
 * The live grid's existing BsBaseDataGridProps and Redux-backed
 * selectedRowIds remain unchanged.
 */
export interface BsEnterpriseSchemaGridBaseProps<T> {
    // core
    columns: BsEnterpriseSchemaColumnDef<T>[];
    dataSource: DataSource<T> | T[];
    height?: number | string;
    rowSelectionPin?: ColumnPinningPosition | false;
    fillAvailableWidth?: boolean; // default true
    useFillerColumn?: boolean; // default false
    // paging / infinite config
    pageIndex?: number;
    pageSize?: number;
    /** Optional externally persisted paged-grid view state (Phase 6). */
    onGridPaginationChange?: (pagination: { pageIndex: number; pageSize: number }) => void;
    scrollTop?: number;
    onScrollTopChange?: (scrollTop: number) => void;
    queryKeyPrefix?: string;
    // row identity & selection
    getRowKey?: (row: T, index: number) => RowKey;
    selectedRowKeys?: RowKey[];
    onSelectedRowKeysChange?: (keys: RowKey[], selectedRows?: T[]) => void;
    onToggleRow?: (args: ToggleRowArgs<T>) => void;
    onToggleSelectAll?: (args: ToggleSelectAllArgs) => void;
    // controlled/persistable grid layout state
    columnVisibility?: VisibilityState;
    onColumnVisibilityChange?: OnChangeFn<VisibilityState>;
    columnOrder?: ColumnOrderState;
    onColumnOrderChange?: OnChangeFn<ColumnOrderState>;
    columnSizing?: ColumnSizingState;
    onColumnSizingChange?: OnChangeFn<ColumnSizingState>;
    columnPinning?: ColumnPinningState;
    onColumnPinningChange?: OnChangeFn<ColumnPinningState>;
    // server-side sort & filters
    sortExpr?: SortExpr[];
    onSortExprChange?: (expr: SortExpr[]) => void;
    filters?: FiltersMap;
    onFiltersChange?: (filters: FiltersMap) => void;
    // cells
    onHyperlinkClick?: (args: HyperlinkClickArgs<T>) => void;
    onCellHover?: (args: ShowPopupArgs<T>) => void;
    cellRenderers?: Record<string, CellRenderer<T>>;
    defaultCellRenderer?: CellRenderer<T>;
    enablePagination?: boolean;
    enableInfiniteScroll?: boolean;
    refreshToken?: number | string;
    // set page index external
    onPageChangeExternal?: (setPageIndex: (page: number) => void) => void;
    allRecordAtOnce?: boolean;
    // row context menu
    rowContextMenuItems?: RowContextMenuItem<T>[];
    getRowContextMenuItems?: GetRowContextMenuItems<T>;
    onRowContextAction?: (args: RowContextActionArgs<T>) => void;
    /** Raised when a data row is double-clicked. Business navigation stays in the consuming app. */
    onRowDoubleClick?: (args: RowDoubleClickArgs<T>) => void;
    // column context menu (NEW)
    /** Build extra menu items for a header right-click */
    getColumnContextMenuItems?: (columnId: string, schema: any | undefined) => RowContextMenuItem<any>[];
    // editing / reload
    editMode?: EditMode;
    modificationMode?: ModificationMode;
    onEditRow?: (args: {
        row: T;
        rowIndex: number;
        key: RowKey;
    }) => void;
    onReload?: () => void;
    // header behaviour (NEW)
    /** Sticky header row */
    sticky?: boolean;
    /** Enable sort on header click */
    enableSorting?: boolean;
    /** Enable filter UI (icons + popup + filter row) */
    enableFiltering?: boolean;
    /** Show the inline filter row under headers */
    showFilterRow?: boolean;
    striped?: boolean;
}

/** Gc-prefixed alias for the complete Bs row-key domain (string | number). */
export type BsRowKey = RowKey;
