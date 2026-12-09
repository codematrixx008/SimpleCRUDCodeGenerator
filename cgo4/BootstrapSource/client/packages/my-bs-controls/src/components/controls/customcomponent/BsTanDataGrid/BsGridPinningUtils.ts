import type { CSSProperties } from "react";
import type { Column } from "@tanstack/react-table";
/**
 * Common styles for pinned columns (from BsStack docs).
 * Apply to header and body cells.
 */
export function getCommonPinningStyles<T>(column: Column<T, unknown>): CSSProperties {
    const isPinned = column.getIsPinned();
    const isLastLeftPinnedColumn = isPinned === "left" && column.getIsLastColumn("left");
    const isFirstRightPinnedColumn = isPinned === "right" && column.getIsFirstColumn("right");
    const size = column.getSize();
    const colDef: any = column.columnDef;
    const minSize: number | undefined = colDef.minSize;
    const maxSize: number | undefined = colDef.maxSize;
    return {
        // pinning visuals
        boxShadow: isLastLeftPinnedColumn
            ? "-4px 0 4px -4px gray inset"
            : isFirstRightPinnedColumn
                ? "4px 0 4px -4px gray inset"
                : undefined,
        left: isPinned === "left" ? `${column.getStart("left")}px` : undefined,
        right: isPinned === "right" ? `${column.getAfter("right")}px` : undefined,
        opacity: isPinned ? 0.95 : 1,
        position: isPinned ? "sticky" : "relative",
        // 👉 important: always use BsStack's computed size
        width: size,
        // optional: clamp visually with same min/max BsStack uses internally
        minWidth: minSize ?? size,
        maxWidth: maxSize,
        zIndex: isPinned ? 2 : 1
    };
}
