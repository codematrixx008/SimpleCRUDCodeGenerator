import type { ComponentType } from 'react';
import type { BsTabId } from '../../navigation';
import { createBsModuleRegistry, createBsPageLoader } from '../../modules';

/** Navigable leaf: the feature still owns its business-specific API, form and page. */
export interface BsPageDefinition {
  id: BsTabId;
  label: string;
  componentId: string;
  kind: 'list' | 'details' | 'custom';
  load: () => Promise<{ default: ComponentType }>;
}
export interface BsPageModuleDefinition<TPage extends BsPageDefinition = BsPageDefinition> {
  id: BsTabId;
  label: string;
  defaultChildId: BsTabId;
  children: TPage[];
}
export function defineBsModule<T extends BsPageModuleDefinition>(module: T): T { return module; }
/** Registry adapter: one validation, one lazy-loader; no second parallel navigation store. */
export function createBsPageRegistry<T extends BsPageModuleDefinition>(modules: readonly T[]) {
  createBsModuleRegistry(modules);
  const loader = createBsPageLoader<{ default: ComponentType }>(modules);
  const byComponentId = new Map<string, { module: T; page: T['children'][number] }>();
  for (const module of modules) for (const page of module.children) {
    if (byComponentId.has(page.componentId)) throw new Error(`Duplicate page component ID: ${page.componentId}`);
    byComponentId.set(page.componentId, { module, page });
  }
  return {
    modules,
    findByComponentId: (id: string) => byComponentId.get(id),
    preload: (id: string) => {
      const entry = byComponentId.get(id);
      if (!entry) return Promise.reject(new Error(`Unknown page: ${id}`));
      return loader.load(entry.module.id, entry.page.id);
    },
  };
}
