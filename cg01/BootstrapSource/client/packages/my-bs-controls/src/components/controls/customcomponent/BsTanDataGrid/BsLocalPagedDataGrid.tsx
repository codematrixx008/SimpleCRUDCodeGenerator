// BsLocalPagedDataGrid.tsx
import React, { useEffect } from "react";
import { ColumnDef, ColumnOrderState, ColumnPinningState, ColumnSizingState, VisibilityState, getCoreRowModel,
    getSortedRowModel, getFilteredRowModel, getPaginationRowModel,
    PaginationState, Row, RowSelectionState, Table,
    useReactTable, } from "@tanstack/react-table";
import { BsColumnDef, RowKey } from "./types";
import { BsTanDataGridBaseProps, useBsGridSelectionBase,
    buildRowDataSignature, createSelectionColumn, handleBsGridRowKeyDown, isBsGridInteractiveTarget,
    buildPinnedLeftForColumn, useBsControllableState, createFillerColumn, isFillerColumnId, } from "./BsGridCommon";
import { getCommonPinningStyles } from "./BsGridPinningUtils";
import { BsPagedPager } from "./BsPagedDataGridPager";
import { GridCellInner } from "./GridCell";
import { RowContextMenu } from "./RowContextMenu";
import { buildColumnDefsFromColumns } from "./schemaMapping";
import { useBsRemoteState } from "./useBsGridRemoteState";
import { useRowContextMenu } from "./useRowContextMenu";
// BsLocalPagedDataGrid.tsx
import { bsFilter } from "./TanGridFilterFns"; // 👈 add this
import { BsDataTableHeader } from "./BsGridTableHeader";
import { useBsFormatValue } from "../../shared/useBsFormatValue";
import "./BsLocalPagedDataGrid.css";
import { consoleWarn } from "../../../../utils/console";
// export interface BsLocalPagedDataGridProps<T>
//   extends Omit<BsTanDataGridBaseProps<T>, "dataSource"> {
//   /** Full in-memory dataset to page/filter/sort locally */
//   data: T[];
// }
export interface BsLocalPagedDataGridProps<T> extends Omit<BsTanDataGridBaseProps<T>, "dataSource"> {
    data: T[];
    disableHeaderContextMenu?: boolean;
}
/**
 * Local paged grid:
 * - Takes in-memory `data` instead of `dataSource`
 * - Sorting/filtering/paging are handled on the client via TanStack Table
 * - Still uses the same header, selection, context menu, pager, etc.
 */
