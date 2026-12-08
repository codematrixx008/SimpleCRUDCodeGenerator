import type { AppNavigationState } from '../../../navigation/appNavigation';
import { moduleNavigationTarget } from '../../../navigation/moduleNavigation';
import { moduleQueryScope } from '../../../registry/moduleQueryScope';
import { resolveModuleContext, type AppModuleDefinition } from '../../../registry/moduleTypes';
import { appWorkspaces, workspaceContextPolicy, workspaceModules } from '../../../registry/workspaceRegistry';
import type { TopSearchDefinition } from '../../../registry/topSearchDefinition';

export interface TopSearchTarget {
  key: string;
  label: string;
  module: AppModuleDefinition;
  list: AppNavigationState;
  definition: TopSearchDefinition;
  queryContextIds: Record<string, string>;
}

export function topSearchTargetKey(location: AppNavigationState) {
  return JSON.stringify([location.workspace, location.parentId, location.childId]);
}

export function topSearchTargets(current: AppNavigationState): TopSearchTarget[] {
  const targets: TopSearchTarget[] = [];
  for (const workspace of appWorkspaces) {
    for (const module of workspaceModules(workspace.key)) {
      for (const leaf of module.children) {
        if (leaf.kind !== 'list' || leaf.requiresRecord || !leaf.topSearch) continue;
        const list = moduleNavigationTarget(current, workspace.key, module.id, leaf.id, null);
        if (!list) continue;
        const policy = workspaceContextPolicy(workspace.key, module.id);
        const context = resolveModuleContext(module, workspace.key, list.contextIds, policy);
        const { error, queryContextIds } = moduleQueryScope(context);
        if (error) continue;
        targets.push({
          key: topSearchTargetKey(list),
          label: module.label,
          module,
          list,
          definition: leaf.topSearch,
          queryContextIds: queryContextIds ?? Object.fromEntries(
            context.requiredKeys.map(key => [key, context.contextIds[key]]),
          ),
        });
      }
    }
  }
  return targets.map(target => {
    if (targets.filter(candidate => candidate.label === target.label).length === 1) return target;
    const workspace = appWorkspaces.find(item => item.key === target.list.workspace)!;
    const leaf = target.module.children.find(item => item.id === target.list.childId)!;
    return { ...target, label: `${target.label} · ${workspace.label} · ${leaf.label}` };
  });
}
