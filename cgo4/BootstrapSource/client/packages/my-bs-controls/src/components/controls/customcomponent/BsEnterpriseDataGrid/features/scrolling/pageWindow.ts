import { mergeUniqueRows } from './scrolling';
/** Pure bounded window math; selection IDs are deliberately not part of this data structure. */
export interface PagedWindow<T extends { id?: string | number }> {
  rows: T[];
  firstPage: number;
  nextPage: number;
}
export function appendPagedWindow<T extends { id?: string | number }>(old: PagedWindow<T>, received: T[], loadedPage: number, pageSize: number, maxPages: number, getRowKey?: (row: T) => string | number): PagedWindow<T> {
  let rows = mergeUniqueRows(old.rows, received, getRowKey);
  let firstPage = old.firstPage;
  const limit = Math.max(2, maxPages) * pageSize;
  while (rows.length > limit) { rows = rows.slice(pageSize); firstPage += 1; }
  return { rows, firstPage, nextPage: loadedPage + 1 };
}
export function prependPagedWindow<T extends { id?: string | number }>(old: PagedWindow<T>, received: T[], loadedPage: number, pageSize: number, maxPages: number, getRowKey?: (row: T) => string | number): PagedWindow<T> {
  let rows = mergeUniqueRows(received, old.rows, getRowKey);
  let nextPage = old.nextPage;
  const limit = Math.max(2, maxPages) * pageSize;
  while (rows.length > limit) { rows = rows.slice(0, -pageSize); nextPage -= 1; }
  return { rows, firstPage: loadedPage, nextPage };
}
