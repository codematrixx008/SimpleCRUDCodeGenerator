/** Reusable transport contracts. UI grid remains the canonical owner of its richer filter model. */
export type BsGridId = string | number;
export interface BsPagedResult<T> {
  rows: T[];
  totalCount: number;
  hasMore: boolean;
  page?: number;
  pageSize?: number;
}
export interface BsPageInput { page: number; pageSize: number }
export interface BsGridScope {
  scopeKey: string;
  /** Root/parent IDs are never user-clearable grid filters. */
  contextIds: Readonly<Record<string, string>>;
}
export function bsAssertPage(input: BsPageInput, maxSize = 250): BsPageInput {
  if (!Number.isInteger(input.page) || input.page < 0 || !Number.isInteger(input.pageSize) ||
      input.pageSize < 1 || input.pageSize > maxSize)
    throw new RangeError(`page must be >= 0 and pageSize must be 1..${maxSize}`);
  return input;
}
/** Backend adapters must consciously translate any 1-based Reference payloads. */
export function bsToOneBasedPage(zeroBasedPage: number): number {
  if (!Number.isInteger(zeroBasedPage) || zeroBasedPage < 0) throw new RangeError('Invalid page');
  return zeroBasedPage + 1;
}
export function bsToZeroBasedPage(oneBasedPage: number): number {
  if (!Number.isInteger(oneBasedPage) || oneBasedPage < 1) throw new RangeError('Invalid page');
  return oneBasedPage - 1;
}
export function bsAssertPagedResult<T extends { id: BsGridId }>(payload: BsPagedResult<T>,
  page: number, pageSize: number): BsPagedResult<T> {
  bsAssertPage({page,pageSize});
  if (!payload || !Array.isArray(payload.rows) || !Number.isInteger(payload.totalCount) ||
      payload.totalCount < 0 || typeof payload.hasMore !== 'boolean' || payload.rows.length > pageSize ||
      payload.rows.some(row => !row || (typeof row.id !== 'string' && typeof row.id !== 'number')))
    throw new Error('Invalid paginated Grid API response');
  if (new Set(payload.rows.map(row=>String(row.id))).size !== payload.rows.length)
    throw new Error('Grid page contains duplicate stable record IDs');
  return payload;
}
