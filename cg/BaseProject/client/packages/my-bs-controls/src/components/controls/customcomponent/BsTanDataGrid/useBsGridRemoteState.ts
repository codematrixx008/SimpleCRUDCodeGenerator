import { ColumnFiltersState,SortingState,} from "@tanstack/react-table";
import * as React from "react";
import { consoleLog } from "../../../../utils/console";
import {
columnFiltersToFiltersMap,
filtersMapToColumnFilters,
mapFiltersToFilterExpr,
mapSortingToSortExpr,
sortExprToSortingState,
sortingStateToSortExpr,
} from "./filterUtils";
import { DataSourceLoadOptions,FiltersMap,SortExpr } from "./types";
export interface UseBsRemoteStateArgs {
    sortExpr?: SortExpr[];
    onSortExprChange?: (expr: SortExpr[]) => void;
    filters?: FiltersMap;
    onFiltersChange?: (filters: FiltersMap) => void;
}
function columnFiltersStateEqual(a: ColumnFiltersState, b: ColumnFiltersState) {
    // ColumnFiltersState is small; stringify is fine and stable here
    return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
}
export function useBsRemoteState({ sortExpr, onSortExprChange, filters, onFiltersChange, }: UseBsRemoteStateArgs) {
    const isSortControlled = sortExpr !== undefined;
    const isFilterControlled = filters !== undefined;
    const [internalSorting, setInternalSorting] = React.useState<SortingState>([]);
    const [internalFilters, setInternalFilters] = React.useState<ColumnFiltersState>([]);
    const isMountingRef = React.useRef(true);
    React.useEffect(() => {
        isMountingRef.current = false;
    }, []);
    const sorting: SortingState = React.useMemo(() => isSortControlled
        ? sortExprToSortingState(sortExpr)
        : internalSorting, [
        isSortControlled, sortExpr, internalSorting
    ]);
    const columnFilters: ColumnFiltersState = React.useMemo(() => isFilterControlled
        ? filtersMapToColumnFilters(filters)
        : internalFilters, [
        isFilterControlled, filters, internalFilters
    ]);
    const handleSortingChange = React.useCallback((updater: SortingState | ((old: SortingState) => SortingState)) => {
        const next = typeof updater === "function" ? updater(sorting) : updater;
        if (!isSortControlled) {
            setInternalSorting(next);
        }
        if (!isMountingRef.current && onSortExprChange) {
            onSortExprChange(sortingStateToSortExpr(next));
        }
    }, [
        isSortControlled, sorting, onSortExprChange
    ]);
    const handleColumnFiltersChange = React.useCallback((updater: ColumnFiltersState | ((old: ColumnFiltersState) => ColumnFiltersState)) => {
        const prev = columnFilters;
        const next = typeof updater === "function" ? updater(prev) : updater;
        // IMPORTANT: avoid feedback loops when table emits same logical filters
        // (or emits [] during controlled re-hydration). Only propagate if changed.
        if (columnFiltersStateEqual(prev, next))
            return;
        consoleLog("handleColumnFiltersChange col", isFilterControlled, prev, next);
        if (!isFilterControlled) {
            setInternalFilters(next);
        }
        if (!isMountingRef.current && onFiltersChange) {
            consoleLog("handleColumnFiltersChange col onFiltersChange", isFilterControlled, prev, next);
            onFiltersChange(columnFiltersToFiltersMap(next));
        }
    }, [
        columnFilters, isFilterControlled, onFiltersChange
    ]);
    const buildLoadOptions = React.useCallback((skip: number, take: number): DataSourceLoadOptions => {
        const page = take > 0 ? Math.floor(skip / take) + 1 : 1;
        return {
            skip,
            take,
            page,
            pageSize: take,
            sort: mapSortingToSortExpr(sorting),
            filter: mapFiltersToFilterExpr(columnFilters)
        };
    }, [
        sorting, columnFilters
    ]);
    return {
        sorting,
        columnFilters,
        handleSortingChange,
        handleColumnFiltersChange,
        buildLoadOptions
    };
}
