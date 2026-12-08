// BsGridCommon.tsx
import React from "react";
import type {
    ColumnDef, ColumnOrderState, ColumnPinningPosition, ColumnPinningState,
    ColumnSizingState, OnChangeFn, RowSelectionState, Table, VisibilityState,
} from "@tanstack/react-table";
import { BsColumnDef, CellRenderer, DataSource,
    EditMode, FiltersMap, GetRowContextMenuItems,
    HyperlinkClickArgs, ModificationMode, RowContextActionArgs, RowDoubleClickArgs,
    RowContextMenuItem, RowKey, SortExpr, ToggleRowArgs,
    ToggleSelectAllArgs, } from "./types";
import { createRowSelectionHandler, createSelectAllHandler, } from "./BsGridHandlers";
import { IndeterminateCheckbox } from "./BsGridSelectionControls";
/**
 * Base props that are common between BsPagedDataGrid and BsInfiniteDataGrid.
 * Each grid extends this with its own paging / infinite-scroll specific props.
 */
export interface ShowPopupArgs<T = any> {
    event: React.MouseEvent<HTMLDivElement>;
    row: T;
    rowIndex: number;
    columnKey: string;
    columnDef?: BsColumnDef<T>;
    value: any;
    anchorEl: HTMLElement;
}
export interface BsTanDataGridBaseProps<T> {
    // core
    columns: BsColumnDef<T>[];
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
export function isBsGridInteractiveTarget(target: EventTarget | null): boolean {
    return target instanceof Element && !!target.closest("a,button,input,select,textarea,label,[role='button']");
}

/** Lightweight ERP keyboard navigation shared by all grid engines. */
export function handleBsGridRowKeyDown(
    event: React.KeyboardEvent<HTMLTableRowElement>,
    onActivate?: () => void,
) {
    if (event.key === "Enter") {
        event.preventDefault();
        onActivate?.();
        return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const body = event.currentTarget.parentElement;
    if (!body) return;
    const rows = Array.from(body.querySelectorAll<HTMLTableRowElement>("tr[data-bs-grid-row]"));
    const index = rows.indexOf(event.currentTarget);
    const target = event.key === "ArrowDown" ? rows[index + 1] : rows[index - 1];
    target?.focus();
}

export type SelectionScope = "page" | "all";
export interface SelectionColumnOptions<T> {
    scope: SelectionScope; // "page" grid vs "all" rows (infinite grid)
    getRowKey?: (row: T, index: number) => RowKey;
    onToggleRow?: (args: ToggleRowArgs<T>) => void;
    onToggleSelectAll?: (args: ToggleSelectAllArgs) => void;
}
/**
 * Factory for the checkbox selection column so we don't duplicate it
 * between paged & infinite grids.
 */
export function createSelectionColumn<T>(opts: SelectionColumnOptions<T>): ColumnDef<T, any> {
    const { scope, getRowKey, onToggleRow, onToggleSelectAll } = opts;
    const selectAllScope = scope === "page" ? "page" : "all";
    return {
        id: "__select__",
        size: 40,
        minSize: 40,
        maxSize: 40,
        enableResizing: false,
        header: ({ table }) => (<div style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                backgroundColor: "var(--u-surface, #fff)"
            }}>
        <IndeterminateCheckbox checked={scope === "page"
                ? table.getIsAllPageRowsSelected()
                : table.getIsAllRowsSelected()} indeterminate={scope === "page"
                ? table.getIsSomePageRowsSelected()
                : table.getIsSomeRowsSelected()}
                    onChange={createSelectAllHandler(table,
                    onToggleSelectAll, selectAllScope)}
                    />
      </div>),
        cell: ({ row }) => (<div style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                backgroundColor: "inherit"
            }}>
        <IndeterminateCheckbox checked={row.getIsSelected()}
            disabled={!row.getCanSelect()} indeterminate={
            row.getIsSomeSelected()} onChange={
            createRowSelectionHandler(row, getRowKey,
            onToggleRow)}/>
      </div>)
    };
}
/* keep your existing BsTanDataGridBaseProps, createSelectionColumn etc. */
/**
 * Small controlled/uncontrolled state bridge used by all grid engines.
 * BsPageGrid uses the controlled side to persist layout preferences, while
 * direct BsTanDataGrid consumers can continue using the internal defaults.
 */
export function useBsControllableState<TState>(
    externalValue: TState | undefined,
    createInitial: () => TState,
    onChange?: OnChangeFn<TState>,
): [TState, OnChangeFn<TState>] {
    const [internalValue, setInternalValue] = React.useState<TState>(createInitial);
    React.useEffect(() => {
        if (externalValue !== undefined) setInternalValue(externalValue);
    }, [externalValue]);
    const handleChange = React.useCallback<OnChangeFn<TState>>((updater) => {
        setInternalValue((previous) => {
            const next = typeof updater === "function"
                ? (updater as (old: TState) => TState)(previous)
                : updater;
            onChange?.(next);
            return next;
        });
    }, [onChange]);
    return [externalValue !== undefined ? externalValue : internalValue, handleChange];
}

