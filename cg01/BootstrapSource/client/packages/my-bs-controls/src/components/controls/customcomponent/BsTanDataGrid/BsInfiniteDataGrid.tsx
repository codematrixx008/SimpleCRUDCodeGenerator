// BsInfiniteDataGrid.tsx
import React from "react";
import { ColumnDef, ColumnOrderState, ColumnPinningState, ColumnSizingState, VisibilityState, getCoreRowModel,
    getFilteredRowModel, getSortedRowModel, Row,
    RowSelectionState, Table, useReactTable, }
    from "@tanstack/react-table";
import { useInfiniteQuery, keepPreviousData, useQueryClient, } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { BsColumnDef, DataSource, DataSourceResult, RowKey, } from "./types";
import { BsTanDataGridBaseProps, useBsGridSelectionBase,
    buildRowDataSignature, createSelectionColumn, handleBsGridRowKeyDown, isBsGridInteractiveTarget,
    buildPinnedLeftForColumn, createFillerColumn,
    isFillerColumnId, useBsControllableState } from "./BsGridCommon";
import { getCommonPinningStyles } from "./BsGridPinningUtils";
import { BsInfinitePager } from "./BsInfiniteDataGridPager";
import { GridCellInner } from "./GridCell";
import { RowContextMenu } from "./RowContextMenu";
import { buildColumnDefsFromColumns } from "./schemaMapping";
import { useBsRemoteState } from "./useBsGridRemoteState";
import { useRowContextMenu } from "./useRowContextMenu";
import { BsDataTableHeader } from "./BsGridTableHeader";
import "./BsInfiniteDataGrid.css";
import { useBsFormatValue } from "../../shared/useBsFormatValue";
const DEFAULT_FETCH_SIZE = 50;
export interface BsInfiniteDataGridProps<T> extends Omit<BsTanDataGridBaseProps<T>, "dataSource"> {
    dataSource: DataSource<T>;
}
export function BsInfiniteDataGrid<T>(props: BsInfiniteDataGridProps<T>) {
    const { columns, dataSource, fillAvailableWidth = true,
        useFillerColumn = true, pageSize: pageSizeProp,
        height, queryKeyPrefix = "tan-data-grid",
        rowSelectionPin = "left", getRowKey, selectedRowKeys,
        onSelectedRowKeysChange, onToggleRow, onToggleSelectAll,
        columnVisibility: controlledColumnVisibility, onColumnVisibilityChange,
        columnOrder: controlledColumnOrder, onColumnOrderChange,
        columnSizing: controlledColumnSizing, onColumnSizingChange,
        columnPinning: controlledColumnPinning, onColumnPinningChange,
        sortExpr, onSortExprChange, filters, onFiltersChange,
        onHyperlinkClick, enablePagination = true,
        refreshToken: externalRefreshToken, cellRenderers,
        defaultCellRenderer, onRowContextAction, onRowDoubleClick,
        rowContextMenuItems, getRowContextMenuItems,
        editMode = "none", modificationMode = "refetch",
        onEditRow, onReload,
    // NEW header flags
    sticky, enableSorting, enableFiltering, showFilterRow,
    // NEW column menu extender
    getColumnContextMenuItems,
    // ...rest of your BsTanDataGridBaseProps stuff
     } = props;
    const pageSize = pageSizeProp ?? DEFAULT_FETCH_SIZE;
    const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
    const tableContainerRef = React.useRef<HTMLDivElement | null>(null);
    const tableRef = React.useRef<Table<T> | null>(null);
    const pendingScrollRestorationRef = React.useRef<number | null>(props.scrollTop ?? null);
    const { formatConfig } = useBsFormatValue();
    const queryClient = useQueryClient();
    const [reloadToken, setReloadToken] = React.useState(0);
    const lastExternalRefreshToken = React.useRef(externalRefreshToken);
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
    const { sorting, columnFilters, handleSortingChange,
        handleColumnFiltersChange, buildLoadOptions,
        } = useBsRemoteState({
        sortExpr,
        onSortExprChange,
        filters,
        onFiltersChange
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
    const [_pinIndexInput, _setPinIndexInput] = React.useState<string>("");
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
        scope: "all",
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
    const queryKey = [
        queryKeyPrefix,
        reloadToken,
        {
            sorting,
            columnFilters,
            pageSize
        }
    ];
    const { data, fetchNextPage, isFetching, isLoading, refetch, } = useInfiniteQuery<DataSourceResult<T>>({
        queryKey,
        queryFn: async ({ pageParam = 0 }) => {
            const pageIndex = pageParam as number;
            const skip = pageIndex * pageSize;
            const options = buildLoadOptions(skip, pageSize);
            const result = await dataSource.load(options);
            return result;
        },
        initialPageParam: 0,
        getNextPageParam: (_last, all) => all.length,
        refetchOnWindowFocus: false,
        placeholderData: keepPreviousData
    });
    const flatData = React.useMemo(() => data?.pages?.flatMap((p) => p.data) ?? [], [
        data
    ]);
    const totalDBRowCount = data?.pages?.[0]?.totalCount ?? 0;
    const totalFetched = flatData.length;
    const rowDataSignature = React.useMemo(() => buildRowDataSignature(flatData, getRowKey), [
        flatData, getRowKey
    ]);
    const { handleRowSelectionChange, isRowSelected } = useBsGridSelectionBase<T>({
        tableRef,
        getRowKey,
        selectedRowKeys,
        onSelectedRowKeysChange,
        rowDataSignature,
        rowSelection,
        setRowSelection
    });
    const fetchMoreOnBottomReached = React.useCallback((containerRefElement?: HTMLDivElement | null) => {
        if (!containerRefElement)
            return;
        const { scrollHeight, scrollTop, clientHeight } = containerRefElement;
        if (scrollHeight - scrollTop - clientHeight < 500 &&
            !isFetching &&
            totalFetched < totalDBRowCount) {
            fetchNextPage();
        }
    }, [
        fetchNextPage, isFetching, totalFetched, totalDBRowCount
    ]);
    React.useEffect(() => {
        fetchMoreOnBottomReached(tableContainerRef.current);
    }, [
        fetchMoreOnBottomReached
    ]);
    React.useLayoutEffect(() => {
        const container = tableContainerRef.current;
        const pending = pendingScrollRestorationRef.current;
        if (!container || pending == null || isLoading) return;
        container.scrollTop = pending;
        pendingScrollRestorationRef.current = null;
    }, [isLoading, flatData.length]);
    const handleScroll = React.useCallback((event: React.UIEvent<HTMLDivElement>) => {
        fetchMoreOnBottomReached(event.currentTarget);
        if (pendingScrollRestorationRef.current == null) {
            props.onScrollTopChange?.(Math.max(0, Math.floor(event.currentTarget.scrollTop)));
        }
    }, [fetchMoreOnBottomReached, props.onScrollTopChange]);
    const table = useReactTable({
        data: flatData,
        columns: tanColumns,
        state: {
            sorting,
            columnFilters,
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
        manualFiltering: true,
        manualSorting: true,
        manualPagination: true,
        enableRowSelection: true,
        enablePinning: true,
        enableColumnFilters: true,
        enableColumnResizing: true,
        columnResizeMode: "onChange",
        enableSorting,
        enableMultiSort: true,
        onSortingChange: enableSorting ? handleSortingChange : undefined,
        onColumnFiltersChange: enableFiltering ? handleColumnFiltersChange : undefined,
        onRowSelectionChange: handleRowSelectionChange,
        onColumnPinningChange: setColumnPinning,
        onColumnVisibilityChange: setColumnVisibility,
        onColumnOrderChange: handleTableColumnOrderChange,
        onColumnSizingChange: setColumnSizing,
        debugTable: false
    });
    const rowVirtualizer = useVirtualizer({
        count: table.getRowModel().rows.length,
        estimateSize: () => 33,
        getScrollElement: () => tableContainerRef.current,
        measureElement: typeof window !== "undefined" &&
            navigator.userAgent.indexOf("Firefox") === -1
            ? (element) => element?.getBoundingClientRect().height
            : undefined,
        overscan: 5
    });
    // ⚠️ after table is created
    tableRef.current = table;
    const { rows } = table.getRowModel();
    React.useEffect(() => {
        if (table.getRowModel().rows.length) {
            rowVirtualizer.scrollToIndex(0);
        }
    }, [
        sorting, columnFilters, table, rowVirtualizer
    ]);
    const reload = React.useCallback(() => {
        if (onReload) {
            onReload();
        }
        else {
            refetch();
        }
    }, [
        onReload, refetch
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
    function removeRowFromInfiniteCache(key: RowKey, getRowKey?: (row: T, index: number) => RowKey) {
        queryClient.setQueryData(queryKey, (oldData: any) => {
            if (!oldData)
                return oldData;
            const newPages = oldData.pages.map((page: any, pageIndex: number) => {
                const newData = page.data.filter((row: T, rowIndex: number) => {
                    const k = getRowKey
                        ? getRowKey(row, rowIndex + pageIndex * pageSize)
                        : rowIndex + pageIndex * pageSize;
                    return String(k) !== String(key);
                });
                return {
                    ...page,
                    data: newData,
                    meta: {
                        ...page.meta,
                        totalRowCount: Math.max(0, (page.meta?.totalRowCount ?? newData.length) - 1)
                    }
                };
            });
            return {
                ...oldData, pages: newPages
            };
        });
    }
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
            if (modificationMode === "local") {
                removeRowFromInfiniteCache(key, getRowKey);
            }
            else {
                reload();
            }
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
    if (isLoading) {
        return <div>Loading...</div>;
    }
    //  interpret height prop; default to "100%"
    const containerHeight = typeof height === "number"
        ? `${height}px`
        : height ?? "100%";
    return (<div className="bs-infinite-grid-root" style={{
            display: "flex",
            flexDirection: "column",
            height: "100%",
            minHeight: 0
        }}>
      <div className="bs-infinite-grid-container " onScroll={handleScroll}
          ref={tableContainerRef} style={{
            overflow: "auto",
            position: "relative",
            height: containerHeight, // 100% or px, based on prop
            flex: 1,
            minHeight: 0,
            border: "1px solid #ddd",
            borderRadius: 4
        }}>
        <table style={{
            display: "grid",
            width: fillAvailableWidth ? "100%" : table.getTotalSize(),
            minWidth: table.getTotalSize(),
            tableLayout: "fixed"
        }}>
          <BsDataTableHeader table={table} sticky={
              sticky ?? true} headerRowLayout="flex" enableSorting={
              enableSorting} enableFiltering={
              enableFiltering} showFilterRow={
              showFilterRow} onFreezeToColumn={
              handleFreezeToColumn} getColumnContextMenuItems={
              getColumnContextMenuItems}/>

          <tbody style={{
            display: "grid",
            height: `${rowVirtualizer.getTotalSize()}px`,
            position: "relative"
        }}>
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const row = rows[virtualRow.index] as Row<T>;
            const original = row.original as T;
            const idx = row.index;
            const key: RowKey = getRowKey ? getRowKey(original, idx) : idx;
            const isEven = idx % 2 === 0;
            const rowBgColor = row.getIsSelected()
                ? "color-mix(in srgb, var(--u-accent, #2f6f9f) 12%, var(--u-surface, #fff))"
                : (isEven ? "var(--u-surface, #ffffff)" : "var(--u-surface-subtle, #f9f9f9)");
            return (<tr data-index={virtualRow.index} data-bs-grid-row tabIndex={0}
                ref={(node) => rowVirtualizer.measureElement(node)}
                key={row.id} className={row.getIsSelected() ? "selected-row" : undefined} style={{
                    display: "flex",
                    position: "absolute",
                    transform: `translateY(${virtualRow.start}px)`,
                    width: "100%",
                    backgroundColor: rowBgColor
                }} onContextMenu={(e) => {
                    e.preventDefault();
                    handleRowContextMenu(e, original, idx, key);
                }} onDoubleClick={(event) => { if (!isBsGridInteractiveTarget(event.target)) onRowDoubleClick?.({ event, row: original, rowIndex: idx, key }); }}
                onKeyDown={(event) => handleBsGridRowKeyDown(event, () => beginEditRow(original, idx))}>
                  {row.getVisibleCells().map((cell) => {
                    const col = cell.column;
                    const colId = col.id;
                    const isFiller = isFillerColumnId(colId);
                    const pinStyles = getCommonPinningStyles(col);
                    const meta = col.columnDef.meta as any;
                    const schemaFromMeta = meta?.schema as BsColumnDef<T> | undefined;
                    const tdBaseStyle: React.CSSProperties = isFiller
                        ? {
                            // filler cell consumes remaining width in flex row
                            flex: "1 1 0%",
                            minWidth: 0,
                            width: "auto",
                            maxWidth: "none",
                            padding: 0,
                            borderBottom: "1px solid #e5e7eb",
                            display: "flex"
                        } : {
                        ...pinStyles,
                        borderBottom: "1px solid #e5e7eb",
                        padding: "2px",
                        display: "flex"
                    };
                    return (<td key={cell.id} style={tdBaseStyle} className="bs-infinite-data-grid-td">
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

      {enablePagination && (<BsInfinitePager totalCount={
          totalDBRowCount} fetchedCount={flatData.length}
          selectedCount={Object.keys(rowSelection).length}
          isFetching={isFetching}/>)}

      {ctxState.visible && (<RowContextMenu<T> x={
          ctxState.x} y={ctxState.y} items={ctxState.items}
          onItemClick={handleItemClick}/>)}

      {isFetching && <div style={{
        marginTop: 8
    }}>Fetching more...</div>}
    </div>);
}
