import { useEffect, useState } from 'react';
import type { BsTabId, BsWorkspaceNavigationTarget } from 'my-bs-controls';
import type { BsGridFilterClearMode } from 'my-bs-controls/enterprise-grid';
import { useBsPageRuntime } from 'my-bs-controls';
import { useDataCapabilities } from '../data/useDataCapabilities';
import { useAppSelector, useAppStore } from '../state/hooks';
import { switchAppContext } from '../state/switchAppDataContext';
import { useAppData, useAppDataAccess, useAppRepository } from '../data/FrameworkDataProvider';
import type { AppDataContext } from '../data/api/contracts';
import type { EditorState } from '../moduleIntegration/editors/editor.types';
import { useAppUiState } from '../state/useAppUiState';
import { useAppModuleNavigation } from '../navigation/useAppModuleNavigation';
import { contextRecordId, initialAppNavigation, type AppNavigationState } from '../navigation/appNavigation';
import { defaultNavigation } from '../navigation/navigationDefaults';
import { recoveryWorkspace } from '../navigation/router/appRouteMapping';
import { workspaceDefaultParent } from '../registry/workspaceRegistry';
import { resolveAppTab } from '../registry/moduleRegistry';
import { pageIdentityScope } from '../registry/pageResources';
import { preloadEntityPage } from '../registry/pageRegistry';
import { usePageGridState } from '../pageFramework/grid/usePageGridState';

export interface ApplicationRuntimeOptions {
  initialLocalRecordId: () => string | null;
  closeFeatureTransient: () => void;
}
/** Core host coordination only. Business commands/search/cursors are supplied by features. */
export function useApplicationRuntime(options: ApplicationRuntimeOptions) {
  const [store, setStore] = useAppData();
  const repository = useAppRepository(), dataAccess = useAppDataAccess();
  const capabilities = useDataCapabilities();
  const dataContext = useAppSelector(state => state.dataContext);
  const appStore = useAppStore();
  const navigation: AppNavigationState = useAppSelector(state => state.navigation.current);
  const { parentId, childId, workspace } = navigation;
  const selected = resolveAppTab(parentId, childId);
  if (!selected) throw new Error('Committed tab IDs are not available in the registry.');
  const { parent, leaf } = selected;
  const activePageKey = pageIdentityScope(navigation);
  const ui = useAppUiState();
  const { notify } = ui;
  const [editor, setEditor] = useState<EditorState | null>(null);
  const runtime = useBsPageRuntime();
  const grid = usePageGridState(navigation, parent);
  useEffect(() => { if (repository?.lastError) notify.error(repository.lastError); }, [repository, repository?.lastError]);
  const currentTarget: BsWorkspaceNavigationTarget = navigation;
  const { gate, urlNavigation, navigateTo: navigateModule, navigateTab, navigateWithinWorkspace, resumeParentTab, changeListContext, recordCreated, invalidateRecords } = useAppModuleNavigation({
    activePageKey,
    closeTransient: () => { options.closeFeatureTransient(); setEditor(null); },
    notify,
    defaultLocation: current => initialAppNavigation(contextRecordId(current, defaultNavigation.recordContextKey)),
  });
  const clearListSearch = (mode?: BsGridFilterClearMode) => {
    if (!navigation.listSearchText || urlNavigation.isPending()) return Promise.resolve(false);
    return urlNavigation.request({ ...navigation, listSearchText: undefined },
      mode ? { onApproved: () => grid.commitListFilterClear(mode) } : undefined);
  };
  const navigateTo = (nextWorkspace: string, nextParentId: BsTabId = parentId,
    nextChildId?: BsTabId, nextRecordId?: string | null, targetContextIds?: Readonly<Record<string, string>>) =>
    navigateModule(nextWorkspace, nextParentId, nextChildId, nextRecordId, undefined, targetContextIds);
  const saveActiveDetails = () => {
    const pending = runtime.pendingPages.get(activePageKey);
    // Only the mounted page's registered session can validate and persist its draft.
    return pending ? pending.save() : false;
  };
  const restoreAppChoices = () => {
    notify('Choice restore is managed by the server.');
  };
  const switchDataContext = (next: AppDataContext) =>
    urlNavigation.isPending()
      ? Promise.resolve(false)
      : gate.request(
          currentTarget,
          () => {
            switchAppContext(
              appStore,
              next,
              next.source === 'local' ? options.initialLocalRecordId() : null,
            );
            urlNavigation.commitApproved(appStore.getState().navigation.current, true);
          },
          () => preloadEntityPage(resolveAppTab(initialAppNavigation(null).parentId, initialAppNavigation(null).childId)!.leaf.componentId),
        );

  return {
    ...ui, ...grid, store, setStore, repository, dataAccess, capabilities, dataContext, appStore,
    navigation, parentId, childId, workspace, parent, leaf, activePageKey,
    componentId: leaf.componentId, currentTarget, gate, urlNavigation, runtime,
    editor, setEditor, restoreAppChoices,
    navigateTo, navigateTab, navigateWithinWorkspace, resumeParentTab, changeListContext, recordCreated, invalidateRecords, saveActiveDetails, switchDataContext, clearListSearch,
    routeReady: urlNavigation.ready, routeError: urlNavigation.error,
    retryRoute: urlNavigation.retry,
    openRouteList: () => {
      const view = recoveryWorkspace(window.location.pathname);
      const fallback = workspaceDefaultParent(defaultNavigation.workspace);
      if (fallback === undefined) throw Error('No default workspace parent is configured.');
      return navigateTo(view?.key ?? defaultNavigation.workspace, view?.parentIds[0] ?? fallback);
    },
    tabNavigationPrompt: runtime.prompt, resolveTabNavigation: runtime.resolve,
    flushRemoteWrites: () => repository?.flush() ?? Promise.resolve(true),
    requestEditorClose: () => gate.request(currentTarget, () => setEditor(null), undefined, true),
  };
}
export type ApplicationRuntime = ReturnType<typeof useApplicationRuntime>;
