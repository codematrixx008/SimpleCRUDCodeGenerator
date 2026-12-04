/** Group-scoped refresh for the existing AppChoicesProvider only. No new provider or manager. */
export async function readChoiceGroup<T>(group: number, fetchPage: (group: number, page: number, signal: AbortSignal) => Promise<{ rows: T[]; hasMore: boolean }>, signal: AbortSignal): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < 400; page++) {
    signal.throwIfAborted();
    const next = await fetchPage(group, page, signal);
    signal.throwIfAborted();
    rows.push(...next.rows);
    if (!next.hasMore) return rows;
    if (!next.rows.length) throw Error('Choice group paging did not advance.');
  }
  throw Error('Choice group exceeded the safe paging bound.');
}
export function replaceChoiceGroup<T extends { groupId: number; id: string | number }>(old: readonly T[], group: number, incoming: readonly T[]): T[] {
  if (incoming.some(row => row.groupId !== group)) throw Error('Unexpected group in choice refresh.');
  const ids = new Set(incoming.map(row => row.id));
  if (ids.size !== incoming.length) throw Error('Duplicate choice identity in group refresh.');
  return [...old.filter(row => row.groupId !== group && !ids.has(row.id)), ...incoming];
}

/** Full reads preserve group revisions that advanced after the full read began.
 * Merge in one operation so a moved choice cannot be present in two groups. */
export function mergeChoiceSnapshot<T extends { groupId: number; id: string }>(incoming: readonly T[], current: readonly T[], starting: ReadonlyMap<number, number>, latest: ReadonlyMap<number, number>): T[] {
  if (new Set(incoming.map(row => row.id)).size !== incoming.length) throw Error('Duplicate choice identity in catalog refresh.');
  const preserve = new Set([...latest].filter(([key, version]) => starting.get(key) !== version).map(([key]) => key));
  const retained = current.filter(row => preserve.has(row.groupId));
  const retainedIds = new Set(retained.map(row => row.id));
  return [...incoming.filter(row => !preserve.has(row.groupId) && !retainedIds.has(row.id)), ...retained];
}

/** Join equivalent reads; a committed write during a read requires one new generation. */
export interface ChoiceGroupRead { controller: AbortController; generation: number; promise: Promise<void> }
export function joinChoiceGroupRead(reads: Map<number, ChoiceGroupRead>, group: number, committed: boolean,
  run: (signal: AbortSignal, isCurrent: () => boolean) => Promise<void>): Promise<void> {
  const existing = reads.get(group);
  if (existing) { if (committed) existing.generation++; return existing.promise; }
  const entry: ChoiceGroupRead = { controller: new AbortController(), generation: 0, promise: Promise.resolve() };
  reads.set(group, entry);
  entry.promise = Promise.resolve().then(async () => {
    while (!entry.controller.signal.aborted && reads.get(group) === entry) {
      const generation = entry.generation;
      const isCurrent = () => !entry.controller.signal.aborted && reads.get(group) === entry && generation === entry.generation;
      try { await run(entry.controller.signal, isCurrent); }
      catch (error) { if (isCurrent()) { reads.delete(group); throw error; } }
      if (isCurrent()) { reads.delete(group); break; }
    }
  }).finally(() => { if (reads.get(group) === entry) reads.delete(group); });
  return entry.promise;
}
