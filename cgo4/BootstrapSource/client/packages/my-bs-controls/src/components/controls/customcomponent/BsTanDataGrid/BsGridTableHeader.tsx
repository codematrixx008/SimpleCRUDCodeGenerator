import { BS_INTERNAL_AUTO_COMPLETE } from '../../basecontrol/BsCommon/BsAutoComplete';
import { flexRender,type Table } from "@tanstack/react-table";
import React from "react";
import { createPortal } from "react-dom";
import * as FaIcon from "react-icons/fa";
import { consoleLog } from "../../../../utils/console";
import { isFillerColumnId } from "./BsGridCommon";
import { getCommonPinningStyles } from "./BsGridPinningUtils";
import "./BsGridTableHeader.css";
import { FilterDropdown } from "./FilterDropdown";
import { RowContextMenu } from "./RowContextMenu";
import type { FilterEntry,RowContextMenuItem } from "./types";
const FaFilter = FaIcon.FaFilter as React.FC<any>;
export interface BsTableHeaderProps<T> {
    table: Table<T>;
    sticky?: boolean;
    headerRowLayout?: "table" | "flex"; // default "table"
    enableSorting?: boolean;
    enableFiltering?: boolean;
    /** enable / disable inline filter row under headers */
    showFilterRow?: boolean;
    /** Called when user chooses "Freeze to this column" / "Clear frozen columns" */
    onFreezeToColumn?: (columnId: string | null) => void;
    /** Optional extender for column header context menu */
    getColumnContextMenuItems?: (columnId: string, schema: any | undefined) => RowContextMenuItem<any>[];
    disableHeaderContextMenu?: boolean;
}
type ActiveFilterState = {
    columnId: string;
    top: number;
    left: number;
    schema: any;
} | null;
type ColumnMenuState = {
    visible: boolean;
    x: number;
    y: number;
    columnId?: string;
    anchorRect: DOMRect | null;
};
/**
 * Shared header for paged + infinite grids.
 * - Sorting on header text
 * - Column pinning styles
 * - Inline filter row (default contains) – optional via showFilterRow
 * - Filter icon on right (hover / active / filtered) opening FilterDropdown
 * - Popup Apply / Clear modify columnFilters via col.setFilterValue
 * - Column header right-click menu (Filter / Freeze to this column / Clear frozen)
 */
