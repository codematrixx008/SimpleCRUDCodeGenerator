import { isValid, parseISO } from "date-fns";
export function toDate(raw: any): Date | null {
    if (raw == null || raw === "")
        return null;
    if (raw instanceof Date)
        return isValid(raw) ? raw : null;
    if (typeof raw === "number") {
        const d = new Date(raw);
        return isValid(d) ? d : null;
    }
    const s = String(raw).trim();
    if (!s)
        return null;
    const iso = parseISO(s);
    if (isValid(iso))
        return iso;
    const d = new Date(s);
    return isValid(d) ? d : null;
}
