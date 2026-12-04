import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import * as React from "react";
import type {
  ColumnOrderState,
  ColumnPinningState,
  ColumnSizingState,
  OnChangeFn,
  Updater,
  VisibilityState,
} from "@tanstack/react-table";
import { BsTanDataGrid } from "../BsTanDataGrid/BsTanDataGrid";
import type { BsTanDataGridProps } from "../BsTanDataGrid/types";
import "./BsPageGrid.css";

const STORAGE_PREFIX = "my-bs-controls:grid:";
const VIEW_STATE_VERSION = 1;
const NO_LOCKED_COLUMNS: readonly string[] = [];

export interface BsGridViewState {
  version: number;
  pageIndex: number;
  pageSize: number;
  scrollTop: number;
  showFilterRow: boolean;
  columnVisibility: VisibilityState;
  columnOrder: ColumnOrderState;
  columnSizing: ColumnSizingState;
  columnPinning: ColumnPinningState;
}

export interface BsPageGridProps<T> extends BsTanDataGridProps<T> {
  /** Stable key used to persist per-grid layout preferences in localStorage. */
  gridStateKey?: string;
  /** Show the small grid preferences toolbar (Columns / Filter Row / Reset). */
  showGridTools?: boolean;
  /** Disable localStorage while keeping the controlled grid-view layer. */
  persistGridState?: boolean;
  /** Human-readable label for the columns chooser. */
  gridLabel?: string;
  /** Non-customizable column keys; enforced for chooser, resize, pin and order. */
  lockedColumnKeys?: readonly string[];
  /** Authorized initial visibility (only used when no valid user preference exists). */
  defaultColumnVisibility?: VisibilityState;
}

function resolveUpdater<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === "function"
    ? (updater as (old: T) => T)(previous)
    : updater;
}

function safeRead(key: string | undefined): Partial<BsGridViewState> | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BsGridViewState>;
    return parsed.version === VIEW_STATE_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

function safeWrite(key: string | undefined, value: BsGridViewState) {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Grid preferences are optional; storage failures must never break the grid.
  }
}

function safeRemove(key: string | undefined) {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    // optional preference storage only
  }
}