export function BsLocalPagedDataGrid<T>(props: BsLocalPagedDataGridProps<T>) {
    const {
        data,
        columns,
        fillAvailableWidth = true,
        useFillerColumn = true,
        pageIndex: pageIndexProp,
        pageSize: pageSizeProp,
        height = 600,
        rowSelectionPin = "left",
        getRowKey,
        selectedRowKeys,
        onSelectedRowKeysChange,
        onToggleRow,
        onToggleSelectAll,
        columnVisibility: controlledColumnVisibility, onColumnVisibilityChange,
        columnOrder: controlledColumnOrder, onColumnOrderChange,
        columnSizing: controlledColumnSizing, onColumnSizingChange,
        columnPinning: controlledColumnPinning, onColumnPinningChange,
        sortExpr,
        onSortExprChange,
        filters,
        onFiltersChange,
        onHyperlinkClick,
        cellRenderers,
        defaultCellRenderer,
        onRowContextAction,
        onRowDoubleClick,
        rowContextMenuItems,
        getRowContextMenuItems,
        editMode = "none",
        modificationMode: _modificationMode = "refetch",
        onEditRow,
        onReload: _onReload, // not used internally here, but kept for API symmetry
        // header flags
        sticky,
        enableSorting,
        enableFiltering,
        showFilterRow,
        // column menu extender
        getColumnContextMenuItems,
        allRecordAtOnce = false,
        onPageChangeExternal,
        striped = true,
    } = props;
    const effectivePageSize = pageSizeProp ?? 20;
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: pageIndexProp ?? 0,
        pageSize: effectivePageSize
    });
    const tableRef = React.useRef<Table<T> | null>(null);
    const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
    const pendingScrollRestorationRef = React.useRef<number | null>(props.scrollTop ?? null);
    const { formatConfig } = useBsFormatValue();
    const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
    // inline editing state (if editMode === "inline")
    const [_editingRowKey, setEditingRowKey] = React.useState<RowKey | null>(null);
    const [_editDraft, setEditDraft] = React.useState<Partial<T> | null>(null);
    const isMountingRef = React.useRef(true);
    React.useEffect(() => {
        isMountingRef.current = false;
    }, []);
    const getRowId = React.useCallback((row: T, index: number) => {
        const key = getRowKey ? getRowKey(row, index) : index;
        return String(key);
    }, [
        getRowKey
    ]);
    const totalCount = data.length;
    const selectedCount = Object.keys(rowSelection).length;
    // Reuse the same remote-state hook just for mapping sortExpr/filters <-> TanStack state.
    // We simply DO NOT use buildLoadOptions here; all sorting/filtering is local.
    const { sorting, columnFilters, handleSortingChange, handleColumnFiltersChange, } = useBsRemoteState({
        sortExpr,
        onSortExprChange,
        filters,
        onFiltersChange
    });
    const rowDataSignature = React.useMemo(() => buildRowDataSignature(data, getRowKey), [
        data, getRowKey
    ]);
    // shared selection hook
    const { handleRowSelectionChange, isRowSelected } = useBsGridSelectionBase<T>({
        tableRef,
        getRowKey,
        selectedRowKeys,
        onSelectedRowKeysChange,
        rowDataSignature,
        rowSelection,
        setRowSelection
    });
    const defaultPinning = React.useCallback<() => ColumnPinningState>(() => ({
        left: [
            ...(rowSelectionPin === "left" ? ["__select__"] : []),
            ...columns.filter((c) => c.pin === "left").map((c) => c.key),
        ],
        right: [
            ...(rowSelectionPin === "right" ? ["__select__"] : []),
            ...columns.filter((c) => c.pin === "right").map((c) => c.key),
        ],
    }), [columns, rowSelectionPin]);
    const [columnPinning, setColumnPinning] = useBsControllableState<ColumnPinningState>(
        controlledColumnPinning, defaultPinning, onColumnPinningChange,
    );
    const [columnVisibility, setColumnVisibility] = useBsControllableState<VisibilityState>(
        controlledColumnVisibility, () => ({}), onColumnVisibilityChange,
    );
    const [columnOrder, setColumnOrder] = useBsControllableState<ColumnOrderState>(
        controlledColumnOrder, () => [], onColumnOrderChange,
    );
    const [columnSizing, setColumnSizing] = useBsControllableState<ColumnSizingState>(
        controlledColumnSizing, () => ({}), onColumnSizingChange,
    );
    // Keep local-grid rendering consistent with paged/infinite grids:
    // hidden schema columns must not participate in the TanStack column model.
    // Otherwise the header skips them while body cells still render, shifting
    // every visible value one column to the right.
    const visibleColumns = React.useMemo(() => columns.filter((c: any) => c?.IsHidden !== true && c?.isHidden !== true), [
        columns
    ]);
    const baseColumns = React.useMemo<ColumnDef<T, any>[]>(
        () => buildColumnDefsFromColumns<T>(visibleColumns, formatConfig),
        [visibleColumns, formatConfig]
    );
    // Match the remote paged grid: keep schema widths intact and let one
    // presentation-only column consume the remaining viewport width.
    const fillerColumn = React.useMemo(() => createFillerColumn<T>(), []);
    const selectionColumn = React.useMemo<ColumnDef<T, any>>(() => createSelectionColumn<T>({
        scope: "page",
        getRowKey,
        onToggleRow,
        onToggleSelectAll
    }), [
        getRowKey, onToggleRow, onToggleSelectAll
    ]);
    const tanColumns = React.useMemo<ColumnDef<T, any>[]>(() => [
        selectionColumn, ...baseColumns, ...(useFillerColumn ? [fillerColumn] : [])
    ], [
        selectionColumn, baseColumns, useFillerColumn, fillerColumn
    ]);
    const tableColumnOrder = React.useMemo(() => {
        const schemaKeys = visibleColumns.map((column) => column.key);
        const ordered = columnOrder.length
            ? columnOrder.filter((key) => schemaKeys.includes(key))
            : schemaKeys;
        for (const key of schemaKeys) if (!ordered.includes(key)) ordered.push(key);
        return ["__select__", ...ordered, ...(useFillerColumn ? ["__filler__"] : [])];
    }, [columnOrder, visibleColumns, useFillerColumn]);
    const handleTableColumnOrderChange = React.useCallback((updater: any) => {
        const nextTableOrder = typeof updater === "function" ? updater(tableColumnOrder) : updater;
        setColumnOrder((nextTableOrder as string[]).filter((key) => key !== "__select__" && key !== "__filler__"));
    }, [setColumnOrder, tableColumnOrder]);
    const { pageIndex, pageSize } = pagination;
    React.useEffect(() => {
        if (pageIndexProp == null) return;
        setPagination((previous) => previous.pageIndex === pageIndexProp
            ? previous
            : { ...previous, pageIndex: pageIndexProp });
    }, [pageIndexProp]);
    React.useEffect(() => {
        if (pageSizeProp == null) return;
        setPagination((previous) => previous.pageSize === pageSizeProp
            ? previous
            : { ...previous, pageSize: pageSizeProp });
    }, [pageSizeProp]);
    React.useEffect(() => {
        props.onGridPaginationChange?.({ pageIndex, pageSize });
    }, [pageIndex, pageSize, props.onGridPaginationChange]);
    React.useLayoutEffect(() => {
        const container = scrollContainerRef.current;
        const pending = pendingScrollRestorationRef.current;
        if (!container || pending == null) return;
        container.scrollTop = pending;
        pendingScrollRestorationRef.current = null;
    }, [data, pageIndex, pageSize]);
    const handleScroll = React.useCallback((event: React.UIEvent<HTMLDivElement>) => {
        if (pendingScrollRestorationRef.current != null) return;
        props.onScrollTopChange?.(Math.max(0, Math.floor(event.currentTarget.scrollTop)));
    }, [props.onScrollTopChange]);
    // Clamp pageIndex if data length shrinks
    React.useEffect(() => {
        const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1;
        if (pageIndex > totalPages - 1) {
            setPagination((old) => ({
                ...old,
                pageIndex: Math.max(0, totalPages - 1)
            }));
        }
    }, [
        totalCount, pageIndex, pageSize
    ]);
    const table = useReactTable({
        data: data ?? [],
        columns: tanColumns,
        state: {
            sorting,
            columnFilters,
            pagination,
            rowSelection,
            columnPinning,
            columnVisibility,
            columnOrder: tableColumnOrder,
            columnSizing
        },
        getRowId,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: enableFiltering ? getFilteredRowModel() : undefined,
        getPaginationRowModel: getPaginationRowModel(),
        manualFiltering: false,
        manualSorting: false,
        manualPagination: false,
        enableRowSelection: true,
        enablePinning: true,
        enableColumnFilters: true,
        enableColumnResizing: true,
        columnResizeMode: "onChange",
        enableSorting,
        enableMultiSort: true,
        onSortingChange: enableSorting
            ? (updater) => {
                handleSortingChange(updater);
                setPagination((old) => ({
                    ...old, pageIndex: 0
                }));
            }
            : undefined,
        onColumnFiltersChange: enableFiltering
            ? (updater) => {
                handleColumnFiltersChange(updater);
                setPagination((old) => ({
                    ...old, pageIndex: 0
                }));
            }
            : undefined,
        onPaginationChange: setPagination,
        onRowSelectionChange: handleRowSelectionChange,
        onColumnPinningChange: setColumnPinning,
        onColumnVisibilityChange: setColumnVisibility,
        onColumnOrderChange: handleTableColumnOrderChange,
        onColumnSizingChange: setColumnSizing,
        debugTable: false,
        filterFns: {
            bsFilter
        }
    });
    // after table is created
    tableRef.current = table;
    const { rows } = table.getRowModel();
    const toggleRowFromContextMenu = React.useCallback((key: RowKey, shouldSelect: boolean) => {
        const id = String(key);
        // 1) Update selection via the shared hook
        handleRowSelectionChange((old) => {
            const next: RowSelectionState = {
                ...old
            };
            if (shouldSelect) {
                next[id] = true;
            }
            else {
                delete next[id];
            }
            return next;
        });
        // 2) Fire onToggleRow so caller gets the same signal as checkbox click
        if (onToggleRow && tableRef.current) {
            const model = tableRef.current.getRowModel();
            let foundRow: Row<T> | undefined;
            let rowIndex = -1;
            // Use getRowKey to match the key we got from the context menu
            for (let i = 0; i < model.rows.length; i++) {
                const r = model.rows[i] as Row<T>;
                const k = getRowKey
                    ? getRowKey(r.original as T, i)
                    : (r.index as RowKey);
                if (k === key) {
                    foundRow = r;
                    rowIndex = i;
                    break;
                }
            }
            if (foundRow) {
                onToggleRow({
                    // event is undefined for context menu → fine if optional
                    row: foundRow.original as T,
                    rowIndex,
                    key,
                    isSelected: shouldSelect
                });
            }
        }
    }, [
        handleRowSelectionChange, onToggleRow, getRowKey
    ]);
    const beginEditRow = React.useCallback((row: T, rowIndex: number) => {
        const key: RowKey = getRowKey ? getRowKey(row, rowIndex) : rowIndex;
        if (editMode === "inline") {
            setEditingRowKey(key);
            setEditDraft({
                ...(row as any)
            });
        }
        else if (editMode === "external" && onEditRow) {
            onEditRow({
                row, rowIndex, key
            });
        }
    }, [
        editMode, getRowKey, onEditRow
    ]);
    const { state: ctxState, handleRowContextMenu, handleItemClick, } = useRowContextMenu<T>({
        getRowKey,
        isRowSelected,
        getRowContextMenuItems,
        rowContextMenuItems,
        onRowContextAction,
        selectRow: (key) => toggleRowFromContextMenu(key, true),
        unselectRow: (key) => toggleRowFromContextMenu(key, false),
        beginEdit: beginEditRow,
        disableDefaultRowContextMenu: true, // ✅ THIS
        // For local grid, we don't mutate the data array here.
        // Caller can handle delete via onRowContextAction if needed.
        deleteRow: async (_row, _rowIndex, key) => {
            consoleWarn("[BsLocalPagedDataGrid] deleteRow not implemented for local data. Handle deletion in parent.",
                key);
        }
    });
    const handleFreezeToColumn = React.useCallback((columnId: string | null) => {
        setColumnPinning((prev) => ({
            ...prev,
            left: buildPinnedLeftForColumn(table, columnId, rowSelectionPin)
        }));
    }, [
        table, rowSelectionPin
    ]);
    useEffect(() => {
        onPageChangeExternal?.((page: number) => {
            const safePage = Math.max(0, page);
            setPagination((prev) => ({
                ...prev,
                pageIndex: safePage
            }));
        });
    }, [
        onPageChangeExternal, setPagination
    ]);
    return (<div className="app bs-local-paged-grid" style={{
        display: "flex",
        flexDirection: "column",
        height,
        minHeight: 0
    }}>
      {/* <div style={{ marginBottom: 8 }}>
          Showing {filteredCount.toLocaleString()} of{" "}
          {totalCount.toLocaleString()} rows
        </div> */}

      <div ref={scrollContainerRef} onScroll={handleScroll} className="bs-local-paged-grid-scroll" style={{
            overflow: "auto",
            position: "relative",
            flex: "1 1 0%",
            minHeight: 0,
            // border: "1px solid #ddd",
            borderRadius: 4
        }}>
        <table className="bs-local-paged-grid-table" style={{
            width: fillAvailableWidth ? "100%" : table.getTotalSize(),
            minWidth: table.getTotalSize(),
            tableLayout: "fixed"
        }}>
          <BsDataTableHeader table={table} sticky={
              sticky} enableSorting={enableSorting}
              enableFiltering={enableFiltering}
              showFilterRow={showFilterRow} onFreezeToColumn={
              handleFreezeToColumn} getColumnContextMenuItems={
              getColumnContextMenuItems} disableHeaderContextMenu={false}/>
          <tbody>
            {rows.map((row: Row<T>) => {
            const original = row.original as T;
            const idx = row.index;
            const key: RowKey = getRowKey ? getRowKey(original, idx) : idx;
            const isEven = idx % 2 === 0;
            const rowBgColor = row.getIsSelected()
                ? "color-mix(in srgb, var(--u-accent, #2f6f9f) 12%, var(--u-surface, #fff))"
                : striped
                    ? (isEven ? "var(--u-surface, #ffffff)" : "var(--u-surface-subtle, #f9f9f9)")
                    : "var(--u-surface, #ffffff)";
            return (<tr key={row.id} data-bs-grid-row tabIndex={0} className={
                row.getIsSelected() ? "selected-row" : undefined}
                onContextMenu={(e) => {
                    e.preventDefault();
                    handleRowContextMenu(e, original, idx, key);
                }} onDoubleClick={(event) => { if (!isBsGridInteractiveTarget(event.target)) onRowDoubleClick?.({ event, row: original, rowIndex: idx, key }); }}
                onKeyDown={(event) => handleBsGridRowKeyDown(event, () => beginEditRow(original, idx))} style={striped && !row.getIsSelected()
                    ? {
                        backgroundColor: isEven ? "var(--u-surface, #ffffff)" : "var(--u-surface-subtle, #f9f9f9)"
                    } : undefined}>
                  {row.getVisibleCells().map((cell) => {
                    const col = cell.column;
                    const isPinned = col.getIsPinned();
                    const pinStyles = getCommonPinningStyles(col);
                    // The filler is not a data field; unlike a schema column,
                    // it must be allowed to grow without a TanStack fixed width.
                    const cellStyle: React.CSSProperties = isFillerColumnId(col.id)
                        ? {
                            width: "auto",
                            minWidth: 0,
                            maxWidth: "none",
                            padding: 0,
                            borderBottom: "1px solid #e5e7eb"
                        }
                        : {
                            ...pinStyles,
                            ...(isPinned ? { backgroundColor: rowBgColor } : {})
                        };
                    const schemaFromMeta = (col.columnDef.meta as any)
                        ?.schema as BsColumnDef<T> | undefined;
                    return (<td key={cell.id} style={cellStyle}>
                        <GridCellInner cell={cell}
                            schema={schemaFromMeta}
                            onHyperlinkClick={
                            onHyperlinkClick} cellRenderers={
                            cellRenderers} defaultCellRenderer={
                            defaultCellRenderer}
                            />
                      </td>);
                })}
                </tr>);
        })}
          </tbody>
        </table>
      </div>

      <BsPagedPager table={table} totalCount={
          totalCount} selectedCount={selectedCount}
          allRecordAtOnce={allRecordAtOnce}/>

      {ctxState.visible && (<RowContextMenu<T> x={
          ctxState.x} y={ctxState.y} items={ctxState.items}
          onItemClick={handleItemClick}/>)}
    </div>);
}
