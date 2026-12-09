import { useCallback, useMemo } from 'react';
import { bsSearchScope, useBsModuleSearch, type BsSearchCriteria, type BsSearchResult } from 'my-bs-controls';
import { useFrameworkRuntime } from '../runtime/FrameworkRuntimeProvider';
import { requestScopedCollectionPage } from '../data/context/scopedCollectionQuery';
import { scopedModuleRecords } from '../data/context/appContextRelations';
import { registeredModules } from '../registry/moduleRegistry';
import { moduleListLeaf, moduleSearchOwner } from './moduleSearchRegistry';
import { matchesRecordSearch } from './searchAdapters';
export type ModuleSearchRunners = Readonly<Record<string, (criteria: BsSearchCriteria, signal: AbortSignal) => Promise<BsSearchResult>>>;
export function useModuleSearchDialog(runners: ModuleSearchRunners = {}) {
  const app = useFrameworkRuntime();
  const { activeKey, applied, apply, close } = useBsModuleSearch();
  const candidates = useMemo(() => registeredModules.flatMap(module => {
    const list = moduleListLeaf(module);
    if (!list) return [];
    const owner = moduleSearchOwner(module, app.navigation.contextIds, app.navigation.recordId);
    return [{ module, list, key: bsSearchScope(module.id, list.id, `${app.dataContext.source}:${app.dataContext.scopeKey}`, owner) }];
  }), [app.navigation.contextIds, app.dataContext.source, app.dataContext.scopeKey]);
  const selected = candidates.find(item => item.key === activeKey);
  const run = useCallback(async (criteria: BsSearchCriteria, signal: AbortSignal): Promise<BsSearchResult> => {
    if (!selected) throw Error('Search module is no longer available.');
    const { module, list, key } = selected;
    let result: BsSearchResult;
    const runner = runners[String(module.id)];
    if (runner) {
      result = await runner(criteria, signal);
    } else if (module.contextRelations?.length && app.dataContext.source === 'server') {
      const response = await requestScopedCollectionPage({
        moduleId: Number(module.id), contextIds: app.navigation.contextIds ?? {},
        scopeKey: app.dataContext.scopeKey, baseUrl: app.dataContext.baseUrl,
        criteria,
      }, 0, 1, signal);
      result = { totalCount: response.totalCount, ids: response.rows.map(row => String(row.id)) };
    } else {
      const rows = app.store.modules[module.dataKey] ?? [];
      const scoped = module.contextKey ? scopedModuleRecords(rows, module.contextKey, app.navigation.contextIds ?? {}) : rows;
      const matches = scoped.filter(row => matchesRecordSearch(row as Record<string, unknown>, criteria));
      result = { totalCount: matches.length, ids: matches.slice(0, 1).map(row => String(row.id)) };
    }
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const detail = module.children.find(page => page.kind === 'details' && (page.requiresRecord || page.allowsCreate));
    const goDetail = result.totalCount === 1 && result.ids.length === 1 && Boolean(detail);
    const target = goDetail ? detail! : list;
    const ok = await app.navigateTo(app.workspace, module.id, target.id,
      goDetail ? result.ids[0] : undefined);
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (!ok) throw Error('Navigation was canceled; the previously applied search is unchanged.');
    apply(key, criteria, result);
    // Old grid user filters are preserved; only reset the current list pagination.
    app.setPageGridStates(previous => {
      const current = previous[app.pageGridKey];
      return current ? { ...previous, [app.pageGridKey]: { ...current, page: 0 } } : previous;
    });
    close();
    return result;
  }, [selected, app, runners, apply, close]);
  return { selected, applied, run, close };
}