export function BsPageGrid<T>(props: BsPageGridProps<T>) {
  const uiText = useBsMessages();
  const {
    height = "100%",
    gridStateKey,
    showGridTools = true,
    persistGridState = true,
    gridLabel = "Grid",
    lockedColumnKeys = NO_LOCKED_COLUMNS,
    defaultColumnVisibility,
    columns,
    rowSelectionPin = "left",
    pageIndex: pageIndexProp,
    pageSize: pageSizeProp,
    scrollTop: scrollTopProp,
    showFilterRow: showFilterRowProp,
    onGridPaginationChange,
    onScrollTopChange,
    columnVisibility: columnVisibilityProp,
    onColumnVisibilityChange,
    columnOrder: columnOrderProp,
    onColumnOrderChange,
    columnSizing: columnSizingProp,
    onColumnSizingChange,
    columnPinning: columnPinningProp,
    onColumnPinningChange,
    ...rest
  } = props;

  const locked = React.useMemo(() => new Set(lockedColumnKeys), [lockedColumnKeys]);
  const selectableColumns = React.useMemo(
    () => columns.filter((column) => column.IsHidden !== true && column.isHidden !== true),
    [columns],
  );
  const columnKeys = React.useMemo(() => selectableColumns.map((column) => column.key), [selectableColumns]);
  const defaultPinning = React.useMemo<ColumnPinningState>(() => ({
    left: [
      ...(rowSelectionPin === "left" ? ["__select__"] : []),
      ...selectableColumns.filter((column) => column.pin === "left").map((column) => column.key),
    ],
    right: [
      ...(rowSelectionPin === "right" ? ["__select__"] : []),
      ...selectableColumns.filter((column) => column.pin === "right").map((column) => column.key),
    ],
  }), [rowSelectionPin, selectableColumns]);

  const createDefaultState = React.useCallback((): BsGridViewState => ({
    version: VIEW_STATE_VERSION,
    pageIndex: pageIndexProp ?? 0,
    pageSize: pageSizeProp ?? 20,
    scrollTop: scrollTopProp ?? 0,
    showFilterRow: showFilterRowProp ?? false,
    columnVisibility: Object.fromEntries(columnKeys.map((key) => [key, defaultColumnVisibility?.[key] !== false])),
    columnOrder: [...columnKeys],
    columnSizing: {},
    columnPinning: defaultPinning,
  }), [columnKeys, defaultColumnVisibility, defaultPinning, pageIndexProp, pageSizeProp, scrollTopProp, showFilterRowProp]);

  const sanitize = React.useCallback((state: BsGridViewState, defaults: BsGridViewState): BsGridViewState => {
    const keys = new Set(columnKeys);
    const order = state.columnOrder.filter((key) => keys.has(key));
    for (const key of columnKeys) if (!order.includes(key)) order.push(key);
    // Locked columns must stay in their server-defined positions.
    for (const key of columnKeys) {
      if (!locked.has(key)) continue;
      const oldIndex = order.indexOf(key);
      if (oldIndex >= 0) order.splice(oldIndex, 1);
      order.splice(columnKeys.indexOf(key), 0, key);
    }
    const visibility: VisibilityState = {};
    const sizing: ColumnSizingState = {};
    for (const key of columnKeys) {
      visibility[key] = locked.has(key) ? defaults.columnVisibility[key] : (state.columnVisibility[key] ?? defaults.columnVisibility[key]);
      if (!locked.has(key) && typeof state.columnSizing[key] === "number" && Number.isFinite(state.columnSizing[key])) sizing[key] = state.columnSizing[key];
    }
    const pin = (side: "left" | "right") => [
      ...(defaults.columnPinning[side] ?? []).filter((key) => key === "__select__" || locked.has(key)),
      ...(state.columnPinning[side] ?? []).filter((key) => keys.has(key) && !locked.has(key)),
    ].filter((key, index, items) => items.indexOf(key) === index);
    return { ...state, columnOrder: order, columnVisibility: visibility,
      columnSizing: sizing, columnPinning: { left: pin("left"), right: pin("right") } };
  }, [columnKeys, locked]);

  const [viewState, setViewState] = React.useState<BsGridViewState>(() => {
    const defaults = createDefaultState();
    const saved = persistGridState ? safeRead(gridStateKey) : null;
    if (!saved) return defaults;
    return sanitize({
      ...defaults,
      ...saved,
      version: VIEW_STATE_VERSION,
      columnVisibility: { ...defaults.columnVisibility, ...(saved.columnVisibility ?? {}) },
      columnOrder: Array.isArray(saved.columnOrder) && saved.columnOrder.length ? saved.columnOrder : defaults.columnOrder,
      columnSizing: saved.columnSizing ?? {},
      columnPinning: saved.columnPinning ?? defaults.columnPinning,
    }, defaults);
  });

  // Sanitize persisted layout on schema/authority changes before it reaches the grid.
  React.useEffect(() => {
    setViewState((previous) => sanitize(previous, createDefaultState()));
  }, [sanitize, createDefaultState]);

  React.useEffect(() => {
    if (!persistGridState) return;
    const timer = window.setTimeout(() => safeWrite(gridStateKey, viewState), 120);
    return () => window.clearTimeout(timer);
  }, [gridStateKey, persistGridState, viewState]);

  const [columnsOpen, setColumnsOpen] = React.useState(false);
  const chooserRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (!columnsOpen) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (chooserRef.current && !chooserRef.current.contains(event.target as Node)) setColumnsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setColumnsOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [columnsOpen]);

  const updateViewState = React.useCallback(<K extends keyof BsGridViewState,>(key: K, value: BsGridViewState[K]) => {
    setViewState((previous) => ({ ...previous, [key]: value }));
  }, []);

  const handleVisibility: OnChangeFn<VisibilityState> = React.useCallback((updater) => {
    setViewState((previous) => {
      const requested = resolveUpdater(updater, previous.columnVisibility);
      const next = sanitize({ ...previous, columnVisibility: requested }, createDefaultState()).columnVisibility;
      onColumnVisibilityChange?.(next);
      return { ...previous, columnVisibility: next };
    });
  }, [onColumnVisibilityChange, sanitize, createDefaultState]);

  const handleOrder: OnChangeFn<ColumnOrderState> = React.useCallback((updater) => {
    setViewState((previous) => {
      const requested = resolveUpdater(updater, previous.columnOrder);
      const next = sanitize({ ...previous, columnOrder: requested }, createDefaultState()).columnOrder;
      onColumnOrderChange?.(next);
      return { ...previous, columnOrder: next };
    });
  }, [onColumnOrderChange, sanitize, createDefaultState]);

  const handleSizing: OnChangeFn<ColumnSizingState> = React.useCallback((updater) => {
    setViewState((previous) => {
      const requested = resolveUpdater(updater, previous.columnSizing);
      const next = sanitize({ ...previous, columnSizing: requested }, createDefaultState()).columnSizing;
      onColumnSizingChange?.(next);
      return { ...previous, columnSizing: next };
    });
  }, [onColumnSizingChange, sanitize, createDefaultState]);

  const handlePinning: OnChangeFn<ColumnPinningState> = React.useCallback((updater) => {
    setViewState((previous) => {
      const requested = resolveUpdater(updater, previous.columnPinning);
      const next = sanitize({ ...previous, columnPinning: requested }, createDefaultState()).columnPinning;
      onColumnPinningChange?.(next);
      return { ...previous, columnPinning: next };
    });
  }, [onColumnPinningChange, sanitize, createDefaultState]);

  // Child effects may replay in StrictMode. A new callback identity from the
  // parent must not become a new pagination event (or trigger another grid load).
  const paginationListenerRef = React.useRef(onGridPaginationChange);
  paginationListenerRef.current = onGridPaginationChange;
  const lastNotifiedPaginationRef = React.useRef<string | null>(null);
  const handlePagination = React.useCallback((pagination: { pageIndex: number; pageSize: number }) => {
    setViewState((previous) => previous.pageIndex === pagination.pageIndex && previous.pageSize === pagination.pageSize
      ? previous : { ...previous, ...pagination });
    const signature = `${pagination.pageIndex}:${pagination.pageSize}`;
    if (lastNotifiedPaginationRef.current === signature) return;
    lastNotifiedPaginationRef.current = signature;
    paginationListenerRef.current?.(pagination);
  }, []);

  const scrollCommitTimerRef = React.useRef<number | null>(null);
  const latestScrollTopRef = React.useRef(viewState.scrollTop);
  const handleScroll = React.useCallback((scrollTop: number) => {
    latestScrollTopRef.current = scrollTop;
    onScrollTopChange?.(scrollTop);
    if (scrollCommitTimerRef.current != null) window.clearTimeout(scrollCommitTimerRef.current);
    scrollCommitTimerRef.current = window.setTimeout(() => {
      setViewState((previous) => previous.scrollTop === latestScrollTopRef.current
        ? previous
        : { ...previous, scrollTop: latestScrollTopRef.current });
      scrollCommitTimerRef.current = null;
    }, 140);
  }, [onScrollTopChange]);
  React.useEffect(() => () => {
    if (scrollCommitTimerRef.current != null) window.clearTimeout(scrollCommitTimerRef.current);
  }, []);

  const moveColumn = React.useCallback((key: string, delta: -1 | 1) => {
    setViewState((previous) => {
      const order = [...previous.columnOrder];
      const index = order.indexOf(key);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= order.length || locked.has(key) || locked.has(order[target])) return previous;
      [order[index], order[target]] = [order[target], order[index]];
      onColumnOrderChange?.(order);
      return { ...previous, columnOrder: order };
    });
  }, [onColumnOrderChange, locked]);

  const resetLayout = React.useCallback(() => {
    const defaults = createDefaultState();
    setViewState(defaults);
    safeRemove(gridStateKey);
    onColumnVisibilityChange?.(defaults.columnVisibility);
    onColumnOrderChange?.(defaults.columnOrder);
    onColumnSizingChange?.(defaults.columnSizing);
    onColumnPinningChange?.(defaults.columnPinning);
    onGridPaginationChange?.({ pageIndex: defaults.pageIndex, pageSize: defaults.pageSize });
    onScrollTopChange?.(defaults.scrollTop);
  }, [createDefaultState, gridStateKey, onColumnOrderChange, onColumnPinningChange, onColumnSizingChange, onColumnVisibilityChange, onGridPaginationChange, onScrollTopChange]);

  const effectiveVisibility = columnVisibilityProp ?? viewState.columnVisibility;
  const effectiveOrder = columnOrderProp ?? viewState.columnOrder;
  const effectiveSizing = columnSizingProp ?? viewState.columnSizing;
  const effectivePinning = columnPinningProp ?? viewState.columnPinning;

  return (
    <div className="bs-page-grid" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {showGridTools && (
        <div className="bs-page-grid-tools">
          <div className="bs-page-grid-columns" ref={chooserRef}>
            <button type="button" className="bs-page-grid-tool-button" onClick={() => setColumnsOpen((value) => !value)}>
              {uiText("Columns", "Columns")}
            </button>
            {columnsOpen && (
              <div className="bs-page-grid-columns-popover" role="dialog" aria-label={`${gridLabel} columns`}>
                <div className="bs-page-grid-popover-title">{gridLabel} {uiText("Columns", "Columns")}</div>
                {effectiveOrder.map((key, index) => {
                  const column = selectableColumns.find((item) => item.key === key);
                  if (!column) return null;
                  return (
                    <div className="bs-page-grid-column-row" key={key}>
                      <label>
                        <input
                          type="checkbox"
                          checked={effectiveVisibility[key] !== false}
                          disabled={locked.has(key)}
                          onChange={(event) => handleVisibility({ ...effectiveVisibility, [key]: event.target.checked })}
                        />
                        <span>{column.title ?? column.ColumnHeader}{locked.has(key) ? " (locked)" : ""}</span>
                      </label>
                      <span className="bs-page-grid-column-order-actions">
                        <button type="button" title="Move column left" disabled={index === 0 || locked.has(key) || locked.has(effectiveOrder[index - 1])} onClick={() => moveColumn(key, -1)}>↑</button>
                        <button type="button" title="Move column right" disabled={index === effectiveOrder.length - 1 || locked.has(key) || locked.has(effectiveOrder[index + 1])} onClick={() => moveColumn(key, 1)}>↓</button>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <button
            type="button"
            className={`bs-page-grid-tool-button${viewState.showFilterRow ? " is-active" : ""}`}
            aria-pressed={viewState.showFilterRow}
            onClick={() => updateViewState("showFilterRow", !viewState.showFilterRow)}
          >
            Filter Row
          </button>
          <button type="button" className="bs-page-grid-tool-button" onClick={resetLayout}>Reset Grid</button>
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
        <BsTanDataGrid<T>
          {...rest}
          columns={columns}
          rowSelectionPin={rowSelectionPin}
          height={height}
          pageIndex={viewState.pageIndex}
          pageSize={viewState.pageSize}
          scrollTop={viewState.scrollTop}
          showFilterRow={viewState.showFilterRow}
          onGridPaginationChange={handlePagination}
          onScrollTopChange={handleScroll}
          columnVisibility={effectiveVisibility}
          onColumnVisibilityChange={handleVisibility}
          columnOrder={effectiveOrder}
          onColumnOrderChange={handleOrder}
          columnSizing={effectiveSizing}
          onColumnSizingChange={handleSizing}
          columnPinning={effectivePinning}
          onColumnPinningChange={handlePinning}
        />
      </div>
    </div>
  );
}

export default BsPageGrid;
