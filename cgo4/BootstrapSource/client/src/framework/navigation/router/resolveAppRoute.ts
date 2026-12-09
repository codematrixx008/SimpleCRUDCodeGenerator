import { workspaceIncludesParent, workspaceContextPolicy } from '../../registry/workspaceRegistry';
import { appApi } from '../../data/api/appApi';
import type { AppStore } from '../../state/store';
import type { StoreState, GenericRecord } from '../../data/appData.types';
import { resolveAppTab, parentById } from '../../registry/moduleRegistry';
import { registeredModules } from '../../registry/moduleRegistry';
import { appContextScope } from '../../data/context/appContextRelations';
import { pageResources } from '../../registry/pageResources';
import { preloadEntityPage } from '../../registry/pageRegistry';
import { buildAppLocationUrl, navigationForAppLocation, type AppUrlLocation } from './appRouteMapping';
import type { AppNavigationState } from '../appNavigation';
import { moduleAcceptedContextKeys, moduleRequiredContexts, type ModuleDataEnvironment } from '../../registry/moduleTypes';
export interface AppRouteError {
  status: number;
  code: string;
  message: string;
}
export type AppRouteResolution =
  | { ok: true; navigation: AppNavigationState; canonicalUrl: string; warning?: string }
  | { ok: false; error: AppRouteError };
