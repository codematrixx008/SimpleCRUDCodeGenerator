import { useEffect, useRef } from 'react';
import { bsInitialGridState } from 'my-bs-controls/enterprise-grid';
import { normalizeApiFailure } from '../../../framework/data/api/apiFailure';
import { useFrameworkRuntime } from '../../../framework/runtime/FrameworkRuntimeProvider';
import { GridQueryProvider } from '../../../framework/gridById/gridQuery.provider';
import { toNumericRequest } from '../../../framework/gridById/gridQuery.mapping';
import { getAccountUserId, getAccountSessionRevision } from '../../../framework/userContext/accountSession';
import { CustomSearchFormHost } from '../../../framework/search/custom/CustomSearchFormHost';
import { mapCustomSearchQuery, encodeApplied } from '../../../framework/search/custom/customSearchCriteria';
import { customSearchScope, isCustomDialogKey } from '../../../framework/search/custom/customSearchScope';
import { useCustomSearch, cancelCustomNavbarIntent, resetCustomGridPage } from '../../../framework/search/custom/useCustomSearch';

/** Read-only preflight uses the same query mapping as the primary unowned List. */
export function AppCustomSearchDialog() {
  const app = useFrameworkRuntime();
  const custom = useCustomSearch(app);
  const { activeForm: definition, pageKey, search } = custom;
  const latest = useRef({ app, custom });
  latest.current = { app, custom };
  const activeKey = search.activeKey;
  useEffect(() => {
    if (isCustomDialogKey(activeKey) && !definition) search.close();
  }, [activeKey, definition, search.close]);
  if (!definition || !pageKey) return null;

  return <CustomSearchFormHost key={activeKey} definition={definition}
    initialDraft={custom.applied?.definition.id === definition.id ? custom.applied.draft : (definition.contextAdapter?.initialDraft() ?? definition.initialValues)}
    onClose={search.close}
    onApply={async (draft, criteria, signal) => {
      const grid = app.directoryGridRef.current;
      if ((!grid && !definition.contextAdapter) || app.urlNavigation.isPending()) throw Error('Search grid is no longer active.');
      const view = grid?.getState() ?? app.pageGridState ?? bsInitialGridState([]);
      const query = mapCustomSearchQuery({ page: 0, pageSize: 1, sort: view.sort, filters: view.filters, search: view.search }, app.appliedGridSearch, criteria);
      const timeZone = app.appStore.getState().preferences.dateTime.timeZone;
      const snapshot = JSON.stringify([view, app.navigation.listSearchText, timeZone]);
      const execute = async () => {
        const protectedContext = await definition.contextAdapter?.prepare(draft, signal);
        const response = await GridQueryProvider.query({ ...toNumericRequest(definition.gridId, query, true, undefined, protectedContext?.contextIds), TimeZone: timeZone }, signal);
        return { protectedContext, response };
      };
      const { protectedContext, response } = await execute().catch(issue => {
        const status = normalizeApiFailure(issue).status;
        if (definition.contextAdapter && !signal.aborted && (status === 401 || status === 403)) {
          // A protected viewer must recheck access rather than keep displaying a denied snapshot.
          search.clear(pageKey);
          grid?.refresh();
        }
        throw issue;
      });
      const current = latest.current;
      const state = app.appStore.getState();
      const scope = customSearchScope(state.navigation.current, definition.gridId, state.dataContext, getAccountUserId(), getAccountSessionRevision(), app.parent.contextKey);
      if (signal.aborted || scope !== pageKey || current.custom.pageKey !== pageKey || current.custom.search.activeKey !== activeKey || current.app.urlNavigation.isPending() || current.app.directoryGridRef.current !== grid) throw new DOMException('Search scope changed.', 'AbortError');
      if (snapshot !== JSON.stringify([grid?.getState() ?? current.app.pageGridState ?? bsInitialGridState([]), state.navigation.current.listSearchText, state.preferences.dateTime.timeZone])) throw Error('Grid filters or preferences changed. Please search again.');
      cancelCustomNavbarIntent(current.app);
      resetCustomGridPage(current.app);
      search.apply(pageKey, { ...encodeApplied(definition, draft), ...(protectedContext ? { contextJson: JSON.stringify(protectedContext) } : {}) }, { totalCount: response.Data.TotalCount, ids: [] });
      search.close();
    }} />;
}
