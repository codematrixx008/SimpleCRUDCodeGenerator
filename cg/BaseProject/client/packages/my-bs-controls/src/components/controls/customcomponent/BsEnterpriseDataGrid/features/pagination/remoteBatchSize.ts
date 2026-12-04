/** All is a UI sentinel, not a server page size. Keep remote reads bounded. */
export function remoteBatchSize(pageSize: number, pageSizeOptions?: readonly number[]): number {
  if (pageSize > 0) return Math.min(250, pageSize);

  const configuredSizes = (pageSizeOptions ?? []).filter(size => Number.isInteger(size) && size > 0);
  const configuredMaximum = configuredSizes.length ? Math.max(...configuredSizes) : 100;
  return Math.min(100, configuredMaximum);
}
