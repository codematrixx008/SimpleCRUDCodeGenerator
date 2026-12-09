/** Presentation policy only: registration is the maximum supported action set. */
export interface ToolbarVisibilityOverride { actionId: number; isVisible: boolean }

export function parseToolbarOverrides(data: unknown, childTabId: number, sectionId?: string): ToolbarVisibilityOverride[] {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid toolbar response');
  const response = data as Record<string, unknown>;
  if (response.childTabId !== childTabId || (sectionId !== undefined && response.sectionId !== sectionId) || !Array.isArray(response.overrides))
    throw Error('Invalid toolbar response scope or overrides');
  const seen = new Set<number>();
  return response.overrides.map((row: unknown) => {
    if (row === null || typeof row !== 'object') throw Error('Invalid toolbar override');
    const { actionId, isVisible } = row as Record<string, unknown>;
    if (typeof actionId !== 'number' || !Number.isSafeInteger(actionId) || actionId <= 0 || actionId > 2147483647 || typeof isVisible !== 'boolean' || seen.has(actionId))
      throw Error('Invalid or duplicate toolbar override');
    seen.add(actionId);
    return { actionId, isVisible };
  });
}

export function applyToolbarOverrides(registered: readonly number[] | undefined, overrides: readonly ToolbarVisibilityOverride[]): readonly number[] | undefined {
  if (registered === undefined) return undefined;
  const hidden = new Set(overrides.filter(row => !row.isVisible).map(row => row.actionId));
  return registered.filter(id => !hidden.has(id));
}

/** Custom handler IDs remain unchanged. A module declares its numeric override identity. */
export function filterRegisteredCustomActions<T extends { id: string | number }>(actions: readonly T[], registered: Readonly<Record<string, number>>, effective: readonly number[] | undefined): T[] {
  return actions.filter(action => effective === undefined || (typeof action.id === 'number' ? effective.includes(action.id) : Object.hasOwn(registered, action.id) && effective.includes(registered[action.id])));
}

/** Registry validation keeps accidental duplicate and invalid identities out of the UI policy. */
export function validateToolbarRegistration(ids: readonly number[] | undefined, aliases?: Readonly<Record<string, number>>): void {
  if (ids === undefined) {
    if (aliases && Object.keys(aliases).length) throw Error('Custom toolbar IDs require a registered scope');
    return;
  }
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0 || id > 2147483647) || new Set(ids).size !== ids.length)
    throw Error('Invalid or duplicate registered toolbar ID');
  const custom = Object.values(aliases ?? {});
  if (custom.some(id => id < 10000 || !ids.includes(id)) || new Set(custom).size !== custom.length)
    throw Error('Invalid or duplicate custom toolbar ID');
}
