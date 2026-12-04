/** A numeric owner is usable only when the supplied persisted record agrees with it. */
export function savedNumericOwnerId(routeId?: string, persistedId?: number): string | undefined {
  return routeId !== undefined && persistedId !== undefined &&
    /^[1-9]\d*$/.test(routeId) && Number(routeId) <= 2147483647 &&
    routeId === String(persistedId) ? routeId : undefined;
}

/** Preserve the registered/default order or an explicit valid user preference.
 * Identity/hidden fields may never become columns merely because a preference is stale.
 */
export function unavailableGridColumnIds(
  defaults: readonly number[], preferred: readonly number[] | undefined, selectable: ReadonlySet<number>,
): number[] {
  const valid = (ids: readonly number[]) => [...new Set(ids.filter(id => selectable.has(id)))];
  const saved = preferred ? valid(preferred) : [];
  return saved.length ? saved : valid(defaults);
}
