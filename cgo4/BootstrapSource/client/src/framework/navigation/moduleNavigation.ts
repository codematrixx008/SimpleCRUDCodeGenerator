import { workspaceByKey, workspaceIncludesParent, workspaceModules } from '../registry/workspaceRegistry';
import { parentById, resolveAppTab } from '../registry/moduleRegistry';
import { appNavigationTarget, type AppNavigationState } from './appNavigation';
import { type BsTabId } from 'my-bs-controls';
import { appContextRelations } from '../data/context/appContextRelations';
import { replaceContextRecord } from './dependentTabAvailability';
import { moduleAcceptedContextKeys } from '../registry/moduleTypes';

/** A destination uses its own entity ID. Ancestors cross modules only when explicitly accepted. */
export function moduleNavigationTarget(
  current: AppNavigationState,
  workspace: string,
  parentId: BsTabId,
  childId?: BsTabId,
  recordId?: string | null,
  sourceContextIds?: Readonly<Record<string, string>>,
  targetContextIds?: Readonly<Record<string, string>>,
): AppNavigationState | null {
  const view = workspaceByKey(workspace);
  if (!view || (view.parentIds.length && !workspaceIncludesParent(workspace, parentId))) return null;
  const target = appNavigationTarget(workspace, parentId, childId, recordId ?? null);
  if (!target) return null;
  const selected = resolveAppTab(target.parentId, target.childId)!;
  const origin = parentById(current.parentId);
  const targetModule = selected.parent;
  // Explicit destination context is distinct from inherited context in the source workspace.
  let ancestors: Record<string, string> = { ...(targetContextIds ?? (current.workspace === workspace
    ? sourceContextIds ?? current.contextIds
    : {})) };
  // Legacy callers still inherit the active Detail record. Parent-tab clicks pass
  // already-resolved contexts instead, so a blank form cannot restore an old record.
  if (targetContextIds === undefined && sourceContextIds === undefined && current.workspace === workspace && origin?.contextKey && current.recordId) {
    ancestors[origin.contextKey] = current.recordId;
  }
  const ownId = targetModule.contextKey ? ancestors[targetModule.contextKey] : undefined;
  target.recordId = (selected.leaf.requiresRecord || selected.leaf.allowsCreate)
    ? recordId !== undefined
      ? recordId
      : ((current.parentId === target.parentId ? current.recordId : null) ?? ownId ?? null)
    : null;
  // A saved Detail and a blank Create can share the same leaf. Resolve the ID first.
  if (targetModule.contextKey && (target.recordId || selected.leaf.allowsCreate)) {
    ancestors = replaceContextRecord(ancestors, targetModule.contextKey, target.recordId,
      workspaceModules(workspace), workspace, appContextRelations());
  }
  const accepted = moduleAcceptedContextKeys(targetModule, workspace);
  target.contextIds = Object.fromEntries(
    Object.entries(ancestors).filter(([key]) => accepted.has(key)),
  );
  return target;
}
