import { format as dfFormat } from "date-fns";
import { formatTemporalValue, readTemporalKind } from './temporalFormatting';
import { toDate } from "./dateUtils";
import { SchemaColumnDef } from "../customcomponent/BsTanDataGrid/types";
import { FormatConfig } from "../type/types";
import { isDateTimeCol, isDateOnlyCol, isBitCol, isCurrencyCol, isDecimalCol, isIntCol } from "./schemaTypeGuards";
export function normalizeObjectValue(raw: any): string | null {
    if (typeof raw !== "object" || raw instanceof Date)
        return null;
    if (raw?.label != null)
        return String(raw.label);
    if (raw?.name != null)
        return String(raw.name);
    if (raw?.value != null)
        return String(raw.value);
    try {
        return JSON.stringify(raw);
    }
    catch {
        return "[Object]";
    }
}
export function formatCellValue(col: SchemaColumnDef | undefined, raw: any, cfg: FormatConfig): string {
    if (raw == null || raw === "")
        return "-";
    const normalized = normalizeObjectValue(raw);
    if (normalized != null)
        return normalized;
    // allow per-column override formatter if you keep it in schema
    if ((col as any)?.format) {
        try {
            return String((col as any).format(raw));
        }
        catch {
            return String(raw);
        }
    }
    const kind = readTemporalKind(col?.DataType)
        ?? (isDateTimeCol(col) ? 'datetime' : isDateOnlyCol(col) ? 'date' : undefined);
    const preferred = kind && formatTemporalValue(kind, raw, cfg.temporalFormats);
    if (preferred !== undefined) return preferred;
    // 1) Date/DateTime (STRICT by schema)
    if (isDateTimeCol(col) || isDateOnlyCol(col)) {
        const d = toDate(raw);
        if (!d)
            return String(raw);
        const fmt = isDateTimeCol(col) ? cfg.dateTimeFormat : cfg.dateFormat;
        try {
            return dfFormat(d, fmt);
        }
        catch {
            return String(raw);
        }
    }
    // 2) Bit
    if (isBitCol(col) || typeof raw === "boolean") {
        return raw ? "True" : "False";
    }
    // 3) Currency/Decimal
    if (isCurrencyCol(col) || isDecimalCol(col)) {
        const n = typeof raw === "number" ? raw : Number(raw);
        if (!Number.isFinite(n))
            return String(raw);
        // Prefer Intl currency when available
        if (isCurrencyCol(col) && cfg.currency) {
            try {
                return new Intl.NumberFormat(cfg.locale ?? "en-IN", {
                    style: "currency",
                    currency: cfg.currency ?? "USD",
                    maximumFractionDigits: 2
                }).format(n);
            }
            catch {
                // fallback below
            }
        }
        // Decimal fallback
        return new Intl.NumberFormat(cfg.locale ?? "en-IN", {
            maximumFractionDigits: isCurrencyCol(col) ? 2 : 3
        }).format(n);
    }
    // 4) Int / Number (PIN Code case included)
    if (isIntCol(col)) {
        const n = typeof raw === "number" ? raw : Number(raw);
        if (!Number.isFinite(n))
            return String(raw);
        return new Intl.NumberFormat(cfg.locale ?? "en-IN", {
            maximumFractionDigits: 0
        }).format(n);
    }
    // 5) Default string
    return String(raw);
}