export interface AppRouteDependencies {
  store: AppStore;
  localData: () => StoreState;
  ensureCollection: (id: number) => Promise<GenericRecord[]>;
  current: () => AppNavigationState;
}
const check = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
};
/** Validate metadata and record context, then prepare only the leaf's own records and declared collections. */
export async function resolveAppRoute(
  location: AppUrlLocation,
  deps: AppRouteDependencies,
  signal: AbortSignal,
): Promise<AppRouteResolution> {
  try {
    check(signal);
    if (location.kind === 'tab' && !workspaceIncludesParent(location.workspace, location.parentId))
      return { ok:false, error:{status:404, code:'parent-outside-workspace', message:'The requested parent tab does not belong to this workspace.'} };
    const context = deps.store.getState().dataContext;
    const selected =
      location.kind === 'tab' ? resolveAppTab(location.parentId, location.childId) : null;
    if (location.kind === 'tab' && !selected)
      return {
        ok: false,
        error: { status: 404, code: 'unknown-tab', message: 'This tab is no longer available.' },
      };
    // Normalize contexts to what this module accepts in THIS workspace. In particular,
    // standalone Household cannot inherit a previous Employee ancestor from a pasted URL.
    const allowedContexts = selected ? moduleAcceptedContextKeys(selected.parent, location.workspace) : null;
    const route = { ...location, contextIds: Object.fromEntries(
      Object.entries(location.contextIds).filter(([key]) => !allowedContexts || allowedContexts.has(key)),
    ) };
    let warning: string | undefined;
    const environment: ModuleDataEnvironment = {
      source: context.source,
      target: navigationForAppLocation(route, deps.current()),
      scopeKey: context.scopeKey,
      store: deps.store,
      localData: deps.localData,
      ensureCollection: deps.ensureCollection,
    };
    // Relationship metadata is prepared before validating a deep link to a newly created record.
    if (context.source === 'server' && selected?.parent.contextRelations?.length) {
      const request = deps.store.dispatch(appApi.endpoints.getContextLinks.initiate(context.scopeKey, { subscribe: false }));
      try { await request.unwrap(); } finally { request.unsubscribe(); }
      check(signal);
    }
    const ensure = async (moduleId: string | number, id: string) => {
      const module = parentById(moduleId);
      if (!module?.loadRecords) throw new Error(`Module ${moduleId} has no record adapter`);
      const adapter = await module.loadRecords();
      check(signal);
      const policy = workspaceContextPolicy(location.workspace, moduleId);
      if (module.requiresContextPolicy && !policy)
        throw Object.assign(new Error('This module placement has no context policy.'), { status: 403 });
      const required = moduleRequiredContexts(module, location.workspace);
      if (required.some(key => !route.contextIds[key]))
        throw Object.assign(new Error('Required parent context is unavailable.'), { status: 403 });
      const record = await adapter.ensure(environment, id, signal);
      check(signal);
      policy?.validateRecord?.(record, route.contextIds);
      check(signal);
    };
    for (const key of selected ? moduleRequiredContexts(selected.parent, location.workspace) : []) {
      if (!route.contextIds[key]) {
        const owner = registeredModules.find((module) => module.contextKey === key);
        return {
          ok: false,
          error: {
            status: 400,
            code: 'context-required',
            message: `Select a ${owner?.recordLabel ?? key} from List to open this page.`,
          },
        };
      }
    }
    if (selected && location.kind === 'tab' && (selected.leaf.requiresRecord || selected.leaf.allowsCreate)) {
      if (!location.recordId && selected.leaf.requiresRecord)
        return {
          ok: false,
          error: {
            status: 400,
            code: 'record-required',
            message: 'Select a record from List to open this page.',
          },
        };
      // Direct URL/detail navigation may not bypass root and intermediate relationship scope.
      if (location.recordId && selected.parent.contextKey && selected.parent.contextRelations?.length) {
        const scope = appContextScope(selected.parent.contextKey, route.contextIds);
        if (scope.status === 'missing') return {
          ok: false,
          error: { status: 400, code: 'context-required', message: `Select ${scope.missingContext} before opening this record.` },
        };
        if (scope.status === 'scoped' && !scope.ids.includes(location.recordId)) return {
          ok: false,
          error: { status: 404, code: 'context-mismatch', message: 'This record is not linked to the selected parent context.' },
        };
      }
      if (location.recordId) await ensure(selected.parent.id, location.recordId);
    }
    for (const [key, id] of Object.entries(route.contextIds)) {
      const owner = registeredModules.find((module) => module.contextKey === key);
      if (!owner) continue;
      // Deep-link context must be internally consistent, not just refer to existing IDs.
      if (owner.contextRelations?.length) {
        const ancestorScope = appContextScope(key, route.contextIds);
        if (ancestorScope.status === 'missing' ||
            (ancestorScope.status === 'scoped' && !ancestorScope.ids.includes(id))) {
          return { ok: false, error: {
            status: 404, code: 'context-mismatch',
            message: `The selected ${owner.recordLabel ?? key} is not linked to its parent context.`,
          } };
        }
      }
      try {
        await ensure(owner.id, id);
      } catch (error) {
        if (
          (error as { status?: number })?.status === 404 &&
          !(selected ? moduleRequiredContexts(selected.parent, location.workspace) : []).includes(key)
        ) {
          delete route.contextIds[key];
          warning = `The previous ${owner.recordLabel ?? key} context is no longer available. No replacement record was selected.`;
        } else throw error;
      }
    }
    check(signal);
    if (selected) {
      const navigation = navigationForAppLocation(route, deps.current()),
        resources = pageResources(navigation);
      await Promise.all([
        preloadEntityPage(selected.leaf.componentId),
        ...resources.collections.map((id) => deps.ensureCollection(id)),
        ...(selected.leaf.loadData
          ? [
              selected.leaf
                .loadData()
                .then((loader) => loader.prepare({ ...environment, target: navigation })),
            ]
          : []),
      ]);
    }
    check(signal);
    return {
      ok: true,
      navigation: navigationForAppLocation(route, deps.current()),
      canonicalUrl: buildAppLocationUrl(route),
      warning,
    };
  } catch (error) {
    if (signal.aborted) throw error;
    const status = Number((error as { status?: unknown })?.status);
    const owner = location.kind === 'tab' ? parentById(location.parentId) : undefined;
    return {
      ok: false,
      error:
        status === 404
          ? {
              status: 404,
              code: 'record-not-found',
              message: `The requested ${owner?.recordLabel ?? 'record'} was not found in this data source. Open List to select an available record.`,
            }
          : status === 401 || status === 403
            ? {
                status: 403,
                code: 'access-denied',
                message: 'You do not have access to this record.',
              }
            : {
                status: 503,
                code: 'load-failed',
                message: 'Unable to load this page. Check the API connection and retry.',
              },
    };
  }
}
