import type { WorkspaceChangeSet, WorkspaceResolution } from '../models/generation/Workspace';
export const actionable = (status: string) => status !== 'Unchanged' && status !== 'PreserveDeveloperChange';
export const requiresExplicit = (status: string) => ['Untracked', 'Conflict', 'DeletedExternally', 'Merge'].includes(status);
export function selectionReady(view: WorkspaceChangeSet | null | undefined, selected: readonly string[], choices: Readonly<Record<string, WorkspaceResolution['choice']>>): boolean {
  if (!view || !selected.length || new Set(selected).size !== selected.length || view.diagnostics.some(d => d.severity === 'error')) return false;
  const ids = new Set(selected);
  return selected.every(id => {
    const change = view.changes.find(c => c.changeId === id);
    if (!change || !actionable(change.status) || (change.operation === 'Retire' && (change.status !== 'Retire' || !change.requiredChangeIds?.length)) || (change.requiredChangeIds ?? []).some(dep => !ids.has(dep))) return false;
    const choice = choices[id] ?? 'Automatic';
    if (choice === 'KeepCurrent' || choice === 'ReviewedMerge') return false;
    if (change.status === 'Merge') return choice === 'UseMerged' || choice === 'AcceptGenerated';
    if (requiresExplicit(change.status)) return choice === 'AcceptGenerated';
    return choice === 'Automatic' || choice === 'AcceptGenerated';
  });
}
