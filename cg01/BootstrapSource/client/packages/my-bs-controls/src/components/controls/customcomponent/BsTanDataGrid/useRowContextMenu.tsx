// BsInfiniteDataGrid/useRowContextMenu.tsx
import * as React from "react";
import type { RowKey, RowContextMenuItem, RowContextActionArgs, GetRowContextMenuItems, } from "./types";
import { consoleLog } from "../../../../utils/console";
export type UseRowContextMenuOptions<T> = {
    getRowKey?: (row: T, rowIndex: number) => RowKey;
    isRowSelected?: (row: T, rowIndex: number, key: RowKey) => boolean;
    getRowContextMenuItems?: GetRowContextMenuItems<T>;
    rowContextMenuItems?: RowContextMenuItem<T>[];
    onRowContextAction?: (args: RowContextActionArgs<T>) => void;
    // grid-side actions
    selectRow?: (key: RowKey) => void;
    unselectRow?: (key: RowKey) => void;
    beginEdit?: (row: T, rowIndex: number) => void;
    deleteRow?: (row: T, rowIndex: number, key: RowKey) => Promise<void> | void;
    disableDefaultRowContextMenu?: boolean;
};
type RowContextState<T> = {
    visible: boolean;
    x: number;
    y: number;
    row?: T;
    rowIndex?: number;
    key?: RowKey;
    items: RowContextMenuItem<T>[];
};
// --- default menu (framework level) ---
function buildDefaultMenu<T>(_row: T, _rowIndex: number, _key: RowKey, isSelected: boolean): RowContextMenuItem<T>[] {
    const items: RowContextMenuItem<T>[] = [];
    if (isSelected) {
        items.push({
            id: "edit", label: "Edit row"
        }, {
            id: "delete", label: "Delete row", danger: true
        }, {
            id: "unselect", label: "Unselect row"
        });
    }
    else {
        items.push({
            id: "select", label: "Select row"
        });
    }
    items.push({
        divider: true, id: "__d1", label: ""
    }, {
        id: "copyRow", label: "Copy row JSON"
    });
    return items;
}
export function useRowContextMenu<T>(options: UseRowContextMenuOptions<T>) {
    const { getRowKey, isRowSelected, getRowContextMenuItems,
        rowContextMenuItems, onRowContextAction,
        selectRow, unselectRow, beginEdit, deleteRow,
        disableDefaultRowContextMenu, } = options;
    const [state, setState] = React.useState<RowContextState<T>>({
        visible: false,
        x: 0,
        y: 0,
        row: undefined,
        rowIndex: undefined,
        key: undefined,
        items: []
    });
    const closeMenu = React.useCallback(() => {
        setState((s) => ({
            ...s, visible: false
        }));
    }, []);
    // convert row to CSV
    function toCsv(row: any) {
        const keys = Object.keys(row);
        const values = keys.map((k) => row[k]);
        return keys.join(",") + "\n" + values.join(",");
    }
    // framework internal default handling
    const handleInternalDefault = React.useCallback(async (itemId: string, row: T, rowIndex: number, key: RowKey) => {
        switch (itemId) {
            case "select":
                selectRow?.(key);
                return true;
            case "unselect":
                unselectRow?.(key);
                return true;
            // Row selection toggle helper.
            case "toggleSelect": {
                const selected = isRowSelected?.(row, rowIndex, key) ?? false;
                if (selected) {
                    unselectRow?.(key);
                }
                else {
                    selectRow?.(key);
                }
                return true;
            }
            case "edit":
                beginEdit?.(row, rowIndex);
                return true;
            case "delete":
                if (deleteRow) {
                    await deleteRow(row, rowIndex, key);
                }
                return true;
            case "copyRow":
                navigator.clipboard.writeText(JSON.stringify(row, null, 2));
                return true;
            case "copyKey":
                navigator.clipboard.writeText(String(key));
                return true;
            case "copyCsv":
                navigator.clipboard.writeText(toCsv(row));
                return true;
            default:
                return false;
        }
    }, [
        beginEdit, deleteRow, selectRow, unselectRow, isRowSelected
    ]);
    // ---- open menu ----
    const handleRowContextMenu = React.useCallback((e: React.MouseEvent, row: T, rowIndex: number, key?: RowKey) => {
        e.preventDefault();
        e.stopPropagation();
        consoleLog("handleRowContextMenu", e, row, rowIndex, key);
        const resolvedKey: RowKey = key ?? (getRowKey ? getRowKey(row, rowIndex) : rowIndex);
        const selected = isRowSelected?.(row, rowIndex, resolvedKey) ?? false;
        const built = getRowContextMenuItems?.(row, rowIndex, resolvedKey, {
            isSelected: selected
        }) ??
            rowContextMenuItems ??
            (disableDefaultRowContextMenu
                ? [] : buildDefaultMenu(row, rowIndex, resolvedKey, selected));
        // buildDefaultMenu(row, rowIndex, resolvedKey, selected);
        if (!built || built.length === 0)
            return;
        setState({
            visible: true,
            x: e.clientX,
            y: e.clientY,
            row,
            rowIndex,
            key: resolvedKey,
            items: built
        });
    }, [
        getRowKey, isRowSelected, getRowContextMenuItems, rowContextMenuItems
    ]);
    const handleItemClick = React.useCallback(async (item: RowContextMenuItem<T>) => {
        if (!state.row || state.rowIndex == null || state.key == null) {
            closeMenu();
            return;
        }
        // children → submenu indicator only for now
        if (item.children?.length)
            return;
        const handled = await handleInternalDefault(item.id, state.row, state.rowIndex, state.key);
        if (!handled && onRowContextAction) {
            onRowContextAction({
                actionId: item.id,
                row: state.row,
                rowIndex: state.rowIndex,
                key: state.key
            });
        }
        closeMenu();
    }, [
        state, handleInternalDefault, onRowContextAction, closeMenu
    ]);
    // global close listeners (click/contextmenu/scroll/keydown)
    React.useEffect(() => {
        if (!state.visible)
            return;
        const handler = () => closeMenu();
        document.addEventListener("click", handler);
        document.addEventListener("contextmenu", handler);
        document.addEventListener("scroll", handler, true);
        document.addEventListener("keydown", handler);
        return () => {
            document.removeEventListener("click", handler);
            document.removeEventListener("contextmenu", handler);
            document.removeEventListener("scroll", handler, true);
            document.removeEventListener("keydown", handler);
        };
    }, [
        state.visible, closeMenu
    ]);
    return {
        state,
        handleRowContextMenu,
        handleItemClick,
        closeMenu
    };
}
