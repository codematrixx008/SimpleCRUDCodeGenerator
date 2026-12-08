import type { SortingState } from "@tanstack/react-table";
import type { BsColumnDef, SortExpr } from "./types";
/**
 * Maps BsStack SortingState -> your SortExpr[] using BsColumnDef metadata.
 */
export function buildSortExprFromSorting<T>(sorting: SortingState, columns: BsColumnDef<T>[]): SortExpr[] {
    if (!sorting.length)
        return [];
    return sorting.map((s) => {
        const col = columns.find((c) => c.key === s.id);
        return {
            selector: col?.ColumnName ?? s.id,
            desc: s.desc
        };
    });
}
// Condition formatter for UI only
export function formatCondition(cond: string) {
    switch (cond) {
        case "contain":
            return "Contains";
        case "doesnotcontain":
            return "Does Not Contain";
        case "startwith":
            return "Starts With";
        case "endwith":
            return "Ends With";
        case "equal":
            return "Equals";
        case "notequal":
            return "Not Equals";
        case "greaterthan":
            return "Greater Than";
        case "greaterthanequal":
            return "Greater Than Or Equal";
        case "lessthan":
            return "Less Than";
        case "lessthanequal":
            return "Less Than Or Equal";
        case "between":
            return "Between";
        case "isempty":
            return "Is Empty"; // ✅ MISSING
        case "isnotempty":
            return "Is Not Empty"; // ✅ MISSING
        case "is":
            return "Is";
        case "isnot":
            return "Is Not";
        default:
            return cond;
    }
}
// Column field label formatter
export const formatColumnLabel = (field: string) => {
    return field
        .replace(/_/g, " ")
        .replace(/([A-Z])/g, " $1")
        .replace(/^\w/, (c) => c.toUpperCase());
};
// Value formatter
export const formatValue = (val: any) => {
    if (!val)
        return "";
    if (typeof val === "object") {
        if (val.min !== undefined || val.max !== undefined) {
            return `${val.min ?? ""} → ${val.max ?? ""}`;
        }
        if (val.startDate || val.endDate) {
            return `${val.startDate ?? ""} → ${val.endDate ?? ""}`;
        }
        return JSON.stringify(val);
    }
    return String(val).replace(/^\w/, (c) => c.toUpperCase());
};
