import { useBsMessages, type BsNotify } from 'my-bs-controls';
import { useRef } from 'react';
import { rememberSavedLocation, forgetNavigationRecords } from '../state/workspaceNavigationReducer';
import { useAppNavigation } from './useAppNavigation';
import { useAppStore } from '../state/hooks';
import { useAppDataAccess } from '../data/FrameworkDataProvider';
import { replaceContextRecord, resolveEffectiveTabContexts } from './dependentTabAvailability';
import { appContextRelations } from '../data/context/appContextRelations';
import { resolveParentTabTarget } from './workspaceTabState';
import { moduleNavigationTarget } from './moduleNavigation';
import { pageIdentityScope } from '../registry/pageResources';
import { readAppUrl, navigationForAppLocation } from './router/appRouteMapping';
import { resolveAppRoute } from './router/resolveAppRoute';
import { resolveAppTab, registeredModules } from '../registry/moduleRegistry';
import { moduleRequiredContexts } from '../registry/moduleTypes';
import { preloadEntityPage } from '../registry/pageRegistry';
import { workspaceByKey, workspaceDefaultParent, workspaceIncludesParent, workspaceModules } from '../registry/workspaceRegistry';
import type { AppNavigationState } from './appNavigation';
import type { BsTabId } from 'my-bs-controls';

/** Reusable application navigation adapter. No Employee search, actions, fields or commands.
 * The product passes only its initial URL fallback, while routing/preload/dirty guard
 * use the registered modules for all business pages. */
