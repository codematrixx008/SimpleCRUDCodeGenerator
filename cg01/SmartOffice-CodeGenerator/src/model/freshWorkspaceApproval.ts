import type { WorkspaceChangeSet, WorkspaceResolution } from '../models/generation/Workspace';
export const actionable = (status: string) => status !== 'Unchanged' && status !== 'PreserveDeveloperChange';
export const requiresExplicit = (status: string) => ['Untracked', 'Conflict', 'DeletedExternally', 'Merge'].includes(status);
export function selectionReady(view: WorkspaceChangeSet | null | undefined, selected: readonly string[], choices: Readonly<Record<string, WorkspaceResolution['choice']>>): boolean {
  if (!view || !selected.length || new Set(selected).size !== selected.length || view.diagnostics.some(d => d.severity === 'error' && (!d.groupId || view.scope !== 'Project' || view.changes.some(c => selected.includes(c.changeId) && c.groupId === d.groupId)))) return false;
  const ids = new Set(selected);
  return selected.every(id => {
    const change = view.changes.find(c => c.changeId === id);
    if (!change || !actionable(change.status) || (change.operation === 'Retire' && (change.status !== 'Retire')) || (change.requiredChangeIds ?? []).some(dep => !ids.has(dep))) return false;
    const choice = choices[id] ?? 'Automatic';
    if (choice === 'KeepCurrent' || choice === 'ReviewedMerge') return false;
    if (change.status === 'Merge') return choice === 'UseMerged' || choice === 'AcceptGenerated';
    if (requiresExplicit(change.status)) return choice === 'AcceptGenerated';
    return choice === 'Automatic' || choice === 'AcceptGenerated';
  });
}

// Selection follows retained server-issued dependencies; filtering is never scope.
export function selectProjectChange(view: WorkspaceChangeSet, selected: readonly string[], id: string, checked: boolean): string[] {
  const byId = new Map(view.changes.map(c => [c.changeId, c]));
  const result = new Set(selected.filter(x => byId.has(x)));
  const changed = byId.get(id);
  if (!changed || !actionable(changed.status)) return [...result];
  if (checked) {
    const pending = [id]; const seen = new Set<string>();
    while (pending.length) {
      const next = pending.pop()!; if (seen.has(next)) continue; seen.add(next);
      const c = byId.get(next); if (!c || !actionable(c.status)) continue;
      result.add(next); pending.push(...(c.requiredChangeIds ?? []));
    }
  } else {
    result.delete(id);
    // Removing one required member also removes all dependent selected members.
    let removed = true;
    while (removed) {
      removed = false;
      for (const x of result) if ((byId.get(x)?.requiredChangeIds ?? []).some(d => !result.has(d))) { result.delete(x); removed = true; }
    }
  }
  return [...result];
}
export function selectEligibleProjectChanges(view: WorkspaceChangeSet): string[] {
  if (view.diagnostics.some(d => d.severity === 'error' && !d.groupId)) return [];
  const blocked = new Set(view.diagnostics.filter(d => d.severity === 'error').map(d => d.groupId));
  const allowed = new Set(view.changes.filter(c => actionable(c.status) && !c.relativePath.startsWith('database/Review/GeneratedMetadata/') && !blocked.has(c.groupId)).map(c=>c.changeId));
  let removed = true;
  while (removed) { removed = false; for (const c of view.changes) if (allowed.has(c.changeId) && (c.requiredChangeIds ?? []).some(id => !allowed.has(id))) { allowed.delete(c.changeId); removed = true; } }
  return [...allowed];
}
