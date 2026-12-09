/** Pure scrolling and cross-page selection primitives. */
export function virtualWindow(total: number, scrollTop: number, viewportHeight: number, rowHeight: number, overscan = 8) {
  const height = Math.max(1, rowHeight);
  const start = Math.max(0, Math.min(total, Math.floor(Math.max(0, scrollTop) / height) - overscan));
  const end = Math.min(total, Math.max(start, Math.ceil((Math.max(0, scrollTop) + Math.max(1, viewportHeight)) / height) + overscan));
  return { start, end, before: start * height, after: (total - end) * height };
}
export function nearEnd(scrollTop: number, viewportHeight: number, scrollHeight: number, threshold = 180) {
  return scrollHeight - Math.max(0, scrollTop) - viewportHeight <= threshold;
}
export function hasMoreRows(received: number, page: number, pageSize: number, totalCount?: number, explicit?: boolean) {
  if (typeof explicit === 'boolean') return explicit;
  if (totalCount != null) return (page + 1) * pageSize < totalCount;
  return received === pageSize;
}
export function mergeUniqueRows<T extends {id?: string | number}>(oldRows: T[], nextRows: T[], getRowKey?: (row: T) => string | number): T[] {
  const keyOf = (row: T) => {
    const key = getRowKey ? getRowKey(row) : row.id;
    if (key === undefined || key === null || key === '') throw Error('Infinite rows require an id or stable getRowKey.');
    return String(key);
  };
  const result = oldRows.slice();
  const seen = new Map(result.map((row,index) => [keyOf(row),index]));
  for (const row of nextRows) { const id = keyOf(row); const at = seen.get(id); if (at === undefined) { seen.set(id,result.length); result.push(row); } else result[at] = row; }
  return result;
}
export function toggleSelection(ids: string[], id: string): string[] { return ids.includes(id) ? ids.filter(x => x !== id) : [...ids,id]; }
export function toggleSelectionBatch(ids: string[], pageIds: string[]): string[] {
  const next = new Set(ids);
  if (pageIds.length && pageIds.every(id => next.has(id))) pageIds.forEach(id => next.delete(id));
  else pageIds.forEach(id => next.add(id));
  return [...next];
}
