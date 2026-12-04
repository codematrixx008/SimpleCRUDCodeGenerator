import { useMemo } from 'react';
import { useBsModuleSearch } from 'my-bs-controls';
import type { ApplicationRuntime } from '../../runtime/useApplicationRuntime';
import { getAccountSessionRevision, getAccountUserId } from '../../userContext/accountSession';
import { resolveCustomSearchForms } from './customSearchRegistry';
import { customDialogKey, customSearchScope } from './customSearchScope';
import { decodeApplied } from './customSearchCriteria';
import { consumeSearchIntent, peekSearchIntent, searchExecutionScope, searchIntentKey } from '../topNav/services/searchIntent';

export function cancelCustomNavbarIntent(app: ApplicationRuntime) {
  const current = app.appStore.getState();
  const navigation = current.navigation.current;
  const armed = peekSearchIntent(searchIntentKey(navigation, searchExecutionScope(current.dataContext, getAccountUserId(), getAccountSessionRevision())), navigation.listSearchText ?? '');
  if (armed) consumeSearchIntent(armed.tag);
}

export function resetCustomGridPage(app: ApplicationRuntime) {
  const grid = app.directoryGridRef.current;
  if (grid) grid.setState({ page: 0, selectedRowIds: [], viewport: undefined });
  else if (app.pageGridState) app.updatePageGridState({ ...app.pageGridState, page: 0, selectedRowIds: [], viewport: undefined });
}

export function useCustomSearch(app: ApplicationRuntime) {
  const search = useBsModuleSearch();
  const forms = useMemo(() => resolveCustomSearchForms(app.parent, app.leaf, app.workspace), [app.parent, app.leaf, app.workspace]);
  const pageKey = forms.length && app.dataContext.source === 'server' && app.routeReady && getAccountUserId() > 0
    ? customSearchScope(app.navigation, forms[0].gridId, app.dataContext, getAccountUserId(), getAccountSessionRevision(), app.parent.contextKey) : '';
  const stored = search.applied[pageKey]?.criteria;
  const applied = useMemo(() => decodeApplied(forms, stored), [forms, stored]);
  const activeForm = pageKey ? forms.find(form => customDialogKey(pageKey, form.id) === search.activeKey) : undefined;
  const isCurrent = () => {
    const current = app.appStore.getState();
    return Boolean(pageKey && forms.length && !app.urlNavigation.isPending() &&
      customSearchScope(current.navigation.current, forms[0].gridId, current.dataContext, getAccountUserId(), getAccountSessionRevision(), app.parent.contextKey) === pageKey);
  };
  return {
    forms: pageKey ? forms : [], pageKey, applied, activeForm, search,
    open: (id: string) => {
      if (isCurrent() && forms.some(form => form.id === id && (app.directoryGridRef.current || form.contextAdapter))) search.open(customDialogKey(pageKey, id));
    },
    clear: () => {
      if (!isCurrent()) return;
      cancelCustomNavbarIntent(app);
      resetCustomGridPage(app);
      search.clear(pageKey);
    },
  };
}