export function BsDataTableHeader<T>({ table, sticky,
    headerRowLayout = "table", enableSorting = true,
    enableFiltering = true, showFilterRow = false,
    onFreezeToColumn, getColumnContextMenuItems,
    disableHeaderContextMenu }: BsTableHeaderProps<T>) {
    // ---- header hover + popup/filter state ----
    const [hoveredColId, setHoveredColId] = React.useState<string | null>(null);
    const [activeFilter, setActiveFilter] = React.useState<ActiveFilterState>(null);
    const [draftFilters, setDraftFilters] = React.useState<Record<string, FilterEntry | undefined>>({});
    const theadRef = React.useRef<HTMLTableSectionElement | null>(null);
    const popupRef = React.useRef<HTMLDivElement | null>(null);
    // ---- inline filter row: local text state so typing is smooth ----
    const columnFilters = table.getState().columnFilters ?? [];
    const [localFilterValues, setLocalFilterValues] = React.useState<Record<string, string>>({});
    const shallowEqualStringMap = React.useCallback((a: Record<string, string>, b: Record<string, string>) => {
        if (a === b)
            return true;
        const aKeys = Object.keys(a);
        const bKeys = Object.keys(b);
        if (aKeys.length !== bKeys.length)
            return false;
        for (const k of aKeys) {
            if (a[k] !== b[k])
                return false;
        }
        return true;
    }, []);
    // 🔹 Column context menu state
    const [colMenu, setColMenu] = React.useState<ColumnMenuState>({
        visible: false,
        x: 0,
        y: 0,
        columnId: undefined,
        anchorRect: null
    });
    // 🔹 Sync local filter input values from BsStack   columnFilters
    React.useEffect(() => {
        const next: Record<string, string> = {};
        for (const f of columnFilters) {
            if (typeof f.value === "string") {
                next[f.id] = f.value;
                continue;
            }
            const entry = f.value as FilterEntry | undefined;
            if (entry && (typeof entry.value === "string" || typeof entry.value === "number")) {
                next[f.id] = String(entry.value);
            }
        }
        setLocalFilterValues((prev) => (shallowEqualStringMap(prev, next) ? prev : next));
    }, [
        columnFilters, shallowEqualStringMap
    ]);
    // 🔹 Sync draftFilters when columnFilters are cleared externally
    React.useEffect(() => {
        // Build a set of currently filtered column IDs
        const filteredColumnIds = new Set(columnFilters.map((f) => f.id));
        // Clear draft filters for columns that no longer have filters applied
        setDraftFilters((prev) => {
            const next: Record<string, FilterEntry | undefined> = {};
            let changed = false;
            for (const [colId, draft] of Object.entries(prev)) {
                if (filteredColumnIds.has(colId)) {
                    // Keep the draft if the column still has an active filter
                    next[colId] = draft;
                }
                else if (draft !== undefined) {
                    // Column filter was cleared externally, remove the draft
                    changed = true;
                }
            }
            // Also sync existing filter values into drafts
            for (const f of columnFilters) {
                if (f.value && typeof f.value === "object" && "condition" in (f.value as any)) {
                    next[f.id] = f.value as FilterEntry;
                }
            }
            return changed || Object.keys(next).length !== Object.keys(prev).length ? next : prev;
        });
    }, [
        columnFilters
    ]);
    const applyFilterForColumn = React.useCallback((columnId: string) => {
        const col = table.getColumn(columnId);
        if (!col)
            return;
        const raw = localFilterValues[columnId] ?? "";
        const finalValue = raw.trim();
        const schema = (col.columnDef.meta as any)?.schema as any;
        const rawType = String(schema?.DbDateType ?? schema?.DataType ?? "Varchar").toLowerCase();
        const defaultCondition = rawType === "varchar" ? "contain"
            : rawType === "date" || rawType === "datetime" || rawType === "datetime2" ? "isonorafter"
            : rawType === "bit" || rawType === "bool" || rawType === "boolean" ? "is"
            : "equal";
        const configured = Array.isArray(schema?.filterOperators) && schema.filterOperators.length
            ? schema.filterOperators[0]
            : defaultCondition;
        col.setFilterValue(finalValue === "" ? undefined : { condition: configured, value: finalValue });
    }, [
        table, localFilterValues
    ]);
    // Helper: open filter popup anchored at a rect
    const openFilterPopupAtRect = React.useCallback((rect: DOMRect,
        colId: string, schema: any, currentEntry: FilterEntry | undefined) => {
        const popupWidth = 260;
        const margin = 8;
        const vw = window.innerWidth;
        let left = rect.left;
        if (left + popupWidth + margin > vw) {
            left = vw - popupWidth - margin;
        }
        if (left < margin)
            left = margin;
        const top = rect.bottom + 4;
        // defer state updates to avoid ResizeObserver loop by making them async
        requestAnimationFrame(() => {
            setDraftFilters((prev) => ({
                ...prev,
                [colId]: currentEntry ?? prev[colId] ?? {}
            }));
            setActiveFilter({
                columnId: colId,
                schema,
                top,
                left
            });
        });
    }, []);
    // -------- FILTER POPUP: close on outside click / ESC ----------
    React.useEffect(() => {
        if (!activeFilter)
            return;
        const handler = (e: MouseEvent | KeyboardEvent) => {
            if (e instanceof KeyboardEvent && e.key === "Escape") {
                requestAnimationFrame(() => setActiveFilter(null));
                return;
            }
            if (e instanceof MouseEvent) {
                const target = e.target as Node;
                if (popupRef.current && !popupRef.current.contains(target)) {
                    requestAnimationFrame(() => setActiveFilter(null));
                }
            }
        };
        document.addEventListener("mousedown", handler);
        document.addEventListener("keydown", handler);
        return () => {
            document.removeEventListener("mousedown", handler);
            document.removeEventListener("keydown", handler);
        };
    }, [
        activeFilter
    ]);
    // -------- COLUMN MENU: close on outside / ESC / scroll ----------
    React.useEffect(() => {
        if (!colMenu.visible)
            return;
        const handler = (e: Event) => {
            if (e instanceof KeyboardEvent && e.key === "Escape") {
                requestAnimationFrame(() => setColMenu((s) => ({
                    ...s, visible: false
                })));
                return;
            }
            if (e instanceof MouseEvent) {
                const target = e.target as Node;
                const menuRoot = document.querySelector('[data-tan-column-menu-root="1"]');
                if (menuRoot && menuRoot.contains(target)) {
                    return;
                }
                // click / contextmenu anywhere else → close
                requestAnimationFrame(() => setColMenu((s) => ({
                    ...s, visible: false
                })));
                return;
            }
            if (e.type === "scroll") {
                requestAnimationFrame(() => setColMenu((s) => ({
                    ...s, visible: false
                })));
            }
        };
        document.addEventListener("click", handler, true);
        document.addEventListener("contextmenu", handler, true);
        document.addEventListener("scroll", handler, true);
        document.addEventListener("keydown", handler, true); // Optional: instead of click
        return () => {
            document.removeEventListener("click", handler, true);
            document.removeEventListener("contextmenu", handler, true);
            document.removeEventListener("scroll", handler, true);
            document.removeEventListener("keydown", handler, true);
        };
    }, [
        colMenu.visible
    ]);
    // ---- Column header menu items ----
    // const columnMenuItems: RowContextMenuItem<any>[] = React.useMemo(
    //   () => [
    //     { id: "filter", label: "Filter…" },
    //     { id: "freezeLeft", label: "Freeze to this column" },
    //     { id: "clearFreeze", label: "Clear frozen columns" },
    //   ],
    //   []
    // );
    // build column context menu items when menu is visible
    const columnMenuItems: RowContextMenuItem<any>[] = React.useMemo(() => {
        if (!colMenu.visible || !colMenu.columnId)
            return [];
        const col = table.getColumn(colMenu.columnId);
        const meta = col?.columnDef.meta as any;
        const schema = meta?.schema;
        const base: RowContextMenuItem<any>[] = [
            {
                id: "filter", label: "Filter…"
            }
        ];
        if (onFreezeToColumn) {
            base.push({
                id: "freezeLeft", label: "Freeze to this column"
            }, {
                id: "clearFreeze", label: "Clear frozen columns"
            });
        }
        const extra = getColumnContextMenuItems?.(colMenu.columnId, schema) ?? [];
        return [
            ...base, ...extra
        ];
    }, [
        colMenu.visible,
        colMenu.columnId,
        table,
        onFreezeToColumn,
        getColumnContextMenuItems
    ]);
    const handleColumnMenuItemClick = React.useCallback((item: RowContextMenuItem<any>) => {
        const colId = colMenu.columnId;
        if (!colId) {
            requestAnimationFrame(() => setColMenu((s) => ({
                ...s, visible: false
            })));
            return;
        }
        if (item.id === "filter" && enableFiltering) {
            const col = table.getColumn(colId);
            const meta = col?.columnDef.meta as any;
            const schema = meta?.schema;
            if (schema && colMenu.anchorRect) {
                const colFilter = columnFilters.find((f) => f.id === colId);
                const currentEntry = (colFilter?.value as FilterEntry | undefined) ??
                    draftFilters[colId] ?? {};
                consoleLog("filter rect, colId, schema, currentEntry", colMenu, colId, schema, currentEntry);
                //  Use the rect we captured when opening the column menu
                openFilterPopupAtRect(colMenu.anchorRect, colId, schema, currentEntry);
            }
        }
        else if (item.id === "freezeLeft" && onFreezeToColumn) {
            onFreezeToColumn(colId);
        }
        else if (item.id === "clearFreeze" && onFreezeToColumn) {
            onFreezeToColumn(null);
        }
        requestAnimationFrame(() => setColMenu((s) => ({
            ...s, visible: false
        })));
    }, [
        colMenu.columnId,
        columnFilters,
        draftFilters,
        enableFiltering,
        onFreezeToColumn,
        openFilterPopupAtRect,
        table
    ]);
    // build the FILTER popup element (via portal so it's not inside <table>)
    const popupElement = activeFilter && typeof document !== "undefined"
        ? createPortal(<div ref={popupRef} style={{
                position: "fixed",
                top: activeFilter.top,
                left: activeFilter.left,
                zIndex: 2000,
                boxShadow: "0 10px 24px rgba(0, 0, 0, 0.12)",
                fontSize: 11
            }} onClick={(e) => e.stopPropagation()}>
          <FilterDropdown column={activeFilter.schema}
              value={draftFilters[activeFilter.columnId]}
              onChange={(entry) => setDraftFilters((prev) => ({
                ...prev,
                [activeFilter.columnId]: entry
            }))} onApply={() => {
                // defer these updates to avoid synchronous layout changes
                requestAnimationFrame(() => {
                    const entry = draftFilters[activeFilter.columnId];
                    const col = table.getColumn(activeFilter.columnId);
                    col?.setFilterValue(entry && entry.condition ? entry : undefined);
                    setActiveFilter(null);
                });
            }} onClear={() => {
                requestAnimationFrame(() => {
                    const col = table.getColumn(activeFilter.columnId);
                    col?.setFilterValue(undefined);
                    setDraftFilters((prev) => ({
                        ...prev,
                        [activeFilter.columnId]: undefined
                    }));
                    setActiveFilter(null);
                });
            }}/>
        </div>, document.body)
        : null;
    // build the COLUMN CONTEXT MENU (also via portal)
    const colMenuElement = colMenu.visible &&
        columnMenuItems.length > 0 &&
        typeof document !== "undefined"
        ? createPortal(<div data-tan-column-menu-root="1">
          <RowContextMenu<any> x={colMenu.x} y={
              colMenu.y} items={columnMenuItems}
              onItemClick={handleColumnMenuItemClick}
              />
        </div>, document.body)
        : null;
    return (<>
      <thead ref={theadRef} style={sticky
            ? {
                position: "sticky",
                top: 0,
                zIndex: 5,
                background: "var(--u-table-head, #f7f7f7)"
            } : undefined}>
        {table.getHeaderGroups().map((headerGroup) => (<tr key={headerGroup.id} style={headerRowLayout === "flex"
                ? {
                    display: "flex", width: "100%"
                } : undefined}>
            {headerGroup.headers.map((header) => {
                const col = header.column;
                const colId = col.id;
                const isFiller = isFillerColumnId(colId);
                const pinStyles = getCommonPinningStyles(col);
                const stickyTopStyles = sticky ? {
                    top: 0, background: "var(--u-table-head, #f7f7f7)"
                } : {};
                const meta = col.columnDef.meta as any;
                const isSelectColumn = col.id === "__select__";
                const isCheckboxColumn = isSelectColumn || meta?.schema?.ComponentType === "Checkbox";
                const align: "left" | "right" | "center" = isCheckboxColumn ? "center" : meta?.align ?? "left";
                const alignClass = `bs-align-${align}`;
                const justifyContent: React.CSSProperties["justifyContent"] = align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start";
                const schema = meta?.schema ?? null;
                if (schema?.IsHidden === true || schema?.isHidden === true)
                    return null;
                const canSort = enableSorting && col.getCanSort();
                const canResize = col.getCanResize();
                const canFilter = enableFiltering && col.getCanFilter();
                const sortState = col.getIsSorted() as "asc" | "desc" | false;
                const isFiltered = col.getFilterValue() != null;
                const colFilter = columnFilters.find((f) => f.id === colId);
                const renderSortIndicator = () => {
                    if (!sortState)
                        return null;
                    return sortState === "asc" ? " ▲" : " ▼";
                };
                const isActivePopup = activeFilter?.columnId === colId;
                const showFilterIcon = canFilter &&
                    !!schema &&
                    (hoveredColId === colId || isActivePopup || isFiltered);
                const inputValue = localFilterValues[colId] ??
                    (typeof col.getFilterValue() === "string"
                        ? (col.getFilterValue() as string)
                        : "");
                const fillerThStyle: React.CSSProperties = headerRowLayout === "flex"
                    ? {
                        flex: "1 1 0%",
                        minWidth: 0,
                        width: "auto",
                        maxWidth: "none",
                        padding: 0
                    } : {
                    width: "auto",
                    minWidth: 0,
                    maxWidth: "none",
                    padding: 0
                };
                return (<th key={header.id} data-column-id={colId} colSpan={header.colSpan} style={{
                        ...pinStyles,
                        ...stickyTopStyles,
                        padding: isFiller ? 0 : "2px",
                        borderBottom: "1px solid #e5e7eb",
                        userSelect: "none",
                        whiteSpace: "nowrap",
                        ...(isFiller ? fillerThStyle : null)
                    }} className={`bs-grid-table-header ${alignClass}`}
                        onMouseEnter={() => setHoveredColId(colId)}
                        onMouseLeave={() => setHoveredColId((cur) => (cur === colId ? null : cur))}
                        title={header.isPlaceholder
                        ? undefined
                        : typeof col.columnDef.header === "string"
                            ? col.columnDef.header
                            : undefined} onContextMenu={isFiller || disableHeaderContextMenu
                        ? undefined
                        : (e) => {
                            e.preventDefault();
                            const th = e.currentTarget as HTMLTableCellElement;
                            const rect = th.getBoundingClientRect();
                            requestAnimationFrame(() => setColMenu({
                                visible: true,
                                x: e.clientX,
                                y: e.clientY,
                                columnId: colId,
                                anchorRect: rect
                            }));
                        }}>
                  <div style={{
                    position: "relative", width: "100%", height: "100%"
                }}>
                    {header.isPlaceholder || isFiller ? null : (<>
                        {/* top row: label + sort + right controls */}
                        <div style={{
                            display: "flex",
                            alignItems: "center",
                            width: "100%",
                            position: "relative"
                        }}>
                          {/* label + sort (aligned by justifyContent + align class) */}
                          <div className={`${alignClass} ${canSort ? "cursor-pointer select-none" : ""}`}
                              onClick={canSort ? col.getToggleSortingHandler() : undefined}
                              style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent,
                            minWidth: 0,
                            // flex: "1 1 0%",
                            width: "100%",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            paddingRight: canResize || (canFilter && schema) ? 10 : 0
                        }}>
                            <span style={{
                        overflow: "hidden", textOverflow: "ellipsis"
                    }}>
                              {flexRender(col.columnDef.header, header.getContext())}
                            </span>
                            {renderSortIndicator()}
                          </div>

                          {/* right: filter icon + resizer (always at far right) */}
                          <div style={{
                            // display: "flex",
                            // alignItems: "center",
                            // gap: 4,
                            // flexShrink: 0,
                            // marginLeft: "auto",
                            position: "absolute",
                            right: 0,
                            top: "50%",
                            transform: "translateY(-50%)",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                            flexShrink: 0
                        }} onClick={(e) => e.stopPropagation()}>
                            {showFilterIcon && schema && (<button type="button" title="Filter" onClick={(e) => {
                                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                const currentEntry = (colFilter?.value as FilterEntry | undefined) ??
                                    draftFilters[colId] ?? {};
                                openFilterPopupAtRect(rect, colId, schema, currentEntry);
                            }} style={{
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                                lineHeight: 1
                            }} className="bs-filter-button">
                                <span className="bs-filter-icon">
                                  <FaFilter />
                                </span>
                              </button>)}

                            {canResize && (<div onDoubleClick={(e) => {
                                e.stopPropagation();
                                col.resetSize();
                            }} onMouseDown={(e) => {
                                e.stopPropagation();
                                const handler = header.getResizeHandler();
                                handler(e);
                            }} onTouchStart={(e) => {
                                e.stopPropagation();
                                const handler = header.getResizeHandler();
                                handler(e);
                            }} className={col.getIsResizing() ? "resizer isResizing" : "resizer"}/>)}
                          </div>
                        </div>

                        {/* inline filter row (default contains) */}
                        {canFilter && showFilterRow && (<div style={{
                            marginTop: 4
                        }} onClick={(e) => e.stopPropagation()}>
                            <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="text" value={inputValue} onChange={(e) => {
                                const val = e.target.value;
                                setLocalFilterValues((prev) => ({
                                    ...prev,
                                    [colId]: val
                                }));
                            }} onBlur={() => applyFilterForColumn(colId)} onKeyDown={(e) => {
                                if (e.key === "Enter")
                                    applyFilterForColumn(colId);
                            }} placeholder="Filter..." style={{
                            width: "100%"
                        }}/>
                          </div>)}
                      </>)}
                  </div>
                </th>);
            })}

          </tr>))}
      </thead>

      {/* render popups outside the table via portal */}
      {popupElement}
      {colMenuElement}
    </>);
}
