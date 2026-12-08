import type { BusinessModuleIdentity } from '../../framework/moduleIntegration/crudContracts';
import type { AppModuleDefinition, AppPageDefinition, ModuleContextPolicy } from '../../framework/registry/moduleTypes';
import type { AppWorkspaceDefinition } from '../../framework/registry/workspaceRegistry';
import type { SidebarMenuItem } from './sidebarMenu';

export interface SidebarComposition {
  modules: BusinessModuleIdentity[];
  workspaces: AppWorkspaceDefinition[];
}

/** True only for a destination that WTN can open without a selected record. */
function safeEntryPage(page: AppPageDefinition | undefined): boolean {
  return Boolean(page && !page.disabled && page.access?.view !== false &&
    page.access?.enabled !== false && !page.requiresRecord &&
    (page.kind === 'list' || page.kind === 'custom'));
}

/**
 * Pure composition: no registry mutation, React hooks, route execution or lazy loads.
 * Existing configureModules/configureWorkspaces remain the runtime validators.
 */
export function composeSidebarMenu(
  menu: readonly SidebarMenuItem[],
  additionalModules: readonly BusinessModuleIdentity[] = [],
  additionalWorkspaces: readonly AppWorkspaceDefinition[] = [],
): SidebarComposition {
  const installed = new Map<string | number, { module: BusinessModuleIdentity; order?: number; position: number }>();
  const moduleKeys = new Map<string, BusinessModuleIdentity>();
  const ranks = new Map<number, BusinessModuleIdentity>();
  const workspaces: AppWorkspaceDefinition[] = [];
  const workspaceKeys = new Set<string>();
  let position = 0;

  function addModule(module: BusinessModuleIdentity, order?: number): void {
    if (!module || !('id' in module) || (typeof module.id !== 'number' && typeof module.id !== 'string') ||
      typeof module.key !== 'string' || !module.key.trim()) {
      throw new Error('Sidebar module must have a stable id and key');
    }
    if (order !== undefined && (!Number.isSafeInteger(order) || order < 0)) {
      throw new Error(`Invalid registrationOrder ${String(order)} for module ${module.key}`);
    }
    const idMatch = installed.get(module.id);
    const keyMatch = moduleKeys.get(module.key);
    if ((idMatch && idMatch.module !== module) || (keyMatch && keyMatch !== module)) {
      throw new Error(`Conflicting business module key/ID for ${module.key} (${String(module.id)})`);
    }
    if (order !== undefined) {
      const previous = ranks.get(order);
      if (previous && previous !== module) throw new Error(
        `Duplicate registrationOrder ${order}: ${previous.key} and ${module.key}`);
      if (idMatch && idMatch.order !== undefined && idMatch.order !== order) {
        throw new Error(`Conflicting registrationOrder for module ${module.key}`);
      }
      ranks.set(order, module);
    }
    if (!idMatch) {
      installed.set(module.id, { module, order, position: position++ });
      moduleKeys.set(module.key, module);
    } else if (order !== undefined) {
      idMatch.order = order;
    }
  }

  function ensureNavigable(module: AppModuleDefinition, workspace: string): void {
    if (!module || !Array.isArray(module.children) || module.defaultChildId === undefined) {
      throw new Error(`Sidebar workspace ${workspace} requires a navigable module with children/defaultChildId`);
    }
  }
  function validateEntryPage(root: AppModuleDefinition, workspace: string, pageId?: string | number) {
    const selected = root.children.find(item => item.id === (pageId ?? root.defaultChildId));
    const available = (item: AppPageDefinition) => !item.disabled && item.access?.view !== false && item.access?.enabled !== false;
    // Match WTN's defaultAvailableChild exactly: a disabled default falls back to the
    // FIRST enabled child, even if that child would be unsafe from the Sidebar.
    const effective = pageId === undefined && (!selected || !available(selected))
      ? root.children.find(available) : selected;
    if (!safeEntryPage(effective)) throw new Error(
      `Sidebar workspace ${workspace}: page ${String(pageId ?? root.defaultChildId)} of ${root.key} must be an enabled List/custom page that does not require a record`);
  }

  for (const entry of menu) {
    if (!/^[a-z][a-z0-9-]*$/.test(entry.key)) {
      throw new Error(`Invalid Sidebar workspace key "${entry.key}" (expected lowercase kebab-case)`);
    }
    if (workspaceKeys.has(entry.key)) throw new Error(`Duplicate Sidebar workspace key "${entry.key}"`);
    if (!entry.label?.trim()) throw new Error(`Sidebar workspace ${entry.key} has an empty label`);
    if (!entry.icon || (typeof entry.icon !== 'function' && typeof entry.icon !== 'object')) {
      throw new Error(`Sidebar workspace ${entry.key} requires a Lucide icon`);
    }
    if (entry.iconStrokeWidth !== undefined && (!Number.isFinite(entry.iconStrokeWidth) || entry.iconStrokeWidth <= 0)) {
      throw new Error(`Invalid Sidebar iconStrokeWidth for ${entry.key}`);
    }
    if (entry.tabDisplayMode !== undefined && entry.tabDisplayMode !== 'parent-child' && entry.tabDisplayMode !== 'child-only') {
      throw new Error(`Sidebar workspace ${entry.key}: invalid tabDisplayMode ${String(entry.tabDisplayMode)}`);
    }
    if (entry.tabDisplayMode === 'child-only' && (entry.related?.length ?? 0) > 0) {
      throw new Error(`Sidebar workspace ${entry.key}: child-only requires exactly one parent module`);
    }
    ensureNavigable(entry.module, entry.key);
    if (entry.module.disabled || entry.module.access?.enabled === false || entry.module.access?.view === false) {
      throw new Error(`Sidebar workspace ${entry.key}: root module ${entry.module.key} is inaccessible`);
    }
    if (entry.module.requiresContextPolicy || entry.module.requiredContexts?.length) {
      throw new Error(`Sidebar workspace ${entry.key}: root module ${entry.module.key} requires unavailable parent context`);
    }
    validateEntryPage(entry.module, entry.key, entry.pageId);
    workspaceKeys.add(entry.key);
    addModule(entry.module, entry.registrationOrder);

    const parents = [entry.module.id];
    const requiredContexts: Record<string, readonly string[]> = {};
    const contextPolicies: Record<string, ModuleContextPolicy> = {};
    for (const placement of entry.related ?? []) {
      ensureNavigable(placement.module, entry.key);
      if (parents.includes(placement.module.id)) {
        throw new Error(`Sidebar workspace ${entry.key}: duplicate parent ID ${String(placement.module.id)}`);
      }
      parents.push(placement.module.id);
      addModule(placement.module, placement.registrationOrder);
      if (placement.requiredContexts !== undefined) {
        if (new Set(placement.requiredContexts).size !== placement.requiredContexts.length) {
          throw new Error(`Sidebar workspace ${entry.key}: duplicate required context for parent ${String(placement.module.id)}`);
        }
        requiredContexts[String(placement.module.id)] = [...placement.requiredContexts];
      }
      if (placement.contextPolicy) contextPolicies[String(placement.module.id)] = placement.contextPolicy;
      if (placement.module.requiresContextPolicy && (!placement.contextPolicy || !placement.requiredContexts?.length)) {
        throw new Error(`Sidebar workspace ${entry.key}: related parent ${String(placement.module.id)} requires context and contextPolicy`);
      }
    }
    workspaces.push({
      key: entry.key, label: entry.label, labelKey: entry.labelKey, title: entry.title ?? entry.label,
      icon: entry.icon, color: entry.color ?? 'var(--app-sidebar-icon-color)', parentIds: parents,
      ...(entry.tabDisplayMode ? { tabDisplayMode: entry.tabDisplayMode } : {}),
      ...(Object.keys(requiredContexts).length ? { requiredContexts } : {}),
      ...(Object.keys(contextPolicies).length ? { contextPolicies } : {}),
      sidebar: {
        visible: entry.visible, iconStrokeWidth: entry.iconStrokeWidth,
        entryPageId: entry.pageId,
      },
    });
  }

  for (const module of additionalModules) addModule(module);
  for (const workspace of additionalWorkspaces) {
    if (!/^[a-z][a-z0-9-]*$/.test(workspace.key) || workspaceKeys.has(workspace.key)) {
      throw new Error(`Duplicate or invalid additional workspace key "${workspace.key}"`);
    }
    workspaceKeys.add(workspace.key);
    workspaces.push(workspace); // Retain the full extension metadata and identity.
  }
  const modules = [...installed.values()]
    .sort((a, b) => {
      if (a.order === undefined && b.order === undefined) return a.position - b.position;
      if (a.order === undefined) return 1;
      if (b.order === undefined) return -1;
      return a.order - b.order || a.position - b.position;
    })
    .map(item => item.module);
  return { modules, workspaces };
}
