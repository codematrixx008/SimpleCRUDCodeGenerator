import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { BsMenuItem } from 'my-bs-controls/actions';
import type { BsGridFilterClearMode, BsEnterpriseColumnConfig, BsEnterpriseGridApi, BsEnterpriseGridRow, BsEnterpriseGridState } from 'my-bs-controls/enterprise-grid';
import { bsInitialGridState } from 'my-bs-controls/enterprise-grid';
import { useAppDispatch, useAppSelector, useAppStore } from '../../state/hooks';
import { replaceGridViews, setGridView } from '../../state/gridViewsSlice';
import type { AppNavigationState } from '../../navigation/appNavigation';
import type { AppModuleDefinition } from '../../registry/moduleTypes';
import { pageIdentityScope, pageGridScope } from '../../registry/pageResources';
import { getModuleColumns } from '../../registry/moduleGridRegistry';
import { useActivePageGrid } from './useActivePageGrid';
import { applicationFeatures } from '../../appFeatures';
import { topSearchTargets, topSearchTargetKey } from '../../search/topNav/services/resolveSearchTargets';
import { resolveListSearchScope } from '../../search/topNav/adapters/buildSearchScope';
import { noGridFilters } from './noGridFilters';

/** One owner for active-grid refs and persisted view state; feature commands receive its ports. */
export function usePageGridState(navigation: AppNavigationState, parent: AppModuleDefinition) {
  const dispatch = useAppDispatch(), appStore = useAppStore();
  const directoryGridRef = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
  const pageGridMenuItemsRef = useRef<BsMenuItem[]>([]);
  const pageGridStates = useAppSelector(state => state.gridViews);
  const setPageGridStates: Dispatch<SetStateAction<Record<string, BsEnterpriseGridState>>> = value => {
    const previous = appStore.getState().gridViews;
    dispatch(replaceGridViews(typeof value === 'function' ? value(previous) : value));
  };
  const pageGridKey = pageGridScope(navigation);
  const savedView = pageGridStates[pageGridKey] ?? null;
  const rawColumns = useMemo<BsEnterpriseColumnConfig[]>(
    () => parent.configs?.list?.columns ?? getModuleColumns(parent.dataKey), [parent]);
  const activeGrid = useActivePageGrid(pageIdentityScope(navigation), rawColumns);
  const listSearchText = navigation.listSearchText;
  const searchDefinition = useMemo(() => applicationFeatures.topNavSearch && listSearchText
    ? topSearchTargets(navigation).find(item => item.key === topSearchTargetKey(navigation))?.definition
    : undefined, [navigation, listSearchText]);
  const appliedGridSearch = useMemo(() => searchDefinition && listSearchText
    ? resolveListSearchScope(listSearchText, searchDefinition)
    : undefined, [listSearchText, searchDefinition]);
  const searchKey = listSearchText ? JSON.stringify([pageGridKey, listSearchText]) : '';
  const searchViewportKey = searchKey ? JSON.stringify(['list-search-viewport', pageGridKey]) : '';
  const searchCandidate = searchViewportKey ? pageGridStates[searchViewportKey] : undefined;
  const savedSearchView = searchCandidate?.search === listSearchText ? searchCandidate : undefined;
  const initialSearch = useMemo(() => ({ key: searchKey, page: savedSearchView?.page ?? 0, filters: savedSearchView?.filters ?? noGridFilters() }), [searchKey]);
  const [searchView, setSearchView] = useState(initialSearch);
  const activeSearch = searchView.key === searchKey ? searchView : initialSearch;
  useLayoutEffect(() => {
    if (searchView.key !== searchKey) setSearchView(initialSearch);
  }, [searchView.key, searchKey, initialSearch]);
  const initialView = useMemo(
    () => bsInitialGridState(activeGrid.columns, { pageSize: parent.configs?.list?.pageSize }),
    [activeGrid.columns, parent.configs?.list?.pageSize],
  );
  const pageGridState = useMemo(() => listSearchText ? {
    ...(savedView ?? initialView),
    search: listSearchText,
    page: activeSearch.page,
    filters: activeSearch.filters,
    viewport: savedSearchView?.viewport,
  } : savedView, [activeSearch, initialView, listSearchText, savedView, savedSearchView]);

  const commitListFilterClear = useCallback((mode: BsGridFilterClearMode) => {
    const ordinary = appStore.getState().gridViews[pageGridKey] ?? initialView;
    const filters = mode === 'all' ? noGridFilters() : activeSearch.filters;
    dispatch(setGridView({ key: pageGridKey, view: { ...ordinary, filters, search: '', page: 0, viewport: undefined } }));
  }, [activeSearch.filters, appStore, dispatch, initialView, pageGridKey]);

  const updatePageGridState = (state: BsEnterpriseGridState) => {
    if (!listSearchText) {
      dispatch(setGridView({ key: pageGridKey, view: state }));
      return;
    }
    // The route owns the search text. The search view owns only its page and filters.
    setSearchView(previous => previous.key === searchKey && previous.page === state.page && previous.filters === state.filters
      ? previous
      : { key: searchKey, page: state.page, filters: state.filters });
    const ordinary = appStore.getState().gridViews[pageGridKey] ?? initialView;
    if (searchViewportKey) dispatch(setGridView({key: searchViewportKey, view: {...state, search: listSearchText}}));
    dispatch(setGridView({
      key: pageGridKey,
      view: { ...state, page: ordinary.page, filters: ordinary.filters, search: ordinary.search, viewport: ordinary.viewport },
    }));
  };
  useEffect(() => {
    const leaf = parent.children.find(page => page.id === navigation.childId);
    if (leaf?.kind !== 'list' || !parent.contextKey) return;
    const contextId = navigation.contextIds?.[parent.contextKey];
    const view = appStore.getState().gridViews[pageGridKey];
    const ids = view?.selectedRowIds ?? [];
    // URL restoration wins over stale cached checkboxes; no user intent is emitted.
    const conflict = contextId ? ids.some(id => id !== contextId) : ids.length === 1;
    if (view && conflict) dispatch(setGridView({ key: pageGridKey, view: { ...view, selectedRowIds: [] } }));
  }, [navigation, parent, pageGridKey, appStore, dispatch]);
  return { directoryGridRef, pageGridMenuItemsRef, pageGridStates, setPageGridStates,
    pageGridKey, pageGridState, updatePageGridState, searchDefinition, appliedGridSearch, commitListFilterClear, pageGridColumns: activeGrid.columns,
    registerPageGrid: activeGrid.registerPageGrid, refreshPageGrid: activeGrid.refresh,
    pageGridActive: activeGrid.active, pageGridActions: activeGrid.actions, pageGridCapabilities: activeGrid.capabilities };
}
