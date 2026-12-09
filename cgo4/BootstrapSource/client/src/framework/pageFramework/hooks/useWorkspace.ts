import {
  ActionId,
  bsSearchScope,
  useBsMessages,
  useBsModuleSearch,
} from 'my-bs-controls';
import { useGetCollectionSummaryQuery } from '../../data/api/appApi';
import { collectionByKey } from '../../registry/moduleRegistry';
import { moduleListLeaf, moduleSearchOwner } from '../../search/moduleSearchRegistry';
import { useCustomSearch } from '../../search/custom/useCustomSearch';
import { gridIdForSearch } from '../../search/gridSearchRegistry';
import { resolveModuleContext, type AppModuleDefinition } from '../../registry/moduleTypes';
import type { ApplicationRuntime } from '../../runtime/useApplicationRuntime';
import type { AppListCommands } from '../../entityRuntime/commands/moduleCommands';
import type { CollectionCommands } from '../../entityRuntime/collections/actions/createCollectionCommands';
import { bsQuickAccessActions, type BsToolbarAction } from 'my-bs-controls/actions';
import { useBsResponsiveHeadingSlots } from 'my-bs-controls';
import {
  workspaceDefaultParent,
  workspaceModules,
  workspaceContextPolicy,
} from '../../registry/workspaceRegistry';
import type { AppServices } from '../../runtime/FrameworkServicesProvider';
import { getPageHeadings } from '../heading/pageHeadings';
import { resolveAppGridCommands, resolveAppToolbarActions } from '../toolbar/moduleToolbar';
import { useToolbarActionIds } from '../toolbar/useToolbarActionIds';
import type { BsEnterpriseGridState, BsGridStateChangeMeta } from 'my-bs-controls/enterprise-grid';
import { pageGridScope } from '../../registry/pageResources';
import { appContextRelations } from '../../data/context/appContextRelations';
import {
  availableWorkspaceTabs,
  resolveEffectiveTabContexts,
} from '../../navigation/dependentTabAvailability';

