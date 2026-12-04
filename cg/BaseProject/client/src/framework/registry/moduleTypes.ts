import type { BusinessModuleIdentity } from '../moduleIntegration/crudContracts';
import type { AppCommandContext, AppListCommands, AppEntityCrud } from '../entityRuntime/commands/moduleCommands';
import type { ComponentType, ReactNode } from 'react';
import type { BsParentTab, BsLeafTab, BsModuleSearchDefinition, BsContextRelationship } from 'my-bs-controls';
import type { CustomSearchDefinition } from '../search/custom/customSearch.types';
import type { TopSearchDefinition } from './topSearchDefinition';
/** Application-owned relationship behavior; framework/modules never import an app policy. */
export type ModuleContextIds = Readonly<Record<string, string>>;
export interface ModuleContextPolicy {
  queryContextIds: (ids: ModuleContextIds) => Record<string, string>;
  createDefaults?: (ids: ModuleContextIds) => Record<string, unknown>;
  validateRecord?: (record: unknown, ids: ModuleContextIds) => void;
  renderParentHeading?: (ids: ModuleContextIds) => ReactNode;
  /** Omitted means no permission override; modules keep their existing restrictions. */
  allowDelete?: boolean;
  deleteDeniedMessage?: string;
}
export interface ModuleContextView {
  requiredKeys: readonly string[];
  contextIds: ModuleContextIds;
  missingKeys: readonly string[];
  policy?: ModuleContextPolicy;
  requiresPolicy: boolean;
}
export type PageLoader = () => Promise<{ default: ComponentType }>;
export interface AppPageDefinition extends BsLeafTab {
  /** Standard filter summary without enabling Navbar search. */
  filterActionMode?: 'summary' | 'clear';
  componentId: string;
  kind: 'list' | 'details' | 'custom';
  /** Opt this List into navbar search. Advanced List Search has its own setting. */
  topSearch?: TopSearchDefinition;
  /** Authored search forms for the primary server GridId on this leaf. */
  customSearchForms?: readonly CustomSearchDefinition[];
  /** Developer-registered Page Toolbar identities; omitted is unmanaged, empty is no managed actions. */
  toolbarActionIds?: readonly number[];
  /** Optional stable numeric override IDs for custom string page handlers. */
  toolbarCustomActionIds?: Readonly<Record<string, number>>;
  /** Per-section developer-registered actions; undefined is unmanaged. */
  sectionToolbarActionIds?: Readonly<Record<string, readonly number[]>>;
  routeKey?: string;
  requiresRecord?: boolean;
  /** Detail supports both a blank Create route and an ID-bound Edit route. */
  allowsCreate?: boolean;
  /** From List, open this tab with exactly one selected row. Record-optional tabs can open without selection. */
  useSingleListSelection?: boolean;
  styleKey?: string;
  load: PageLoader;
  loadData?: () => Promise<{
    prepare: (environment: ModuleDataEnvironment) => Promise<void>;
    subscribe?: (environment: ModuleDataEnvironment) => () => void;
  }>;
  collections?: readonly number[];
  /** False for a custom paged source; the leaf prepares only its local data/metadata. */
  preloadCollection?: boolean;
  /** Custom grids own their commands; existing shared collection toolbars remain the default. */
  gridActions?: 'shared' | 'page';
  /** A schema/rows-only page may render its own toolbar without inherited business commands. */
  toolbar?: 'page';
  /** Grid behavior is independent from List/Detail navigation kind. */
  grid?: 'read-only';
  /** Class applied to the page panel; include the default flush/padding class when overriding it. */
  panelClassName?: string;
  /** Presentation only: a Detail route can still host a full-page read-only list. */
  layout?: 'list' | 'detail';
}
export interface ModuleCollection {
  /** Optional already-declared metadata; loader remains authoritative for preparation. */
  columns?: import('my-bs-controls/enterprise-grid').BsEnterpriseColumnConfig[];
  id: number;
  key: string;
  seedCount?: number;
  loadSeed: () => Promise<{ default: import('../data/appData.types').GenericRecord[] }>;
  loadColumns: () => Promise<{ default: unknown }>;
}
export interface AppModuleDefinition extends BsParentTab, BusinessModuleIdentity {
  listCommands?: (context: AppCommandContext) => AppListCommands;
  data?: { loadCrud?: () => Promise<{ createCrud: (context: AppCommandContext) => AppEntityCrud }>; loadService?: () => Promise<unknown> };
  configs?: { list?: { columns: import('my-bs-controls/enterprise-grid').BsEnterpriseColumnConfig[]; pageSize?: number }; detail?: unknown; fields?: unknown; validation?: unknown };
  /** Optional module-owned advanced search UI; list-only modules get a generic fallback. */
  search?: BsModuleSearchDefinition;
  /** Disable the module Search button/dialog without disabling grid column filters. */
  listSearchEnabled?: boolean;
  routeKey?: string;
  dataKey: string;
  defaultChildId: string | number;
  listScope: 'collection' | 'record';
  children: AppPageDefinition[];
  /** Declares an entity namespace, not a display name. */
  contextKey?: string;
  requiredContexts?: readonly string[];
  /** Placements must explicitly supply application relationship behavior before requests. */
  requiresContextPolicy?: boolean;
  /** Active-workspace-specific requirements. Standalone modules need not inherit nested requirements. */
  requiredContextsByWorkspace?: Readonly<Record<string, readonly string[]>>;
  /** Module-owned stable-ID relationships; independent of parent-tab visual order. */
  contextRelations?: readonly BsContextRelationship[];
  recordLabel?: string;
  dirtyTitle?: string;
  useGlobalActions?: boolean;
  /** Optional module-owned presentation policy. New modules need no Employee-specific branching. */
  toolbar?: {
    /** Pages allowed to show the legacy global Save action; registered page actions may always override. */
    savePageIds?: readonly (string | number)[];
    gridTitle?: string;
    gridVerticalAlign?: 'top' | 'middle' | 'bottom';
  };
  choiceUsage?: { complete?: (data: import('../data/appData.types').StoreState) => boolean; bindings: Readonly<Record<string, number>>; values: (data: import('../data/appData.types').StoreState) => readonly Record<string, unknown>[] };
  recordTitle?: (data: import('../data/appData.types').StoreState, id: string) => string | undefined;
  loadRecords?: () => Promise<ModuleRecordAdapter>;
  headerContextKey?: string;
  collection?: ModuleCollection;
  extraCollections?: readonly ModuleCollection[];
  presentation?: {
    nestedTabs?: boolean;
    listClassName?: string;
    detailClassName?: string;
    detailPanelClassName?: string;
  };
}

