import type { AppModuleDefinition } from './moduleTypes';
import type { AppWorkspaceDefinition } from './workspaceRegistry';

/** Pure pre-mount projection. Preserve every existing module capability and key order. */
export function projectWorkspaceModules(
  modules: readonly AppModuleDefinition[], workspaces: readonly AppWorkspaceDefinition[],
): AppModuleDefinition[] {
  const owners = new Set(modules.flatMap(module => module.contextKey ? [module.contextKey] : []));
  const projected = new Map(modules.map(module => [module.id, module]));
  const same = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((key, index) => key === b[index]);
  for (const workspace of workspaces) {
    if (!/^[a-z][a-z0-9-]*$/.test(workspace.key)) throw Error('Invalid workspace key');
    if (new Set(workspace.parentIds).size !== workspace.parentIds.length) throw Error('Duplicate workspace parent');
    for (const id of workspace.parentIds) {
      if (!projected.has(id)) throw Error(`Unregistered workspace parent: ${id}`);
    }
    const keys = new Set([
      ...Object.keys(workspace.requiredContexts ?? {}), ...Object.keys(workspace.contextPolicies ?? {}),
    ]);
    for (const key of keys) {
      const matches = modules.filter(module => String(module.id) === key);
      if (matches.length !== 1 || !workspace.parentIds.includes(matches[0].id))
        throw Error(`Unknown, ambiguous or excluded context-policy parent: ${key}`);
      const module = projected.get(matches[0].id)!;
      const required = workspace.requiredContexts?.[key];
      if (required !== undefined) {
        if (new Set(required).size !== required.length || required.some(id => !owners.has(id)))
          throw Error(`Unknown or duplicate required context for parent ${key}`);
        const legacy = module.requiredContextsByWorkspace?.[workspace.key];
        if (legacy && !same(legacy, required)) throw Error(`Conflicting workspace requirements for parent ${key}`);
        const intrinsic = module.requiredContexts ?? [];
        if (!same(required.filter(id => intrinsic.includes(id)), intrinsic))
          throw Error(`Cannot remove or reorder intrinsic requirements for parent ${key}`);
        projected.set(module.id, { ...module, requiredContextsByWorkspace: {
          ...module.requiredContextsByWorkspace, [workspace.key]: [...required],
        } });
      }
      const policy = workspace.contextPolicies?.[key];
      if (policy && typeof policy.queryContextIds !== 'function') throw Error(`Invalid context policy for parent ${key}`);
    }
    for (const id of workspace.parentIds) {
      const module = projected.get(id)!;
      if (module.requiresContextPolicy && !workspace.contextPolicies?.[String(id)])
        throw Error(`Workspace ${workspace.key} requires a context policy for parent ${id}`);
      if (module.requiresContextPolicy && !(module.requiredContextsByWorkspace?.[workspace.key] ?? module.requiredContexts ?? []).length)
        throw Error(`Workspace ${workspace.key} requires declared parent context for parent ${id}`);
    }
  }
  return modules.map(module => projected.get(module.id)!);
}
