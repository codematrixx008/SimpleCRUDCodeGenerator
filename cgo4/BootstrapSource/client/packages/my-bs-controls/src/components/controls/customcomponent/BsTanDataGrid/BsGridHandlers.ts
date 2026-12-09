import * as React from "react";
import type { Row, Table } from "@tanstack/react-table";
import type { RowKey, ToggleRowArgs, ToggleSelectAllArgs } from "./types";
/**
 * Checkbox-based row selection handler (for future selection-column use).
 */
export function createRowSelectionHandler<T>(row: Row<T>,
    getRowKey: ((row: T, index: number) => RowKey) | undefined,
    onToggleRow: ((args: ToggleRowArgs<T>) => void) | undefined) {
    const tanstackHandler = row.getToggleSelectedHandler();
    return (e: React.ChangeEvent<HTMLInputElement>) => {
        if (onToggleRow) {
            const idx = row.index;
            const rowData = row.original as T;
            const key = getRowKey ? getRowKey(rowData, idx) : idx;
            const newSelected = !row.getIsSelected();
            onToggleRow({
                event: e,
                row: rowData,
                rowIndex: idx,
                key,
                isSelected: newSelected
            });
        }
        tanstackHandler(e);
    };
}
/** Header select-all handler: scope = "page" | "all" */
export function createSelectAllHandler<T>(table: Table<T>,
    onToggleSelectAll: ((args: ToggleSelectAllArgs) => void) | undefined,
    scope: "page" | "all" = "page") {
    const tanstackHandler = scope === "all"
        ? table.getToggleAllRowsSelectedHandler()
        : table.getToggleAllPageRowsSelectedHandler();
    return (e: React.ChangeEvent<HTMLInputElement>) => {
        if (onToggleSelectAll) {
            onToggleSelectAll({
                event: e,
                isChecked: e.target.checked
            });
        }
        tanstackHandler(e);
    };
}
/**
 * Row-click based selection handler (preferred simple UX).
 */
export function createRowClickSelectionHandler<T>(row: Row<T>,
    getRowKey: ((row: T, index: number) => RowKey) | undefined,
    onToggleRow: ((args: ToggleRowArgs<T>) => void) | undefined) {
    const tanstackHandler = row.getToggleSelectedHandler();
    return (e: React.MouseEvent<HTMLTableRowElement>) => {
        if (onToggleRow) {
            const idx = row.index;
            const rowData = row.original as T;
            const key = getRowKey ? getRowKey(rowData, idx) : idx;
            const newSelected = !row.getIsSelected();
            onToggleRow({
                event: e,
                row: rowData,
                rowIndex: idx,
                key,
                isSelected: newSelected
            });
        }
        tanstackHandler(e as any);
    };
}