export function useAppModuleNavigation(args: {
  activePageKey: string;
  closeTransient: () => void;
  notify: BsNotify;
  defaultLocation: (current: AppNavigationState) => AppNavigationState;
}) {
  const t = useBsMessages();
  const appStore = useAppStore();
  const dataAccess = useAppDataAccess();
  const current = () => appStore.getState().navigation.current;
  const savedSource = useRef<{ origin: AppNavigationState; dataScope: object; saved: AppNavigationState } | null>(null);
  const sourceForTarget = () => {
    const saved = savedSource.current;
    return saved && saved.origin === current() && saved.dataScope === appStore.getState().dataContext
      ? saved.saved : current();
  };
  const recordCreated = (recordId: string) => {
    if (!recordId) return;
    const origin = current();
    const saved = { ...origin, recordId, contextIds: { ...origin.contextIds } };
    savedSource.current = { origin, dataScope: appStore.getState().dataContext, saved };
    appStore.dispatch(rememberSavedLocation(saved));
  };
  const { gate, urlNavigation } = useAppNavigation({
    activePageKey: args.activePageKey,
    scopeKey: pageIdentityScope,
    closeTransient: args.closeTransient,
    notify: args.notify,
    canNavigate: target => {
      const nextWorkspace = target.workspace ?? current().workspace;
      if (!workspaceByKey(nextWorkspace)) return false;
      if (workspaceDefaultParent(nextWorkspace) === undefined) return true;
      if (!workspaceIncludesParent(nextWorkspace, target.parentId)) return false;
      const selected = resolveAppTab(target.parentId, target.childId);
      return Boolean(selected && (target.recordId == null
        ? !selected.leaf.requiresRecord
        : typeof target.recordId === 'string' && !!target.recordId));
    },
    preload: async target => {
      const page = resolveAppTab(target.parentId, target.childId);
      if (!page) throw new Error('Requested page is not registered.');
      await preloadEntityPage(page.leaf.componentId);
    },
    inspect: (pathname, search) => {
      const previous = current();
      const parsed = readAppUrl(pathname, search, args.defaultLocation(previous));
      return parsed.ok
        ? { ok: true as const, navigation: navigationForAppLocation(parsed.location, previous) }
        : parsed;
    },
    resolve: async (pathname, search, signal) => {
      const previous = current();
      const parsed = readAppUrl(pathname, search, args.defaultLocation(previous));
      if (!parsed.ok) return { ok: false as const, error: parsed.error };
      return resolveAppRoute(parsed.location, {
        store: appStore,
        localData: dataAccess.getState,
        ensureCollection: dataAccess.ensureCollection,
        current,
      }, signal);
    },
  });
  const navigateTo = (
    workspace: string,
    parentId: BsTabId,
    childId?: BsTabId,
    recordId?: string | null,
    sourceContextIds?: Readonly<Record<string, string>>,
    targetContextIds?: Readonly<Record<string, string>>,
  ) => {
    const buildTarget = () => moduleNavigationTarget(sourceForTarget(), workspace, parentId, childId, recordId, sourceContextIds, targetContextIds);
    const target = buildTarget();
    if (!target) {
      args.notify.warning(t('RequestedTabUnavailable', 'Requested tab is no longer available.'));
      return Promise.resolve(false);
    }
    return urlNavigation.request(target, { refreshTarget: () => buildTarget() ?? target });
  };
  /** Navigate within the active workspace without forcing a module-owned workspace key. */
  const navigateWithinWorkspace = (parentId: BsTabId, childId?: BsTabId, recordId?: string | null) =>
    navigateTo(current().workspace, parentId, childId, recordId);
  const navigateTab = (
    parentId: BsTabId, childId?: BsTabId, sourceContextIds?: Readonly<Record<string, string>>,
  ) => navigateTo(current().workspace, parentId, childId, undefined, sourceContextIds);
  const resumeParentTab = (parentId: BsTabId, _sourceContextIds: Readonly<Record<string, string>>) => {
    if (parentId === current().parentId) return Promise.resolve(true);
    const buildTarget = () => {
      const source = sourceForTarget();
      const selected = resolveAppTab(source.parentId, source.childId);
      const contexts = selected ? resolveEffectiveTabContexts(source, selected.parent, selected.leaf,
        [], workspaceModules(source.workspace), appContextRelations()) : { ...source.contextIds };
      return resolveParentTabTarget(source, parentId, appStore.getState().navigation.lastLocationByScope, contexts);
    };
    const target = buildTarget();
    return target ? urlNavigation.request(target, { refreshTarget: () => buildTarget() ?? target }) : Promise.resolve(false);
  };
  const changeListContext = (selectedRowIds: readonly string[]) => {
    const navigation = current();
    const selected = resolveAppTab(navigation.parentId, navigation.childId);
    if (selected?.leaf.kind !== 'list' || !selected.parent.contextKey) return Promise.resolve(true);
    const recordId = selectedRowIds.length === 1 ? selectedRowIds[0] : null;
    const contexts = replaceContextRecord(navigation.contextIds ?? {}, selected.parent.contextKey,
      recordId, workspaceModules(navigation.workspace), navigation.workspace, appContextRelations());
    return urlNavigation.request({ ...navigation, contextIds: contexts }, { replace: true });
  };
  const invalidateRecords = (contextKey: string, recordIds: string[]) => {
    appStore.dispatch(forgetNavigationRecords({ contextKey, recordIds }));
    const navigation = current();
    const selected = resolveAppTab(navigation.parentId, navigation.childId);
    const ownDeleted = selected?.parent.contextKey === contextKey &&
      navigation.recordId !== null && recordIds.includes(navigation.recordId);
    const contextDeleted = !!navigation.contextIds?.[contextKey] && recordIds.includes(navigation.contextIds[contextKey]);
    if (!ownDeleted && !contextDeleted) return Promise.resolve(true);
    const contexts = replaceContextRecord(navigation.contextIds ?? {}, contextKey, null,
      workspaceModules(navigation.workspace), navigation.workspace, appContextRelations());
    const ancestorDeleted = selected && moduleRequiredContexts(selected.parent, navigation.workspace).includes(contextKey);
    if (ownDeleted || ancestorDeleted) {
      const owner = registeredModules.find(module => module.contextKey === contextKey &&
        workspaceIncludesParent(navigation.workspace, module.id));
      const recoveryParent = ownDeleted ? navigation.parentId : owner?.id ?? workspaceDefaultParent(navigation.workspace);
      if (recoveryParent === undefined) return Promise.resolve(false);
      const target = moduleNavigationTarget(navigation, navigation.workspace, recoveryParent,
        undefined, null, contexts);
      return target ? urlNavigation.request(target, { replace: true }) : Promise.resolve(false);
    }
    return urlNavigation.request({ ...navigation, contextIds: contexts }, { replace: true });
  };
  return { gate, urlNavigation, navigateTo, navigateTab, navigateWithinWorkspace, resumeParentTab, changeListContext, recordCreated, invalidateRecords };
}
