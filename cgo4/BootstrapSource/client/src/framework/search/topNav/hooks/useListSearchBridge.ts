import { useCallback, useLayoutEffect, useSyncExternalStore } from 'react';
import type { BsEnterpriseAcceptedPage, BsEnterpriseColumnInput, BsEnterpriseGridQuery } from 'my-bs-controls/enterprise-grid';
import { useFrameworkRuntime } from '../../../runtime/FrameworkRuntimeProvider';
import { mapListSearchScope, validateListSearchColumns } from '../adapters/buildSearchScope';
import { handleSearchResult } from '../services/handleSearchResult';
import { consumeSearchIntent, peekSearchIntent, getSearchIntentEpoch, searchIntentKey, searchExecutionScope, subscribeSearchIntent } from '../services/searchIntent';
import { getAccountSessionRevision, getAccountUserId } from '../../../userContext/accountSession';
import { useCustomSearch, cancelCustomNavbarIntent } from '../../custom/useCustomSearch';
import { mapCustomSearchQuery } from '../../custom/customSearchCriteria';
import { applicationFeatures } from '../../../appFeatures';

/** Optional List port; List continues to own its query/API, rows and loading state. */
export function useListSearchBridge(
  openRecord:(recordId:string)=>void,
  availableColumns?: readonly BsEnterpriseColumnInput<any>[],
) {
  const app = useFrameworkRuntime();
  const navigation = app.navigation;
  const customSearch = useCustomSearch(app);
  const custom = customSearch.applied?.criteria;
  const key = searchIntentKey(navigation, searchExecutionScope(app.dataContext, getAccountUserId(), getAccountSessionRevision()));
  const term = navigation.listSearchText ?? '';
  const epoch = useSyncExternalStore(subscribeSearchIntent, () => getSearchIntentEpoch(key, term), () => '');
  // Combined custom criteria must never arm single-record auto-navigation, even on error.
  useLayoutEffect(() => {
    const state = app.appStore.getState();
    const currentScope = searchExecutionScope(state.dataContext, getAccountUserId(), getAccountSessionRevision());
    if (custom && epoch && searchIntentKey(state.navigation.current, currentScope) === key &&
        state.navigation.current.listSearchText === term) cancelCustomNavbarIntent(app);
  }, [app, custom, epoch, key, term]);
  const { appliedGridSearch, searchDefinition } = app;
  const kind = searchDefinition?.kind;
  // Registration metadata must be stable between renders; String fields used only for a memo key.
  const mapRemoteQuery = useCallback((query:BsEnterpriseGridQuery):BsEnterpriseGridQuery => {
    if (custom) return mapCustomSearchQuery(query, appliedGridSearch, custom);
    if (!kind || !appliedGridSearch) return query;
    if (kind === 'normal' && availableColumns) validateListSearchColumns(appliedGridSearch, availableColumns);
    return {...mapListSearchScope(query, appliedGridSearch, kind), queryTag:epoch};
  }, [kind, appliedGridSearch, epoch, availableColumns, custom]);
  const onPageAccepted = useCallback((event:BsEnterpriseAcceptedPage<Record<string, unknown>>) => {
    if (!applicationFeatures.topNavSearch) return;
    const current = app.appStore.getState().navigation.current;
    const scope = searchExecutionScope(app.appStore.getState().dataContext, getAccountUserId(), getAccountSessionRevision());
    if (searchIntentKey(current, scope) !== key) return;
    if (custom) { cancelCustomNavbarIntent(app); return; }
    handleSearchResult(current, event, openRecord, scope);
  }, [app, key, openRecord, custom]);
  const cancelPending = useCallback((tag?:string) => {
    const current = app.appStore.getState().navigation.current;
    const scope = searchExecutionScope(app.appStore.getState().dataContext, getAccountUserId(), getAccountSessionRevision());
    if (searchIntentKey(current, scope) !== key || !current.listSearchText) return;
    const armed = peekSearchIntent(key, current.listSearchText);
    if (armed && (!tag || tag === armed.tag)) consumeSearchIntent(armed.tag);
  }, [app.appStore, key]);
  const onPageError = useCallback((event:{request:{queryTag?:string;page:number};error:unknown}) => {
    if (event.request.page === 0 && event.request.queryTag) cancelPending(event.request.queryTag);
  }, [cancelPending]);
  return { appliedGridSearch, onClearCustomSearch: custom ? customSearch.clear : undefined, onClearAppliedFilters: appliedGridSearch ? app.clearListSearch : undefined,
    mapRemoteQuery: appliedGridSearch || custom ? mapRemoteQuery : undefined,
    onPageAccepted: appliedGridSearch ? onPageAccepted : undefined,
    onPageError: appliedGridSearch ? onPageError : undefined,
    onSchemaFailure: appliedGridSearch ? () => cancelPending() : undefined };

}