export interface UseBsGridSelectionBaseArgs<T> {
    /** Ref to the BsStack table instance */
    tableRef: React.RefObject<Table<T> | null>;
    getRowKey?: (row: T, index: number) => RowKey;
    selectedRowKeys?: RowKey[];
    onSelectedRowKeysChange?: (keys: RowKey[], selectedRows?: T[]) => void;
    /**
     * Changes whenever the currently rendered/loaded row identities change.
     * This is important for server-side paging: page 3 and page 4 can both have
     * the same row count, but different row ids. Selection must resync when the
     * row ids change, not only when selectedRowKeys changes.
     */
    rowDataSignature?: string;
    rowSelection: RowSelectionState;
    setRowSelection: React.Dispatch<React.SetStateAction<RowSelectionState>>;
}
export interface UseBsGridSelectionBaseResult<T> {
    /** Plug into react-table's onRowSelectionChange */
    handleRowSelectionChange: OnChangeFn<RowSelectionState>;
    /** Helper: tell if a given row is selected (used by context-menu) */
    isRowSelected: (row: T, rowIndex: number, key: RowKey) => boolean;
}
function shallowEqualRowSelection(a: RowSelectionState, b: RowSelectionState) {
    const ak = Object.keys(a);
    const bk = Object.keys(b);
    if (ak.length !== bk.length)
        return false;
    for (const k of ak) {
        if (!!a[k] !== !!b[k])
            return false;
    }
    return true;
}
/**
 * Build a stable signature for the currently rendered/loaded rows.
 *
 * Do not use only row count for selection sync. In paged grids, page 3 and
 * page 4 often both have 20 rows, but they represent different records.
 */
export function buildRowDataSignature<T>(rows: T[] | null | undefined,
    getRowKey?: (row: T, index: number) => RowKey): string {
    if (!Array.isArray(rows) || rows.length === 0)
        return "";
    return rows
        .map((row, index) => {
        const key = getRowKey ? getRowKey(row, index) : index;
        return String(key);
    })
        .join("|");
}
export function useBsGridSelectionBase<T>(args: UseBsGridSelectionBaseArgs<T>): UseBsGridSelectionBaseResult<T> {
    const { tableRef, getRowKey, selectedRowKeys,
        onSelectedRowKeysChange, rowDataSignature,
        rowSelection, setRowSelection, } = args;
    // 🔹 Sync external selectedRowKeys -> internal rowSelection
    React.useEffect(() => {
        if (selectedRowKeys == null) {
            if (Object.keys(rowSelection).length > 0) {
                setRowSelection({});
            }
            return;
        }
        const table = tableRef.current;
        if (!table)
            return;
        const selectedKeySet = new Set(selectedRowKeys.map((key) => String(key)));
        const next: RowSelectionState = {};
        table.getRowModel().rows.forEach((row) => {
            const idx = row.index;
            const key = getRowKey ? getRowKey(row.original as T, idx) : idx;
            if (selectedKeySet.has(String(key))) {
                next[row.id] = true;
            }
        });
        if (shallowEqualRowSelection(rowSelection, next))
            return;
        setRowSelection(next);
    }, [
        selectedRowKeys,
        getRowKey,
        tableRef,
        setRowSelection,
        rowSelection,
        rowDataSignature
    ]);
    // 🔹 Map rowSelection -> selectedRowKeys (for parent)
    const handleRowSelectionChange: OnChangeFn<RowSelectionState> = React.useCallback((updater) => {
        setRowSelection((old) => {
            const next = typeof updater === "function" ? updater(old) : updater;
            const table = tableRef.current;
            if (table && onSelectedRowKeysChange) {
                const selectedRows = table
                    .getRowModel()
                    .rows.filter((row) => next[row.id]);
                const selectedOriginalRows = selectedRows.map((row) => row.original as T);
                const keys = selectedRows.map((row) => {
                    const originalIndex = row.index;
                    const originalRow = row.original as T;
                    return getRowKey
                        ? getRowKey(originalRow, originalIndex)
                        : originalIndex;
                });
                // Pass selected row objects along with keys.
                // This is required for infinite grids where the list page cache can
                // point to the latest fetched page, while the selected row object is
                // still available inside the grid's loaded row model.
                onSelectedRowKeysChange(keys, selectedOriginalRows);
            }
            return next;
        });
    }, [
        tableRef, getRowKey, onSelectedRowKeysChange, setRowSelection
    ]);
    const isRowSelected = React.useCallback((row: T, rowIndex: number, _key: RowKey) => {
        const rowId = String(getRowKey ? getRowKey(row, rowIndex) : rowIndex);
        return !!rowSelection[rowId];
    }, [
        rowSelection, getRowKey
    ]);
    return {
        handleRowSelectionChange, isRowSelected
    };
}
/**
 * Compute the pinned-left column ids given a target columnId.
 * - columnId === null => clear pinned data columns (keep selection if requested)
 */
export function buildPinnedLeftForColumn<T>(table: Table<T>,
    columnId: string | null, rowSelectionPin: ColumnPinningPosition | false): string[] {
    // start with just the data columns (no selection col)
    const leafColumns = table
        .getAllLeafColumns()
        .filter((col) => col.id !== "__select__");
    if (!columnId) {
        // clear data pinning; keep selection pinned if requested
        return rowSelectionPin === "left" ? [
            "__select__"
        ] : [];
    }
    const idx = leafColumns.findIndex((c) => c.id === columnId);
    const count = idx >= 0 ? idx + 1 : leafColumns.length;
    const toPinLeft = leafColumns.slice(0, count).map((c) => c.id);
    return [
        ...(rowSelectionPin === "left" ? [
            "__select__"
        ] : []), ...toPinLeft
    ];
}
export const BS_FILLER_COLUMN_ID = "__filler__";
export function createFillerColumn<T>(): ColumnDef<T, any> {
    return {
        id: BS_FILLER_COLUMN_ID,
        header: "",
        cell: () => null,
        enableSorting: false,
        enableColumnFilter: false,
        enableResizing: false,
        size: 1,
        minSize: 1,
        meta: {
            isFiller: true
        }
    };
}
export function isFillerColumnId(id: string) {
    return id === BS_FILLER_COLUMN_ID;
}
