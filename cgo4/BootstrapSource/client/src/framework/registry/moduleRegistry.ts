import { validateToolbarRegistration } from '../pageFramework/toolbar/toolbarVisibility';
import { createBsModuleRegistry } from 'my-bs-controls/modules';
import { canActivateTab, defaultAvailableChild, validateBsTabRegistry, type BsTabId } from 'my-bs-controls';
import type { AppModuleDefinition } from './moduleTypes';
import type { BusinessModuleIdentity, EmbeddedCrudModule } from '../moduleIntegration/crudContracts';
export type { AppModuleDefinition, AppPageDefinition } from './moduleTypes';
export const approvedModules: BusinessModuleIdentity[] = [];
export const registeredModules: AppModuleDefinition[] = [];
export const registeredCollections: import('./moduleTypes').ModuleCollection[] = [];
export function isNavigableModule(module: BusinessModuleIdentity): module is AppModuleDefinition {
  return 'children' in module && 'defaultChildId' in module;
}
function validateHostModules(definitions: readonly AppModuleDefinition[]) {
  createBsModuleRegistry(definitions);
  const moduleKeys = definitions.map(module => module.key);
  const routes = definitions.map(module => module.routeKey ?? String(module.id));
  if (new Set(moduleKeys).size !== moduleKeys.length) throw Error('Duplicate business module key');
  if (new Set(routes).size !== routes.length) throw Error('Duplicate module route key');
  const allTabIds = definitions.flatMap(module => [module.id, ...module.children.map(page => page.id)]);
  if (new Set(allTabIds).size !== allTabIds.length) throw Error('Duplicate numeric tab ID');
  for (const module of definitions) {
    const parentId = module.id;
    if (typeof parentId !== 'number' || !Number.isSafeInteger(parentId) || parentId < 1000 || parentId % 100 !== 0)
      throw new Error(`Module "${module.key}" requires a numeric Parent Tab ID at the start of a 100-ID block`);
    for (const page of module.children) {
      validateToolbarRegistration(page.toolbarActionIds, page.toolbarCustomActionIds);
      for (const [sectionId, ids] of Object.entries(page.sectionToolbarActionIds ?? {})) {
        if (!sectionId.trim() || sectionId.length > 100) throw Error('Invalid toolbar section identity');
        validateToolbarRegistration(ids);
      }
      if (typeof page.id !== 'number' || !Number.isSafeInteger(page.id) || page.id <= parentId || page.id - parentId >= 100)
        throw new Error(`Child Tab ID ${String(page.id)} is outside module "${module.key}" block ${parentId + 1}–${parentId + 99}`);
    }
  }
  const contextKeys = definitions.flatMap((item) => (item.contextKey ? [item.contextKey] : []));
  if (new Set(contextKeys).size !== contextKeys.length)
    throw new Error('Duplicate module context namespace');
  for (const module of definitions) {
    for (const key of module.requiredContexts ?? [])
      if (!contextKeys.includes(key))
        throw new Error(`Register the owner of context "${key}" first`);
    for (const relation of module.contextRelations ?? []) {
      if (!contextKeys.includes(relation.sourceContextKey) || !contextKeys.includes(relation.targetContextKey))
        throw new Error(`Unknown context relationship: ${relation.sourceContextKey} → ${relation.targetContextKey}`);
      if (relation.targetContextKey !== module.contextKey)
        throw new Error(`Context relationship must be owned by its target module: ${module.label}`);
      if (relation.sourceContextKey === relation.targetContextKey)
        throw new Error('Circular self-context relationship is not supported');
      if (relation.links.some(link => !link.sourceId || !link.targetId))
        throw new Error(`Context relationship contains an empty record ID: ${module.label}`);
    }
  }
  const collections = definitions.flatMap((module) => [
    ...(module.collection ? [module.collection] : []),
    ...(module.extraCollections ?? []),
  ]);
  const ids = new Set<number>(),
    keys = new Set<string>();
  for (const collection of collections) {
    if (ids.has(collection.id) || keys.has(collection.key))
      throw new Error('Duplicate collection identity');
    if (typeof collection.loadSeed !== 'function' || typeof collection.loadColumns !== 'function')
      throw new Error('Collection seed and column loaders are required');
    ids.add(collection.id);
    keys.add(collection.key);
  }
  return collections;
}

/** Construct/validate declarations without running loaders or importing product configuration. */
export function createModuleRegistry(definitions: readonly BusinessModuleIdentity[]) {
  const approved = [...definitions];
  const businessKeys = approved.map(module => module.key);
  if (new Set(businessKeys).size !== businessKeys.length) throw Error('Duplicate business module key');
  if (approved.some(module => !module.key.trim())) throw Error('Business module key cannot be empty');
  const navigable = approved.filter(isNavigableModule);
  const collections = validateHostModules(navigable);
  validateBsTabRegistry(navigable);
  return { approvedModules: approved, registeredModules: navigable, registeredCollections: collections };
}
/** Host calls once before routing; preserve array identities consumed by lazy registries. */
export function configureModules(definitions: readonly BusinessModuleIdentity[]) {
  const next = createModuleRegistry(definitions);
  approvedModules.splice(0, approvedModules.length, ...next.approvedModules);
  registeredModules.splice(0, registeredModules.length, ...next.registeredModules);
  registeredCollections.splice(0, registeredCollections.length, ...next.registeredCollections);
}
export const moduleByKey = (key: string) => approvedModules.find(module => module.key === key);
export const collectionById = (id: number) => registeredCollections.find(collection => collection.id === id);
export const collectionByKey = (key: string) => registeredCollections.find(collection => collection.key === key);
export function registerAdditionalModule(module: BusinessModuleIdentity) {
  if (moduleByKey(module.key)) throw Error('Duplicate business module key: ' + module.key);
  const next = createModuleRegistry([...approvedModules, module]);
  approvedModules.push(module);
  registeredModules.splice(0, registeredModules.length, ...next.registeredModules);
  registeredCollections.splice(0, registeredCollections.length, ...next.registeredCollections);
}
export function parentById(
  id: BsTabId,
  registry: readonly AppModuleDefinition[] = registeredModules,
) {
  return registry.find((parent) => parent.id === id);
}
export function resolveAppTab(
  parentId: BsTabId,
  childId: BsTabId,
  registry: readonly AppModuleDefinition[] = registeredModules,
) {
  if (!canActivateTab(registry, { parentId, childId })) return null;
  const parent = parentById(parentId, registry)!;
  return { parent, leaf: parent.children.find((child) => child.id === childId)! };
}
export function defaultAppTab(
  parentId: BsTabId,
  registry: readonly AppModuleDefinition[] = registeredModules,
) {
  const parent = parentById(parentId, registry),
    child = parent && defaultAvailableChild(parent);
  return child ? resolveAppTab(parentId, child.id, registry) : null;
}

export const embeddedCrudModules = () => approvedModules.filter(
  (module): module is EmbeddedCrudModule => 'editorKind' in module,
);
export const registeredBusinessModules = () => approvedModules;
export const businessModuleByKey = moduleByKey;
export const embeddedCrudModuleByKey = (key: string) => embeddedCrudModules().find(module => module.key === key);
export const embeddedCrudModuleByKind = (kind: string) => embeddedCrudModules().find(module => module.editorKind === kind);
