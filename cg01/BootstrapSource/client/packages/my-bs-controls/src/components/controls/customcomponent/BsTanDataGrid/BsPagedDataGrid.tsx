// BsPagedDataGrid.tsx
import {
ColumnDef,ColumnOrderState,ColumnPinningState,ColumnSizingState,
getCoreRowModel,getFilteredRowModel,getPaginationRowModel,
getSortedRowModel,PaginationState,Row,RowSelectionState,
Table,useReactTable,
VisibilityState
} from "@tanstack/react-table";
import React from "react";
import { consoleLog } from "../../../../utils/console";
import { BsSpinner } from "../../basecontrol";
import { useBsFormatValue } from "../../shared/useBsFormatValue";
import {
BsTanDataGridBaseProps,
buildPinnedLeftForColumn,
buildRowDataSignature,
createFillerColumn,
createSelectionColumn,handleBsGridRowKeyDown,isBsGridInteractiveTarget,
isFillerColumnId,
useBsControllableState,
useBsGridSelectionBase
} from "./BsGridCommon";
import { getCommonPinningStyles } from "./BsGridPinningUtils";
import { BsDataTableHeader } from "./BsGridTableHeader";
import "./BsPagedDataGrid.css";
import { BsPagedPager } from "./BsPagedDataGridPager";
import { GridCellInner } from "./GridCell";
import { createLatestQueryLoader } from "./latestQueryLoader";
import { RowContextMenu } from "./RowContextMenu";
import { buildColumnDefsFromColumns } from "./schemaMapping";
import { BsColumnDef,DataSource,DataSourceResult,RowKey } from "./types";
import { useBsRemoteState } from "./useBsGridRemoteState";
import { useRowContextMenu } from "./useRowContextMenu";
export interface BsPagedDataGridProps<T> extends Omit<BsTanDataGridBaseProps<T>, "dataSource"> {
    dataSource: DataSource<T>;
    // ✅ ADD THESE
    pageIndex?: number;
    pageSize?: number;
    disableHeaderContextMenu?: boolean;
}
export function BsPagedDataGrid<T>(props: BsPagedDataGridProps<T>) {
    const { columns, dataSource, fillAvailableWidth = true,
        useFillerColumn = true, pageSize: pageSizeProp,
        height = 600, rowSelectionPin = "left",
        getRowKey, selectedRowKeys, onSelectedRowKeysChange,
        onToggleRow, onToggleSelectAll,
        columnVisibility: controlledColumnVisibility, onColumnVisibilityChange,
        columnOrder: controlledColumnOrder, onColumnOrderChange,
        columnSizing: controlledColumnSizing, onColumnSizingChange,
        columnPinning: controlledColumnPinning, onColumnPinningChange,
        sortExpr,
        onSortExprChange, filters, onFiltersChange,
        onHyperlinkClick, enablePagination = true,
        enableInfiniteScroll: _enableInfiniteScroll = false, refreshToken: externalRefreshToken,
        cellRenderers, defaultCellRenderer, onRowContextAction, onRowDoubleClick,
        rowContextMenuItems, getRowContextMenuItems,
        editMode = "none", modificationMode: _modificationMode = "refetch",
        onEditRow, onReload,
    // NEW header flags
    sticky, enableSorting, enableFiltering, showFilterRow,
    // NEW column menu extender
    getColumnContextMenuItems, striped = true, // Default to true
    // ...rest of your BsTanDataGridBaseProps stuff
     } = props;
    const effectivePageSize = pageSizeProp ?? 20;
    // ✅ Initialize pagination state from props (which includes restoredPageIndex)
    // This ensures correct initial state when switching tabs back
    const [pagination, setPagination] = React.useState<PaginationState>(() => {
        const initialPageIndex = props.pageIndex ?? 0;
        const initialPageSize = props.pageSize ?? effectivePageSize;
        consoleLog("[BsPagedDataGrid] Initializing pagination state", {
            propsPageIndex: props.pageIndex,
            initialPageIndex,
            initialPageSize
        });
        return {
            pageIndex: initialPageIndex,
            pageSize: initialPageSize
        };
    });
    const tableRef = React.useRef<Table<T> | null>(null);
    const { formatConfig } = useBsFormatValue();
    const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
    const [rowsData, setRowsData] = React.useState<T[]>([]);
    const [totalCount, setTotalCount] = React.useState(0);
    // Zero is the initial placeholder total, NOT proof that restored page 3 is invalid.
    const [loadedPagination, setLoadedPagination] = React.useState<PaginationState | null>(null);
    const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
    const pendingScrollRestorationRef = React.useRef<number | null>(props.scrollTop ?? null);
    const [isLoading, setIsLoading] = React.useState(false);
    const [_error, setError] = React.useState<string | null>(null);
    // internal reload token
    const [reloadToken, setReloadToken] = React.useState(0);
    // Keep only the most recent logical query: never cache across grid mounts
    // or distinct pagination/filter/sort/refresh states.
    const requestLoader = React.useMemo(() => createLatestQueryLoader<DataSourceResult<T>>(), []);
    const lastExternalRefreshToken = React.useRef(externalRefreshToken);
    //end
    React.useEffect(() => {
        if (externalRefreshToken === undefined)
            return;
        if (lastExternalRefreshToken.current === externalRefreshToken)
            return;
        lastExternalRefreshToken.current = externalRefreshToken;
        setReloadToken((v) => v + 1);
    }, [
        externalRefreshToken
    ]);
    // inline editing state (if editMode === "inline")
    const [_editingRowKey, setEditingRowKey] = React.useState<RowKey | null>(null);
    const [_editDraft, setEditDraft] = React.useState<Partial<T> | null>(null);
    const getRowId = React.useCallback((row: T, index: number) => {
        const key = getRowKey ? getRowKey(row, index) : index;
        return String(key);
    }, [
        getRowKey
    ]);
    const { sorting, columnFilters, handleSortingChange,
        handleColumnFiltersChange, buildLoadOptions,
        } = useBsRemoteState({
        sortExpr,
        onSortExprChange,
        filters,
        onFiltersChange
    });
    const rowDataSignature = React.useMemo(() => buildRowDataSignature(rowsData, getRowKey), [
        rowsData, getRowKey
    ]);
    // use shared selection hook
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
    // Filter out hidden columns so they don't render at all
    const visibleColumns = React.useMemo(() => columns.filter((c: any) => c?.IsHidden !== true && c?.isHidden !== true), [
        columns
    ]);
    const baseColumns = React.useMemo<ColumnDef<T,
        any>[]>(() => buildColumnDefsFromColumns<T>(visibleColumns,
        formatConfig), [
        visibleColumns, formatConfig
    ]);
    const fillerColumn = React.useMemo(() => createFillerColumn<T>(), []);
    const selectionColumn = React.useMemo<ColumnDef<T, any>>(() => createSelectionColumn<T>({
        scope: "page",
        getRowKey,
        onToggleRow,
        onToggleSelectAll
    }), [
        getRowKey, onToggleRow, onToggleSelectAll
    ]);
    const tanColumns = React.useMemo<ColumnDef<T, any>[]>(() => {
        const list = [
            selectionColumn, ...baseColumns
        ];
        if (useFillerColumn)
            list.push(fillerColumn);
        return list;
    }, [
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
        let cancelled = false;
        async function loadPage() {
            setIsLoading(true);
            setError(null);
            try {
                const skip = pageIndex * pageSize;
                const options = buildLoadOptions(skip, pageSize);
                const signature = JSON.stringify([reloadToken, options]);
                const result: DataSourceResult<T> = await requestLoader.load(
                    dataSource, signature, () => dataSource.load(options)
                );
                if (!cancelled) {
                    setRowsData(result.data);
                    setTotalCount(result.totalCount);
                    setLoadedPagination({ pageIndex, pageSize });
                }
            }
            catch (err: any) {
                if (!cancelled) {
                    setError(err?.message ?? "Failed to load data");
                }
            }
            finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        }
        loadPage();
        return () => {
            cancelled = true;
        };
    }, [
        pageIndex, pageSize, buildLoadOptions, dataSource, reloadToken, requestLoader
    ]);
    const totalPages = React.useMemo(() => (pageSize > 0 ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1), [
        totalCount, pageSize
    ]);
    React.useEffect(() => {
        // Clamp only after an API response for THIS page; never before the first
        // restore query, and never against the totalCount of a previous query.
        if (loadedPagination?.pageIndex === pageIndex &&
            loadedPagination?.pageSize === pageSize && pageIndex > totalPages - 1) {
            setPagination((old) => ({
                ...old,
                pageIndex: Math.max(0, totalPages - 1)
            }));
        }
    }, [
        totalPages, pageIndex, pageSize, loadedPagination
    ]);
    React.useEffect(() => {
        if (props.pageIndex == null)
            return;
        setPagination((prev) => {
            if (prev.pageIndex === props.pageIndex!)
                return prev;
            return {
                ...prev,
                pageIndex: props.pageIndex!
            };
        });
    }, [
        props.pageIndex
    ]);
    React.useEffect(() => {
        if (props.pageSize == null)
            return;
        setPagination((prev) => {
            if (prev.pageSize === props.pageSize!)
                return prev;
            return {
                ...prev,
                pageSize: props.pageSize!
            };
        });
    }, [
        props.pageSize
    ]);
    // Persist pager intent immediately, independent of the API request lifecycle.
    // Parent handlers are opt-in; legacy grids do not receive them.
    React.useEffect(() => {
        props.onGridPaginationChange?.({ pageIndex, pageSize });
    }, [pageIndex, pageSize, props.onGridPaginationChange]);
    // Apply scroll only AFTER the paged rows render. Empty loading placeholders
    // must not zero out the snapshot's scroll position.
    React.useLayoutEffect(() => {
        const container = scrollContainerRef.current;
        const pending = pendingScrollRestorationRef.current;
        if (!container || pending == null || loadedPagination?.pageIndex !== pageIndex ||
            loadedPagination?.pageSize !== pageSize || isLoading) return;
        container.scrollTop = pending;
        pendingScrollRestorationRef.current = null;
    }, [loadedPagination, pageIndex, pageSize, rowsData, isLoading]);
    const handleScroll = React.useCallback((event: React.UIEvent<HTMLDivElement>) => {
        if (pendingScrollRestorationRef.current != null) return;
        props.onScrollTopChange?.(Math.max(0, Math.floor(event.currentTarget.scrollTop)));
    }, [props.onScrollTopChange]);
    const table = useReactTable({
        data: rowsData,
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
        manualFiltering: true,
        manualSorting: true,
        manualPagination: true,
        enableRowSelection: true,
        enablePinning: true,
        enableColumnFilters: true,
        enableColumnResizing: true,
        columnResizeMode: "onChange",
        pageCount: totalPages,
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
        // onPaginationChange: (updater) => {
        //   // Mark that user is navigating to prevent sync effect from interfering
        //   isUserNavigatingRef.current = true;
        //   setPagination((prev) => {
        //     const next = typeof updater === "function" ? updater(prev) : updater;
        //     // ⛔ ignore internal reset on first mount
        //     if (
        //       props.pageIndex != null &&
        //       prev.pageIndex === props.pageIndex &&
        //       next.pageIndex === 0 &&
        //       props.pageIndex !== 0
        //     ) {
        //       isUserNavigatingRef.current = false; // Reset if we're ignoring
        //       return prev;
        //     }
        //     return next;
        //   });
        // },
        onRowSelectionChange: handleRowSelectionChange,
        onColumnPinningChange: setColumnPinning,
        onColumnVisibilityChange: setColumnVisibility,
        onColumnOrderChange: handleTableColumnOrderChange,
        onColumnSizingChange: setColumnSizing,
        debugTable: false
    });
    // ⚠️ after table is created
    tableRef.current = table;
    const { rows } = table.getRowModel();
    const reload = React.useCallback(() => {
        if (onReload) {
            onReload();
        }
        else {
            setReloadToken((t) => t + 1);
        }
    }, [
        onReload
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
        selectRow: (key) => {
            const id = String(key);
            setRowSelection((prev) => ({
                ...prev, [id]: true
            }));
        },
        unselectRow: (key) => {
            const id = String(key);
            setRowSelection((prev) => {
                const next = {
                    ...prev
                };
                delete next[id];
                return next;
            });
        },
        beginEdit: beginEditRow,
        deleteRow: async (_row, _rowIndex, key) => {
            if (!dataSource?.delete)
                return;
            await dataSource.delete(key);
            reload();
        }
    });
    const handleFreezeToColumn = React.useCallback((columnId: string | null) => {
        if (!Number.isFinite(columnId) || Number(columnId) <= 0) {
            setColumnPinning((prev) => ({
                ...prev,
                left: buildPinnedLeftForColumn(table, columnId, rowSelectionPin)
            }));
            return;
        }
        setColumnPinning((prev) => ({
            ...prev,
            left: buildPinnedLeftForColumn(table, columnId, rowSelectionPin)
        }));
    }, [
        table, rowSelectionPin
    ]);
    return (<div className="bs-paged-grid-root" style={{
            display: "flex",
            flexDirection: "column",
            height,
            minHeight: 0,
            borderRadius: 4
        }}>
      {/* No data overlay (only when not loading) */}
      {/* {!isLoading && rows.length === 0 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(255,255,255,0.6)",
              zIndex: 1,
              pointerEvents: "none",
            }}
          >
            No Data Available
          </div>
        )} */}

      <div ref={scrollContainerRef} onScroll={handleScroll}
        className="bs-paged-grid-scroll bs-paged-grid-container" style={{
            overflow: "auto",
            position: "relative",
            flex: "1 1 0%",
            minHeight: 0
        }}>
        <table style={{
            width: fillAvailableWidth ? "100%" : table.getTotalSize(),
            minWidth: table.getTotalSize(),
            tableLayout: "fixed"
        }}>
          {/* Always show header */}
          <BsDataTableHeader table={table} sticky={
              sticky ?? true} headerRowLayout="table" enableSorting={
              enableSorting} enableFiltering={
              enableFiltering} showFilterRow={
              showFilterRow} onFreezeToColumn={
              handleFreezeToColumn} getColumnContextMenuItems={
              getColumnContextMenuItems} disableHeaderContextMenu={false}/>

          {/* loading overlay */}
          {isLoading && rows.length === 0 && (<tbody>
              <tr>
                <td colSpan={table.getAllColumns().length}>
                  <div className="bs-paged-grid-loader">
                    <BsSpinner />
                  </div>
                </td>
              </tr>
            </tbody>)}
          {/*
        {!isLoading && rows.length === 0 && (
          <div className="bs-paged-grid-loader">
            <p>No Data Available</p>
          </div>
        )} */}

          {/* Render tbody ONLY when rows exist */}
          {rows.length > 0 && (<tbody>
              {rows.map((row: Row<T>) => {
                const original = row.original as T;
                const idx = row.index;
                const key: RowKey = getRowKey ? getRowKey(original, idx) : idx;
                const isEven = idx % 2 === 0;
                return (<tr key={row.id} data-bs-grid-row tabIndex={0} className={
                    row.getIsSelected() ? "selected-row" : undefined}
                    style={striped && !row.getIsSelected()
                        ? {
                            backgroundColor: isEven ? "var(--u-surface, #ffffff)" : "var(--u-surface-subtle, #f9f9f9)"
                        } : undefined} onContextMenu={(e) => {
                        e.preventDefault();
                        handleRowContextMenu(e, original, idx, key);
                    }} onDoubleClick={(event) => { if (!isBsGridInteractiveTarget(event.target)) onRowDoubleClick?.({ event, row: original, rowIndex: idx, key }); }}
                    onKeyDown={(event) => handleBsGridRowKeyDown(event, () => beginEditRow(original, idx))}>
                    {row.getVisibleCells().map((cell) => {
                        const col = cell.column;
                        const colId = col.id;
                        const isFiller = isFillerColumnId(colId);
                        const pinStyles = getCommonPinningStyles(col);
                        const isPinned = col.getIsPinned();
                        const meta = col.columnDef.meta as any;
                        const schemaFromMeta = meta?.schema as BsColumnDef<T> | undefined;
                        // Determine background color for pinned columns
                        const pinnedBgColor = row.getIsSelected()
                            ? "color-mix(in srgb, var(--u-accent, #2f6f9f) 12%, var(--u-surface, #fff))"
                            : striped
                                ? idx % 2 === 0
                                    ? "var(--u-surface, #ffffff)"
                                    : "var(--u-surface-subtle, #f9f9f9)"
                                : "var(--u-surface, #ffffff)";
                        const tdBaseStyle: React.CSSProperties = isFiller
                            ? {
                                width: "auto",
                                minWidth: 0,
                                maxWidth: "none",
                                padding: 0,
                                borderBottom: "1px solid #e5e7eb"
                            } : {
                            ...pinStyles,
                            borderBottom: "1px solid #e5e7eb",
                            padding: "2px",
                            // Add background color for pinned columns to prevent see-through
                            ...(isPinned && {
                                backgroundColor: pinnedBgColor
                            })
                        };
                        return (<td key={cell.id} style={tdBaseStyle} className="bs-paged-data-grid-td">
                          <GridCellInner cell={
                              cell} schema={schemaFromMeta}
                              onHyperlinkClick={
                              onHyperlinkClick}
                              cellRenderers={cellRenderers}
                              defaultCellRenderer={
                              defaultCellRenderer}
                              />
                        </td>);
                    })}
                  </tr>);
            })}
            </tbody>)}
        </table>
      </div>

      {enablePagination && (<div className="bs-paged-grid-footer" style={{
                flex: "0 0 auto",
                background: "var(--u-surface-subtle, #fafafa)"
            }}>
          <BsPagedPager table={table} totalCount={totalCount} selectedCount={Object.keys(rowSelection).length}/>
        </div>)}

      {ctxState.visible && (<RowContextMenu<T> x={
          ctxState.x} y={ctxState.y} items={ctxState.items}
          onItemClick={handleItemClick}/>)}
    </div>);
}
