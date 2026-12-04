/** IDs are supplied in the exact filtered/sorted order used by the List. */
export function adjacentRecord(ids: readonly string[], currentId: string | null, direction: -1 | 1): string | null {
  if (!currentId) return null;
  const index = ids.indexOf(currentId);
  return index < 0 ? null : ids[index + direction] ?? null;
}
