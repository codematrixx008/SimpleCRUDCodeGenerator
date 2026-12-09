import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { createBsPageRegistry } from 'my-bs-controls';
import { registeredModules } from './moduleRegistry';

/** Optional modules can register before bootstrap, without editing this page loader.
 * Refresh the registry only when registration changes; keep stable lazy components. */
export const entityPages = registeredModules.flatMap(module =>
  module.children.map(page => ({
    ...page, moduleId: module.id, kind: page.kind === 'details' ? 'detail' : page.kind,
  })),
);
let loader = createBsPageRegistry(registeredModules);
let registrySize = registeredModules.length;
const components = new Map<string, LazyExoticComponent<ComponentType>>();

function currentRegistry() {
  if (registeredModules.length !== registrySize) {
    loader = createBsPageRegistry(registeredModules);
    registrySize = registeredModules.length;
    entityPages.splice(0, entityPages.length, ...registeredModules.flatMap(module =>
      module.children.map(page => ({
        ...page, moduleId: module.id, kind: page.kind === 'details' ? 'detail' as const : page.kind,
      })),
    ));
  }
  return loader;
}

export function preloadEntityPage(componentId: string) {
  const registry = currentRegistry();
  return registry.findByComponentId(componentId)
    ? registry.preload(componentId).catch(error => {
        components.delete(componentId);
        throw error;
      })
    : Promise.reject(new Error(`Unknown page: ${componentId}`));
}
export function getEntityPage(componentId: string) {
  currentRegistry();
  let component = components.get(componentId);
  if (!component) {
    component = lazy(() => preloadEntityPage(componentId));
    components.set(componentId, component);
  }
  return component;
}

/** Recreate only a failed leaf wrapper; successful/unopened leaves stay cached/lazy. */
export function invalidateEntityPage(componentId: string) { components.delete(componentId); }
