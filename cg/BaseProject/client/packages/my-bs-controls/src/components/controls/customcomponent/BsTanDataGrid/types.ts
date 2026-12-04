import type React from "react";
import { BsTanDataGridBaseProps } from "./BsGridCommon";
// External filters: map columnKey -> FilterEntry
export type FiltersMap = Record<string, FilterEntry | undefined>;
export type FilterEntry = {
    filterType?: string;
    condition?: string;
    value?: any;
};
export type BsTanDataGridMode = "paged" | "infinite";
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
// export interface BsTanDataGridBaseProps<T> {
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
}
export interface BsColumnDef<Row = any> extends SchemaColumnDef<Row> {
    /** Unique key used by BsStack / grid */
    key: string;
    /** Overrides ColumnHeader if provided */
    title?: string;
    /** Optional custom renderer */
    render?: (row: Row) => React.ReactNode;
}
export type Column<Row = any> = BsColumnDef<Row>;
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
    columnDef?: BsColumnDef<T>;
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
    columnDef: BsColumnDef<T> | undefined;
    value: any;
};
export type CellRenderContext<T> = {
    row: T;
    rowIndex: number;
    columnKey: string;
    columnDef: BsColumnDef<T>;
    value: any;
};
export type CellRenderer<T> = (ctx: CellRenderContext<T>) => React.ReactNode;
export interface BsTanDataGridProps<T> extends BsTanDataGridBaseProps<T> {
    /** Which engine to use */
    mode?: BsTanDataGridMode;
}
export type ExportPayload = DataSourceLoadOptions & {
    // moduleId: number | null;   // allows null
    exportType: "CSV" | "XLS";
    exportAll?: boolean;
    dateFrom?: string; // or Date; but string is safer for API
    dateTo?: string;
    selectedIds?: number[];
};
