// TanGridFilterFns.ts
import type { FilterFn, Row } from "@tanstack/react-table";
import type { DbDataType, FilterEntry } from "./types";
import { consoleLog } from "../../../../utils/console";
// Small helper to normalize values to string for contains/startsWith/etc.
function toString(val: unknown): string {
    if (val == null)
        return "";
    if (typeof val === "string")
        return val;
    return String(val);
}
export const bsFilter1: FilterFn<any> = (row: Row<any>, columnId: string, value: unknown) => {
    const entry = value as FilterEntry | string | undefined;
    // If no value or no condition => don't filter
    if (entry == null || (typeof entry === "object" && !entry.condition)) {
        return true;
    }
    // Support plain string value as a simple "contains" filter
    if (typeof entry === "string") {
        const rowVal = toString(row.getValue(columnId));
        const term = entry.trim();
        if (!term)
            return true;
        return rowVal.toLowerCase().includes(term.toLowerCase());
    }
    const { condition, value: v } = entry;
    const rowValRaw = row.getValue(columnId);
    const rowStr = toString(rowValRaw);
    const valStr = toString(v);
    consoleLog("bsFilter", condition, rowValRaw,
        rowStr, valStr, "rs", rowStr.toLowerCase(),
        "vs", valStr.toLowerCase(), "rsvs", rowStr.toLowerCase().includes(valStr.toLowerCase()));
    switch (condition) {
        case "contains":
            return rowStr.toLowerCase().includes(valStr.toLowerCase());
        case "notContains":
            return !rowStr.toLowerCase().includes(valStr.toLowerCase());
        case "equal":
            return rowStr === valStr;
        case "notEqual":
            return rowStr !== valStr;
        case "startsWith":
            return rowStr.toLowerCase().startsWith(valStr.toLowerCase());
        case "endsWith":
            return rowStr.toLowerCase().endsWith(valStr.toLowerCase());
        // Basic numeric comparisons – works if both values are numeric-ish
        case "gt":
        case "gte":
        case "lt":
        case "lte": {
            const rowNum = Number(rowValRaw);
            const valNum = Number(v);
            if (Number.isNaN(rowNum) || Number.isNaN(valNum))
                return true;
            if (condition === "gt")
                return rowNum > valNum;
            if (condition === "gte")
                return rowNum >= valNum;
            if (condition === "lt")
                return rowNum < valNum;
            if (condition === "lte")
                return rowNum <= valNum;
            return true;
        }
        default:
            // Unknown condition => don't filter
            return true;
    }
};
const toStr = (v: any) => (v === null || v === undefined ? '' : String(v));
const normalizeType = (t: DbDataType | undefined): DbDataType => {
    if (!t)
        return 'Varchar';
    const s = String(t).toLowerCase();
    if (s === 'int' || s === 'bigint' || s === 'decimal' || s === 'numeric')
        return 'Int';
    if (s === 'date')
        return 'Date';
    if (s === 'datetime' || s === 'datetime2')
        return 'datetime';
    if (s === 'bit' || s === 'bool' || s === 'boolean')
        return 'Bit';
    return 'Varchar';
};
const parseDate = (v: any): number | null => {
    if (!v)
        return null;
    const d = new Date(v);
    if (Number.isNaN(d.getTime()))
        return null;
    // compare by yyyy-mm-dd only
    const onlyDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return onlyDate.getTime();
};
export const bsFilter: FilterFn<any> = (row: Row<any>, columnId: string, filterValue: unknown) => {
    const entry = filterValue as FilterEntry | string | undefined;
    // --- 1) Plain string = simple "contains" (original first function) ---
    if (typeof entry === 'string') {
        const term = entry.trim();
        if (!term)
            return true;
        const rowVal = toStr(row.getValue(columnId));
        return rowVal.toLowerCase().includes(term.toLowerCase());
    }
    // --- 2) No entry or no condition => don't filter ---
    if (!entry || !entry.condition) {
        return true;
    }
    const condRaw = entry.condition;
    const rawValue = entry.value;
    const cond = condRaw.toLowerCase();
    const cellValue = row.getValue(columnId) as any;
    const isEmpty = cellValue === null ||
        cellValue === undefined ||
        cellValue === '';
    // Find column + type meta
    const col = row
        .getAllCells()
        .find((c) => c.column.id === columnId)?.column as any;
    const type: DbDataType = normalizeType((col?.columnDef?.meta?.DbDateType as DbDataType) ??
        (col?.columnDef?.meta?.DataType as DbDataType));
    // --- TEXT branch (Varchar or unknown) ---
    if (type === 'Varchar') {
        const text = toStr(cellValue).toLowerCase();
        const valText = toStr(rawValue).toLowerCase();
        consoleLog("bsFilter", text, valText, text.includes(valText));
        switch (cond) {
            // aliases: contain / contains
            case 'contain':
            case 'contains':
                return text.includes(valText);
            case 'doesnotcontain':
            case 'notcontains':
            case 'notContains'.toLowerCase():
                return !text.includes(valText);
            case 'startwith':
            case 'startswith':
                return text.startsWith(valText);
            case 'endwith':
            case 'endswith':
                return text.endsWith(valText);
            case 'isempty':
                return isEmpty;
            case 'isnotempty':
                return !isEmpty;
            case 'equal':
            case 'equals':
                return toStr(cellValue) === toStr(rawValue);
            case 'notequal':
            case 'notEqual'.toLowerCase():
                return toStr(cellValue) !== toStr(rawValue);
            default:
                // Fallback: behave like simple "contains"
                return valText ? text.includes(valText) : true;
        }
    }
    // --- NUMBER branch (Int / numeric-ish) ---
    if (type === 'Int') {
        const num = cellValue === '' || cellValue === null
            ? NaN
            : Number(cellValue);
        if (cond === 'isempty')
            return isEmpty;
        if (cond === 'isnotempty')
            return !isEmpty;
        // range: between
        if (cond === 'between') {
            const min = Number((rawValue as any)?.min);
            const max = Number((rawValue as any)?.max);
            if (Number.isNaN(num))
                return false;
            if (!Number.isNaN(min) && num < min)
                return false;
            if (!Number.isNaN(max) && num > max)
                return false;
            return true;
        }
        const cmp = Number(rawValue);
        if (Number.isNaN(num) || Number.isNaN(cmp)) {
            // If they tried numeric compare on non-numeric => keep row
            return true;
        }
        switch (cond) {
            case 'equal':
            case 'equals':
                return num === cmp;
            case 'notequal':
            case 'notEqual'.toLowerCase():
                return num !== cmp;
            case 'greaterthan':
            case 'gt':
                return num > cmp;
            case 'greaterthanequal':
            case 'gte':
                return num >= cmp;
            case 'lessthan':
            case 'lt':
                return num < cmp;
            case 'lessthanequal':
            case 'lte':
                return num <= cmp;
            default:
                return true;
        }
    }
    // --- DATE/DATETIME branch ---
    if (type === 'Date' || type === 'datetime') {
        const cellTs = parseDate(cellValue);
        if (cond === 'isempty')
            return isEmpty || cellTs === null;
        if (cond === 'isnotempty')
            return !isEmpty && cellTs !== null;
        if (cond === 'between') {
            const start = parseDate((rawValue as any)?.startDate);
            const end = parseDate((rawValue as any)?.endDate);
            if (cellTs === null)
                return false;
            if (start !== null && cellTs < start)
                return false;
            if (end !== null && cellTs > end)
                return false;
            return true;
        }
        const cmpTs = parseDate(rawValue);
        if (cellTs === null || cmpTs === null) {
            // invalid dates => keep row
            return true;
        }
        switch (cond) {
            case 'isafter':
                return cellTs > cmpTs;
            case 'isonorafter':
                return cellTs >= cmpTs;
            case 'isbefore':
                return cellTs < cmpTs;
            case 'isonorbefore':
                return cellTs <= cmpTs;
            default:
                return true;
        }
    }
    // --- BIT / BOOLEAN branch ---
    if (type === 'Bit') {
        const cellBool = cellValue === true ||
            cellValue === 'true' ||
            cellValue === 1 ||
            cellValue === '1';
        const valBool = rawValue === true ||
            rawValue === 'true' ||
            rawValue === 1 ||
            rawValue === '1';
        switch (cond) {
            case 'is':
                return cellBool === valBool;
            case 'isnot':
                return cellBool !== valBool;
            default:
                return true;
        }
    }
    // Fallback – nothing matched => don't filter out
    return true;
};
