import type { ColumnDef } from "@tanstack/react-table";
import type { SchemaColumnDef, BsColumnDef, Column } from "./types";
import { formatCellValue } from "../../shared/valueFormatters";
import { FormatConfig } from "../../type/types";
export function mapSchemaToBsColumns<Row = any>(schema: SchemaColumnDef<Row>[]): BsColumnDef<Row>[] {
    return schema
        .filter((c) => c.IsHidden !== true && c.isHidden !== true)
        .sort((a, b) => a.ColumnOrder - b.ColumnOrder)
        .map((c) => ({
        ...c,
        key: c.ColumnName,
        title: c.ColumnHeader,
        align: c.align ?? (c.DataType === "Int" || c.ComponentType === "CurrencyTextbox"
            ? "right"
            : "left")
    }));
}
function mapColumnsToDefs<T>(columns: Column<T>[], formatConfig: FormatConfig): ColumnDef<T, any>[] {
    return columns.map((col) => {
        const colId = col.key;
        const widthNum = typeof col.width === "number"
            ? col.width
            : typeof col.width === "string"
                ? parseInt(col.width, 10) || undefined
                : undefined;
        const minWidthNum = typeof col.minWidth === "number"
            ? col.minWidth
            : typeof col.minWidth === "string"
                ? parseInt(col.minWidth, 10) || undefined
                : undefined;
        const maxWidthNum = typeof col.maxWidth === "number"
            ? col.maxWidth
            : typeof col.maxWidth === "string"
                ? parseInt(col.maxWidth, 10) || undefined
                : undefined;
        return {
            id: colId,
            accessorKey: col.ColumnName,
            header: col.title ?? col.ColumnHeader,
            cell: (ctx) => {
                const row = ctx.row.original as T;
                const raw = ctx.getValue();
                if (col.render)
                    return col.render(row);
                if (col.format)
                    return col.format(raw);
                // ✅ Option A: formatting is injected via argument
                return formatCellValue(col, raw, formatConfig);
            },
            meta: {
                key: col.key,
                align: col.align,
                editable: col.IsEditable === true &&
                    col.IsEnabled !== false &&
                    col.isEnabled !== false &&
                    col.IsReadOnly !== true &&
                    col.isReadOnly !== true &&
                    col.IsDisabled !== true &&
                    col.isDisabled !== true,
                hyperlink: col.isLink ?? false,
                width: col.width,
                DataType: col.DataType,
                DbDateType: (col as any).DbDateType,
                schema: col
            },
            filterFn: "bsFilter" as any,
            enableSorting: col.enableSorting !== false,
            enableColumnFilter: col.enableFiltering !== false,
            // BsStack column sizing
            size: widthNum, // base size
            minSize: minWidthNum, // lower bound
            maxSize: maxWidthNum
        } as ColumnDef<T, any>;
    });
}
export function buildColumnDefsFromColumns<T>(columns: Column<T>[], formatConfig: FormatConfig): ColumnDef<T, any>[] {
    return mapColumnsToDefs(columns, formatConfig);
}
