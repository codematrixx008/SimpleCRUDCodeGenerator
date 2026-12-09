import { BsButtonControl } from 'my-bs-controls';
import { useBsMessages } from 'my-bs-controls';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BsSearchDialog, bsSearchScope, useBsModuleSearch } from 'my-bs-controls';
import type { BsGridChooserMetadata } from 'my-bs-controls/enterprise-grid';
import { useFrameworkRuntime } from '../../../framework/runtime/FrameworkRuntimeProvider';
import { GridQueryProvider } from '../../../framework/gridById/gridQuery.provider';
import { toNumericRequest } from '../../../framework/gridById/gridQuery.mapping';
import { moduleListLeaf, moduleSearchOwner } from '../../../framework/search/moduleSearchRegistry';
import { gridIdForSearch, readNumericSearchCriteria } from '../../../framework/search/gridSearchRegistry';
import { GridIdSearchMetadataProvider } from '../../../framework/search/GridIdSearchForm';
import type { BsSearchCriteria } from 'my-bs-controls';

/** Module Search is independent of the Grid's existing column-header Filters. */
export function AppModuleSearchDialog() {
  const uiText = useBsMessages();
  const app = useFrameworkRuntime();
  const search = useBsModuleSearch();
  const module = app.parent;
  const list = moduleListLeaf(module);
  const gridId = gridIdForSearch(module.key);
  const expectedKey = list && bsSearchScope(
    module.id,
    list.id,
    `${app.dataContext.source}:${app.dataContext.scopeKey}`,
    moduleSearchOwner(module, app.navigation.contextIds, app.navigation.recordId),
  );
  const open = Boolean(search.activeKey && search.activeKey === expectedKey && gridId !== null);
  const [metadata, setMetadata] = useState<BsGridChooserMetadata | null>(null);
  const [loadError, setLoadError] = useState('');

  // #region 01 - Approved numeric table/column metadata
  useEffect(() => {
    if (!open || gridId === null) return;
    const controller = new AbortController();
    setMetadata(null);
    setLoadError('');
    void GridQueryProvider.chooserMetadata(gridId, controller.signal)
      .then(setMetadata)
      .catch(error => { if (!controller.signal.aborted) setLoadError(String(error)); });
    return () => controller.abort();
  }, [open, gridId]);
  // #endregion

  const definition = useMemo(() => ({
    title: `Search ${module.label}`,
    initialCriteria: { expression: '' },
    loadForm: () => import('../../../framework/search/GridIdSearchForm').then(result => ({ default: result.default })),
  }), [module.id, module.label]);

  // #region 02 - Run approved numeric query; preserve existing Grid filters
  const runSearch = useCallback(async (criteria: BsSearchCriteria, signal: AbortSignal) => {
    if (!open || gridId === null || !list || !expectedKey) throw Error('Search page is no longer active');
    const parsed = readNumericSearchCriteria(criteria, gridId);
    if (!parsed || parsed.Advanced.Rules.length === 0) {
      throw Error('Add at least one search condition, or use Clear Search to remove the previous search.');
    }
    const view = app.pageGridState;
    const query = toNumericRequest(gridId, {
      page: 0,
      pageSize: 1,
      sort: view?.sort ?? [],
      filters: view?.filters ?? { columns: {}, advanced: { id: 'root', combinator: 'and', rules: [] } },
      search: view?.search ?? '',
    });
    const response = await GridQueryProvider.query({ ...query, IncludeSchema: true, Criteria: parsed }, signal);
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    // Search results stay on the List. Single-result auto-navigation is not appropriate
    // while the user may be editing multiple search conditions.
    const navigated = await app.navigateTo(app.workspace, module.id, list.id);
    if (!navigated || signal.aborted) throw Error('Search navigation was cancelled');
    search.apply(expectedKey, criteria, {
      totalCount: response.Data.TotalCount,
      ids: [], // Search keeps the user in the List; it never auto-opens a single result.
    });
    app.setPageGridStates(previous => {
      const current = previous[app.pageGridKey];
      return current ? { ...previous, [app.pageGridKey]: { ...current, page: 0 } } : previous;
    });
    search.close();
    return { totalCount: response.Data.TotalCount, ids: [] };
  }, [open, gridId, expectedKey, list, app, module.id, search]);
  // #endregion

  if (!open || gridId === null || !expectedKey) return null;
  if (loadError) return (
    <div className="bs-search-backdrop">
      <div className="bs-search-dialog" role="alert">
        <p>{loadError}</p>
        <BsButtonControl variant="secondary" type="button" onClick={search.close}>{uiText("Close", "Close")}</BsButtonControl>
      </div>
    </div>
  );
  if (!metadata) return <div className="bs-search-backdrop"><div role="status" className="bs-search-dialog">{uiText('LoadingSearchColumns', 'Loading Search columns…')}</div></div>;
  return (
    <GridIdSearchMetadataProvider metadata={metadata}>
      <BsSearchDialog
        key={`${expectedKey}:${gridId}`}
        definition={definition}
        appliedCriteria={search.applied[expectedKey]?.criteria}
        onRun={runSearch}
        onClose={search.close}
      />
    </GridIdSearchMetadataProvider>
  );
}
