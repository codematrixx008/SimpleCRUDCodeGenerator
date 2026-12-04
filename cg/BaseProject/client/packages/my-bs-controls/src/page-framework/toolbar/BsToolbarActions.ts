/** Composes shell/module actions with a leaf's registered actions.
 * A leaf overrides the matching ID without duplicating the toolbar button. */
export interface BsToolbarCommand {
  id: string | number;
  onClick: () => void;
  disabled?: boolean;
  visible?: boolean;
}

export function composeBsToolbarActions<T extends BsToolbarCommand>(
  moduleActions: readonly T[],
  pageActions: readonly T[],
  canExecute: (action: T) => boolean = () => true,
): T[] {
  const pageIds = new Set(pageActions.map(action => action.id));
  const merged = [...moduleActions.filter(action => !pageIds.has(action.id)), ...pageActions];
  const seen = new Set<string | number>();
  return merged.filter(action => {
    if (seen.has(action.id)) return false;
    seen.add(action.id);
    return action.visible !== false;
  }).map(action => canExecute(action) ? action : { ...action, disabled: true });
}