export interface ModuleDataEnvironment {
  source: 'local' | 'server';
  target: import('../navigation/appNavigation').AppNavigationState;
  scopeKey: string;
  store: import('../state/store').AppStore;
  localData: () => import('../data/appData.types').StoreState;
  ensureCollection: (id: number) => Promise<import('../data/appData.types').GenericRecord[]>;
}
export interface ModuleRecordAdapter {
  ensure: (environment: ModuleDataEnvironment, id: string, signal?: AbortSignal) => Promise<unknown>;
  subscribe?: (environment: ModuleDataEnvironment, id: string) => () => void;
}

/** Resolve required context IDs per workspace; no dependency on visual parent-tab order. */
export function moduleRequiredContexts(module: AppModuleDefinition, workspace: string): readonly string[] {
  return module.requiredContextsByWorkspace?.[workspace] ?? module.requiredContexts ?? [];
}

/** Context whitelist: nested/standalone URL inputs must not import unrelated ancestors. */
export function moduleAcceptedContextKeys(module: AppModuleDefinition, workspace: string): ReadonlySet<string> {
  return new Set([
    ...moduleRequiredContexts(module, workspace),
    ...(module.headerContextKey ? [module.headerContextKey] : []),
    ...(module.contextRelations ?? []).map(relation => relation.sourceContextKey),
    ...(module.contextKey ? [module.contextKey] : []),
  ]);
}

/** A read-only view of accepted URL/navigation context; no fetches or state ownership. */
export function resolveModuleContext(
  module: AppModuleDefinition, workspace: string, ids: ModuleContextIds = {}, policy?: ModuleContextPolicy,
): ModuleContextView {
  const requiredKeys = moduleRequiredContexts(module, workspace);
  const accepted = moduleAcceptedContextKeys(module, workspace);
  const contextIds = Object.fromEntries(Object.entries(ids).filter(([key, value]) => accepted.has(key) && value.trim()));
  return { requiredKeys, contextIds, missingKeys: requiredKeys.filter(key => !contextIds[key]),
    policy, requiresPolicy: module.requiresContextPolicy === true };
}
