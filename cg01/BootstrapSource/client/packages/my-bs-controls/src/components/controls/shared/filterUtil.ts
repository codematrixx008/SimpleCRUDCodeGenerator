import { FiltersMap, FilterEntry, FilterExpr } from "../customcomponent/BsTanDataGrid/types";
type FiltersInput = FiltersMap | FilterEntry | FilterExpr | FilterExpr[] | undefined | null;
const isFilterExpr = (v: any): v is FilterExpr => v != null &&
    typeof v === "object" &&
    typeof v.field === "string" &&
    typeof v.operator === "string";
const isFiltersMap = (v: any): v is FiltersMap => v != null &&
    typeof v === "object" &&
    !Array.isArray(v) &&
    !isFilterExpr(v);
/**
* Convert any supported filter input into a FiltersMap.
*
* Supported inputs:
*  - FilterExpr[]        → converted to FiltersMap
*  - single FilterExpr   → wrapped into FiltersMap
*  - FiltersMap          → returned as-is
*  - single FilterEntry  → requires fieldKey
*
* Notes:
*  - filterType is optional on FilterExpr; if missing, it is left undefined
*    (caller or grid can decide the default, e.g. "text").
*  - Bare FilterEntry cannot be mapped without a column key.
*/
export function toFiltersMap(input: FiltersInput, fieldKey?: string): FiltersMap {
    if (!input)
        return {};
    // ----------------------------------------------------
    // 1) Array of FilterExpr → FiltersMap
    // ----------------------------------------------------
    if (Array.isArray(input)) {
        const map: FiltersMap = {};
        for (const f of input) {
            if (!isFilterExpr(f))
                continue; // ignore invalid entries safely
            map[f.field] = {
                filterType: f.filterType, // may be undefined (allowed)
                condition: f.operator,
                value: f.value
            };
        }
        return map;
    }
    // ----------------------------------------------------
    // 2) Single FilterExpr → FiltersMap
    // ----------------------------------------------------
    if (isFilterExpr(input)) {
        return {
            [input.field]: {
                filterType: input.filterType,
                condition: input.operator,
                value: input.value
            }
        };
    }
    // ----------------------------------------------------
    // 3) Already a FiltersMap → return as-is
    // ----------------------------------------------------
    if (isFiltersMap(input) && fieldKey == null) {
        return input;
    }
    // ----------------------------------------------------
    // 4) Single FilterEntry + fieldKey → FiltersMap
    // ----------------------------------------------------
    if (fieldKey) {
        const entry = input as FilterEntry;
        return {
            [fieldKey]: entry
        };
    }
    // ----------------------------------------------------
    // 5) Fallback
    // ----------------------------------------------------
    // Unknown object without a field key.
    // We assume caller knows what they're doing and treat it as FiltersMap.
    // If you prefer strictness, replace this with a throw.
    return input as FiltersMap;
}
