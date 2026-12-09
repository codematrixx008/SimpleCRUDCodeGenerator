/** Neutral module/page loading contracts. No router, store, HTTP or app model is imported. */
export type BsModuleId = string | number;
export interface BsModulePage<T> {
  id: BsModuleId;
  componentId: string;
  load: () => Promise<T>;
}
export interface BsModuleDefinition<T> {
  id: BsModuleId;
  defaultChildId: BsModuleId;
  children: readonly BsModulePage<T>[];
}
const key = (moduleId: BsModuleId, pageId: BsModuleId) => JSON.stringify([moduleId, pageId]);
export function createBsModuleRegistry<T, M extends BsModuleDefinition<T>>(modules: readonly M[]) {
  const byId = new Map<BsModuleId, M>();
  const pages = new Map<string, BsModulePage<T>>();
  const components = new Set<string>();
  for (const module of modules) {
    if (byId.has(module.id)) throw new Error(`Duplicate module ID: ${module.id}`);
    byId.set(module.id, module);
    for (const page of module.children) {
      const id = key(module.id, page.id);
      if (pages.has(id) || components.has(page.componentId))
        throw new Error(`Duplicate page identity: ${page.componentId}`);
      if (typeof page.load !== 'function')
        throw new Error(`Missing page loader: ${page.componentId}`);
      pages.set(id, page);
      components.add(page.componentId);
    }
    if (!pages.has(key(module.id, module.defaultChildId)))
      throw new Error(`Unknown default page in module: ${module.id}`);
  }
  return {
    modules,
    getModule: (id: BsModuleId) => byId.get(id),
    getPage: (moduleId: BsModuleId, pageId: BsModuleId) => pages.get(key(moduleId, pageId)),
  };
}
/** Retry failures, coalesce concurrent loads, and never invoke unopened leaves. */
export function createBsPageLoader<T>(modules: readonly BsModuleDefinition<T>[]) {
  const registry = createBsModuleRegistry<T, BsModuleDefinition<T>>(modules);
  const pending = new Map<string, Promise<T>>();
  return {
    load(moduleId: BsModuleId, pageId: BsModuleId): Promise<T> {
      const page = registry.getPage(moduleId, pageId);
      if (!page) return Promise.reject(new Error(`Unknown module/page: ${moduleId}/${pageId}`));
      const id = key(moduleId, pageId);
      let task = pending.get(id);
      if (!task) {
        task = Promise.resolve()
          .then(() => page.load())
          .catch((error) => {
            pending.delete(id);
            throw error;
          });
        pending.set(id, task);
      }
      return task;
    },
  };
}

/** Portable destination identity for a host's data adapter; no authentication or transport is implied. */
export interface BsModuleLocation {
  moduleId: BsModuleId;
  pageId: BsModuleId;
  recordId: string | number | null;
  contextIds: Readonly<Record<string, string | number>>;
  scopeKey: string;
}

export * from './BsBusinessModule';
