import type { BsGridViewportState } from '../../core/types';

/** View identity includes the actual query, not a request callback, cache hit or reload token. */
export function viewportQueryKey(scope: string, mode: string, page: number, pageSize: number, sort: unknown, filters: unknown, search: string, criteria?: unknown, batchSize?: number) {
  return JSON.stringify([scope, mode, page, pageSize, sort, filters, search, criteria, batchSize]);
}
export function matchingViewport(view: BsGridViewportState | undefined, queryKey: string) {
  return view?.queryKey === queryKey ? view : undefined;
}
export function viewportPage(view: BsGridViewportState | undefined, pageSize: number) {
  return Math.max(0, Math.floor((view?.anchorRowIndex ?? 0) / Math.max(1, pageSize)));
}
export function lastValidPage(totalCount: number, pageSize: number) {
  return Math.max(0, Math.ceil(totalCount / Math.max(1, pageSize)) - 1);
}
/** Prefer a stable identity inside the fetched window; fall back to nearest valid index.
 * No unbounded scan, RowId lookup endpoint, or new authorization path. */
export function viewportAnchorIndex<T>(view: BsGridViewportState, rows: T[], firstIndex: number, key: (row: T) => string) {
  const found = view.anchorRowId === undefined ? -1 : rows.findIndex(row => key(row) === view.anchorRowId);
  if (found >= 0) return found;
  return Math.max(0, Math.min(rows.length - 1, (view.anchorRowIndex ?? firstIndex) - firstIndex));
}
export function sameViewport(a: BsGridViewportState | undefined, b: BsGridViewportState) {
  return !!a && a.queryKey === b.queryKey && a.scrollTop === b.scrollTop && a.scrollLeft === b.scrollLeft &&
    a.anchorRowId === b.anchorRowId && a.anchorRowIndex === b.anchorRowIndex && a.anchorOffset === b.anchorOffset;
}
export function viewportHeaderBottom(element: HTMLElement) {
  const top = element.getBoundingClientRect().top;
  return Math.max(top, element.querySelector('thead th')?.getBoundingClientRect().bottom ?? top);
}
/** Actual rendered first visible row (works for variable-height wrapped rows). */
export function captureViewport(element: HTMLElement, queryKey: string): BsGridViewportState {
  const top = viewportHeaderBottom(element);
  const bottom = element.getBoundingClientRect().bottom;
  const row = Array.from(element.querySelectorAll<HTMLTableRowElement>('tbody tr[data-grid-index]'))
    .find(item => { const rect = item.getBoundingClientRect(); return rect.bottom > top && rect.top < bottom; });
  return { queryKey, scrollTop: element.scrollTop, scrollLeft: element.scrollLeft,
    ...(row ? { anchorRowId: row.dataset.gridRowId, anchorRowIndex: Number(row.dataset.gridIndex),
      anchorOffset: row.getBoundingClientRect().top - top } : {}) };
}

/** Correct the estimated virtual position using the actual rendered row. */
export function anchoredScrollTop(element: HTMLElement, row: HTMLElement, offset: number) {
  return element.scrollTop + row.getBoundingClientRect().top - viewportHeaderBottom(element) - offset;
}
