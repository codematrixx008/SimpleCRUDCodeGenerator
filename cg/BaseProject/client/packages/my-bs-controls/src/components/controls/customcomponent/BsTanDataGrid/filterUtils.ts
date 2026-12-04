import { SortingState, ColumnFiltersState } from "@tanstack/react-table";
import { FilterEntry, FilterExpr, FiltersMap, SortExpr } from "./types";
// ---- Sorting mappers ----
export function sortingStateToSortExpr(state: SortingState): SortExpr[] {
    return state.map((s) => ({
        selector: s.id,
        desc: !!s.desc
    }));
}
export function sortExprToSortingState(expr: SortExpr[] | undefined): SortingState {
    return (expr ?? []).map((s) => ({
        id: s.selector,
        desc: !!s.desc
    }));
}
export const filtersMapToColumnFilters = (filters?: FiltersMap): ColumnFiltersState => {
    if (!filters)
        return [];
    const state: ColumnFiltersState = [];
    for (const [id, entry] of Object.entries(filters)) {
        if (entry && entry.condition) {
            state.push({
                id, value: entry
            });
        }
    }
    return state;
};
export const columnFiltersToFiltersMap = (state: ColumnFiltersState): FiltersMap => {
    const result: FiltersMap = {};
    for (const f of state) {
        const entry = f.value as FilterEntry | undefined;
        if (entry && entry.condition) {
            result[f.id] = entry;
        }
    }
    return result;
};
export function mapFiltersToFilterExpr(filters: ColumnFiltersState): FilterExpr[] {
    return filters
        .map((f) => {
        const entry = f.value as FilterEntry | undefined;
        if (!entry || !entry.condition)
            return null;
        return {
            field: f.id,
            operator: entry.condition,
            value: entry.value ?? null
        } as FilterExpr;
    })
        .filter((x): x is FilterExpr => x !== null);
}
export function mapSortingToSortExpr(sorting: SortingState): SortExpr[] {
    return sorting.map((s) => ({
        selector: s.id,
        desc: s.desc
    }));
}
export function hasUserFilters(filters: FiltersMap | undefined): boolean {
    if (!filters)
        return false;
    return Object.values(filters).some((f) => {
        if (!f)
            return false;
        if (f.filterType === "sys")
            return false;
        return f.condition || f.value !== undefined;
    });
}
