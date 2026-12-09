// GridCellInner.tsx
import * as React from "react";
import { flexRender, type Cell } from "@tanstack/react-table";
import type { BsColumnDef, HyperlinkClickArgs, CellRenderer, CellRenderContext, } from "./types";
import { useBsFormatValue } from "../../shared/useBsFormatValue";
export type GridCellInnerProps<T> = {
    cell: Cell<T, unknown>;
    schema?: BsColumnDef<T>;
    onHyperlinkClick?: (args: HyperlinkClickArgs<T>) => void;
    cellRenderers?: Record<string, CellRenderer<T>>;
    defaultCellRenderer?: CellRenderer<T>;
};
type MetaAlign = "left" | "right" | "center";
function getAlignClass<T>(cell: Cell<T, unknown>, schema?: BsColumnDef<T>): string {
    const metaAlign = (cell.column.columnDef.meta as any)?.align as MetaAlign | undefined;
    let align: MetaAlign = metaAlign ??
        (() => {
            const dt = String(schema?.DataType ?? "").toLowerCase();
            if (dt === "int" ||
                dt === "decimal" ||
                dt === "money" ||
                schema?.ComponentType === "CurrencyTextbox") {
                return "right";
            }
            return "left";
        })();
    // Checkbox looks better centered
    if (schema?.ComponentType === "Checkbox")
        align = "center";
    return `bs-align-${align}`;
}
/**
 * Centralised cell renderer:
 * Priority:
 *  1) column-specific renderer
 *  2) global default renderer
 *  3) hyperlink / checkbox / currency wrappers
 *  4) formatted display value
 *
 * Note: Do NOT call flexRender(cell.column.columnDef.cell...) here.
 * In TanStack, columnDef.cell is typically defined for most columns and using it here
 * will bypass your formatting + can create recursion depending on mapping.
 */
export function GridCellInner<T>({ cell, schema,
    onHyperlinkClick, cellRenderers, defaultCellRenderer,
    }: GridCellInnerProps<T>) {
    const row = cell.row;
    const originalRow = row.original as T;
    const value = cell.getValue();
    const columnKey = schema?.key ?? cell.column.id;
    const ctx: CellRenderContext<T> = {
        row: originalRow,
        rowIndex: row.index,
        columnKey,
        columnDef: schema as BsColumnDef<T>,
        value
    };
    const { formatValue } = useBsFormatValue();
    const alignClass = getAlignClass(cell, schema);
    // 1) Column-specific renderer
    const columnRenderer = schema && cellRenderers
        ? cellRenderers[schema.key] ??
            (schema.ColumnName ? cellRenderers[schema.ColumnName] : undefined)
        : undefined;
    let content: React.ReactNode;
    if (columnRenderer) {
        content = columnRenderer(ctx);
    }
    else if (defaultCellRenderer) {
        content = defaultCellRenderer(ctx);
    }
    else {
        const displayValue = formatValue(value, schema);
        // Hyperlink behaviour
        if (schema?.isLink) {
            content = (<a href="#" className="bs-cell-link" onClick={(e) => {
                    e.preventDefault();
                    onHyperlinkClick?.({
                        event: e,
                        row: originalRow,
                        rowIndex: row.index,
                        columnKey,
                        columnDef: schema,
                        value
                    });
                }}>
          {displayValue}
        </a>);
        }
        // Checkbox
        else if (schema?.ComponentType === "Checkbox" ||
            typeof value === "boolean") {
            content = (<span style={{
                display: "flex", alignItems: "center", justifyContent: "center"
            }}>
          <input type="checkbox" checked={!!value} readOnly/>
        </span>);
        }
        // CurrencyTextbox (already formatted; keep span for DOM consistency)
        else if (schema?.ComponentType === "CurrencyTextbox") {
            content = <span>{displayValue}</span>;
        }
        // 7) TanStack fallback (if you have explicit cell renderers in columnDef)
        else if (cell.column.columnDef.cell) {
            content = (<>{flexRender(cell.column.columnDef.cell, cell.getContext())}</>);
        }
        // Default
        else {
            content = displayValue;
        }
    }
    // ✅ Apply alignment on the inner wrapper (works for text, links, spans)
    return (<div className={`bs-grid-cell-inner ${alignClass}`} style={{
            width: "100%",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis"
        }}>
      {content}
    </div>);
}
export default GridCellInner;