export interface WorkspacePorts {
  actions: readonly BsToolbarAction[];
  root: AppListCommands;
  collections: CollectionCommands;
}
/** Project the host/feature ports into heading, toolbar and active-page services. */
export function useWorkspace(host: ApplicationRuntime, ports: WorkspacePorts) {
  const {
    parentId,
    childId,
    workspace,
    parent,
    leaf,
    navigation,
    store,
    runtime,
    activePageKey,
    dataAccess,
    setStore,
    setEditor,
    dataContext,
    repository,
    notify,
    directoryGridRef,
    appStore,
    urlNavigation,
    capabilities,
  } = host;
  const uiText = useBsMessages();
  const isTabbedWorkspace = workspaceDefaultParent(workspace) !== undefined;
  const search = useBsModuleSearch();
  const customSearch = useCustomSearch(host);
  const listLeaf = moduleListLeaf(parent);
  const searchOwner = moduleSearchOwner(parent, navigation.contextIds, navigation.recordId);
  const searchKey = listLeaf
    ? bsSearchScope(
        parent.id,
        listLeaf.id,
        `${dataContext.source}:${dataContext.scopeKey}`,
        searchOwner,
      )
    : '';
  const summary = useGetCollectionSummaryQuery(dataContext.scopeKey, {
    skip: dataContext.source !== 'server' || isTabbedWorkspace || !host.routeReady,
  });
  const count = (key: string) =>
    store.modules[key]?.length ??
    (dataContext.source === 'server'
      ? (summary.data?.[collectionByKey(key)?.id ?? ''] ?? 0)
      : (collectionByKey(key)?.seedCount ?? 0));
  const defaultHeadings = getPageHeadings(navigation, store, undefined, uiText);
  const pageHeadings = runtime.headings[activePageKey] ?? defaultHeadings;
  const pageHeadingNode = runtime.headingNodes[activePageKey] ?? null;
  const gridReadOnly = leaf.grid === 'read-only';
  // The active grid publishes its export capability independently of top search.
  const exportGridId = host.pageGridActive && leaf.kind === 'list' ? directoryGridRef.current?.getGridExportContext?.()?.gridId : undefined;
  const isDirectGrid = (leaf.kind === 'list' || gridReadOnly) && leaf.gridActions !== 'page';
  const toolbarActionIds = useToolbarActionIds(childId, leaf.toolbarActionIds);
  const workspaceTabModules = workspaceModules(workspace);
  const effectiveTabContextIds = resolveEffectiveTabContexts(
    navigation,
    parent,
    leaf,
    host.pageGridState?.selectedRowIds ?? [],
    workspaceTabModules,
    appContextRelations(),
  );
  const activeWorkspaceModules = availableWorkspaceTabs(
    workspaceTabModules,
    workspace,
    effectiveTabContextIds,
  ).map((module) =>
    host.urlNavigation.isPending() &&
    module.id !== parentId &&
    (module.requiredContextsByWorkspace?.[workspace] ?? module.requiredContexts ?? []).length
      ? { ...module, disabled: true }
      : module,
  );
  const onGridStateChange = (next: BsEnterpriseGridState, meta?: BsGridStateChangeMeta) => {
    const previousIds = host.pageGridState?.selectedRowIds ?? [];
    const changed =
      next.selectedRowIds.length !== previousIds.length ||
      next.selectedRowIds.some((id) => !previousIds.includes(id));
    const isContextAction = leaf.kind === 'list' && meta?.selectionOrigin === 'user' && changed;
    if (isContextAction && host.urlNavigation.isPending()) {
      // Republish accepted state: the controlled grid must not retain a rejected gesture.
      host.updatePageGridState({ ...next, selectedRowIds: [...previousIds] });
      return;
    }
    host.updatePageGridState(next);
    if (!isContextAction) return;
    const pageKey = host.pageGridKey;
    const session = appStore.getState().dataContext;
    void host.changeListContext(next.selectedRowIds).then((approved) => {
      if (
        approved ||
        appStore.getState().dataContext !== session ||
        appStore.getState().navigation.current.workspace !== workspace ||
        appStore.getState().navigation.current.parentId !== parentId ||
        appStore.getState().navigation.current.childId !== childId ||
        pageGridScope(appStore.getState().navigation.current) !== pageKey
      )
        return;
      const currentView = appStore.getState().gridViews[pageKey];
      if (currentView)
        host.updatePageGridState({ ...currentView, selectedRowIds: [...previousIds] });
    });
  };
  const toolbarActions = resolveAppToolbarActions({
    module: parent,
    childId,
    shared: ports.actions,
    page: runtime.pageActions[activePageKey] ?? [],
    writable: capabilities.writable,
    exportable: capabilities.exportable,
    toolbarActionIds,
  });
  const quickActions = bsQuickAccessActions(toolbarActions);
  // Match responsive slots to the configured grid quick actions, not hidden commands.
  const pageGridQuickIds = [
    ActionId.Add,
    ActionId.Edit,
    ActionId.Delete,
    ActionId.Filter,
    ActionId.Sort,
    ActionId.ChooseColumns,
    ActionId.Settings,
    ActionId.ExportCsv, ActionId.ExportXlsx, ActionId.ExportPdf, ActionId.ExportOptions,
  ];
  const configuredIds =
    toolbarActionIds === undefined ? undefined : new Set(toolbarActionIds);
  const gridQuickCount = isDirectGrid
    ? configuredIds
      ? pageGridQuickIds.filter((id) => configuredIds.has(id)).length
      : pageGridQuickIds.length
    : 0;
  const searchVisible = toolbarActionIds === undefined || toolbarActionIds.includes(ActionId.Search);
  const { headingRef, quickSlots } = useBsResponsiveHeadingSlots(
    quickActions.length +
      gridQuickCount +
      (searchVisible && customSearch.forms.length > 0 ? 1 : 0) +
      Number(Boolean(customSearch.applied)),
  );
  const listCommandsFor = (module: AppModuleDefinition) =>
    resolveAppGridCommands({
      module,
      root: ports.root,
      collections: ports.collections,
      getStore: dataAccess.getState,
      setStore,
      setEditor,
      dataContext,
      repository,
      contextIds: navigation.contextIds ?? {},
      notify,
      clearSelection: () => directoryGridRef.current?.clearSelection(),
      canRun: () => {
        const current = appStore.getState();
        return (
          !urlNavigation.isPending() &&
          capabilities.writable &&
          current.dataContext.source === dataContext.source &&
          current.dataContext.scopeKey === dataContext.scopeKey &&
          current.navigation.current.parentId === module.id &&
          current.navigation.current.childId === childId &&
          JSON.stringify(current.navigation.current.contextIds ?? {}) ===
            JSON.stringify(navigation.contextIds ?? {})
        );
      },
    });

  return {
    parentId,
    childId,
    workspace,
    parent,
    leaf,
    navigation,
    activePageKey,
    componentId: leaf.componentId,
    isTabbedWorkspace,
    activeWorkspaceModules,
    effectiveTabContextIds,
    defaultHeadings,
    pageHeadings,
    pageHeadingNode,
    pageFooter: runtime.footers[activePageKey],
    headingRef,
    quickSlots,
    toolbarActions,
    quickActions,
    isDirectGrid,
    toolbarActionIds,
    exportGridId,
    pageGridActive: host.pageGridActive,
    gridReadOnly,
    gridCapabilities: host.pageGridCapabilities,
    gridAllowEdit: !gridReadOnly && (Boolean(host.pageGridActions) || capabilities.writable),
    gridAllowExport: Boolean(host.pageGridActions) || capabilities.exportable,
    pageGridKey: host.pageGridKey,
    pageGridState: host.pageGridState,
    pageGridColumns: host.pageGridColumns,
    pageGridMenuItemsRef: host.pageGridMenuItemsRef,
    directoryGridRef,
    appliedGridSearch: host.appliedGridSearch,
    clearListSearch: host.clearListSearch,
    refreshPageGrid: host.refreshPageGrid,
    listCommandsFor,
    navigateTab: host.navigateTab,
    navigateTo: host.navigateTo,
    resumeParentTab: host.resumeParentTab,
    dataContext,
    layout: leaf.layout ?? (leaf.kind === 'list' ? 'list' : 'detail'),
    gridCommands: host.pageGridActions
      ? { ...listCommandsFor(parent), ...host.pageGridActions }
      : listCommandsFor(parent),
    count,
    listSearch:
      leaf.kind === 'list' &&
      Boolean(listLeaf) &&
      !gridReadOnly &&
      parent.listSearchEnabled !== false &&
      gridIdForSearch(parent.key) !== null,
    searchApplied: Boolean(search.applied[searchKey]),
    customSearch,
    openModuleSearch: () => search.open(searchKey),
    clearModuleSearch: () => {
      search.clear(searchKey);
      directoryGridRef.current?.refresh();
    },
    appServices: {
      moduleContext: resolveModuleContext(
        parent,
        workspace,
        navigation.contextIds,
        workspaceContextPolicy(workspace, parentId),
      ),
      registerPageGrid: host.registerPageGrid,
      listCommandsFor,
      notify,
      collections: ports.collections,
      openPage: (target: Parameters<AppServices['openPage']>[0]) =>
        host.navigateTo(target.workspace ?? workspace, target.parentId, target.childId, target.recordId ?? null),
      switchDataContext: host.switchDataContext,
      gridRef: directoryGridRef,
      gridState: host.pageGridState,
      onGridStateChange,
    },
  };
}
export type WorkspaceModel = ReturnType<typeof useWorkspace>;
