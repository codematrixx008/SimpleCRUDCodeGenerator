import { useCallback, useEffect, useRef, useState } from 'react';
import type { BsEnterpriseGridDataSource, BsEnterpriseGridFilterModel, BsEnterpriseGridRow, BsEnterpriseScrollMode, BsEnterpriseSortRule, BsEnterpriseAcceptedPage } from '../../core/types';
import { hasMoreRows } from './scrolling';
import { appendPagedWindow, prependPagedWindow } from './pageWindow';
import { lastValidPage } from './viewport';

type Direction = 'replace' | 'next' | 'previous';
export interface RemoteResult<T extends BsEnterpriseGridRow> {
  rows: T[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  totalCount?: number;
  hasMore: boolean;
  hasPrevious: boolean;
  firstPage: number;
  nextPage: number;
}
const initial = <T extends BsEnterpriseGridRow>(): RemoteResult<T> => ({
  rows: [], status: 'idle', error: null, hasMore: true,
  hasPrevious: false, firstPage: 0, nextPage: 0
});
/**
 * Remote pagination and bounded bidirectional infinite window.
 * - Only maxPages pages live in grid state; old IDs remain in the independent selection state.
 * - Query changes abort obsolete requests and reset page window.
 * - Scroll positions are absolute; the renderer uses firstPage * pageSize as a top spacer.
 */
export function useRemoteRows<T extends BsEnterpriseGridRow>({ dataSource, onPageAccepted, onPageError, getRowKey, mode, page, pageSize, sort, filters, search, reloadKey, restorePage = 0, viewportQueryKey, maxPages = 24 }: {
  dataSource?: BsEnterpriseGridDataSource<T>;
  onPageAccepted?: (event: BsEnterpriseAcceptedPage<T>) => void;
  onPageError?: (event:{request: import('../../core/types').BsEnterpriseGridPageRequest; error:unknown}) => void;
  mode: BsEnterpriseScrollMode; page: number; pageSize: number;
  getRowKey?: (row: T) => string | number;
  sort: BsEnterpriseSortRule[]; filters: BsEnterpriseGridFilterModel; search: string; reloadKey: number; restorePage?: number; viewportQueryKey?: string; maxPages?: number;
}) {
  const [result, setResult] = useState<RemoteResult<T>>(initial);
  const generation = useRef(0), inFlight = useRef(false), controller = useRef<AbortController | null>(null);
  const lastQuery = useRef<{identity:string;source:typeof dataSource;reloadKey:number}|null>(null);
  // A new callback reference with the same identity semantics must not reload
  // pages or discard selection. Always read the current Grid key selector.
  const rowKey = useRef(getRowKey); rowKey.current = getRowKey;
  const acceptedListener = useRef(onPageAccepted); acceptedListener.current = onPageAccepted;
  const errorListener = useRef(onPageError); errorListener.current = onPageError;
  const lastAttempt = useRef<{ page: number; direction: Direction } | null>(null);
  const current = useRef(result); current.current = result;
  // The current restoration target is read only when the query/source/reload effect starts.
  // Scrolling must never be a dependency of the request effect.
  const restoreTarget = useRef(restorePage); restoreTarget.current = restorePage;
  const queryKey = JSON.stringify({ sort, filters, search, pageSize, reloadKey, viewportQueryKey });
  const paginationPage = mode === 'pagination' ? page : 0;
  // Reload tokens deliberately do not affect identity: a same-query Refresh may
  // retain its current rows/count, whereas a new page/filter/source may not.
  const dataIdentity = JSON.stringify({ mode, paginationPage, pageSize, sort, filters, search, viewportQueryKey });
  const request = useCallback(async (targetPage: number, direction: Direction) => {
    if (!dataSource || inFlight.current) return;
    inFlight.current = true;
    lastAttempt.current = { page: targetPage, direction };
    const ticket = generation.current, abort = new AbortController();
    controller.current = abort;
    setResult(old => ({ ...old, status: 'loading', error: null }));
    const baseRequest = { page: targetPage, pageSize, sort, filters, search, signal: abort.signal, refreshToken: reloadKey };
    try {
      let payload = await dataSource.loadPage(baseRequest);
      // A shrinking result may make a saved deep page invalid. Clamp once using
      // the returned total, without fetching the skipped intermediate pages.
      if (mode === 'infinite' && direction === 'replace' && payload.totalCount != null &&
          targetPage > lastValidPage(payload.totalCount, pageSize) && !abort.signal.aborted && ticket === generation.current) {
        targetPage = lastValidPage(payload.totalCount, pageSize);
        baseRequest.page = targetPage;
        lastAttempt.current = {page: targetPage, direction};
        payload = await dataSource.loadPage(baseRequest);
      }
      if (abort.signal.aborted || ticket !== generation.current) return;
      if (!Array.isArray(payload.rows)) throw new Error('Grid source must return an array of rows.');
      if (mode === 'pagination' && payload.totalCount == null) throw new Error('Numbered server pagination requires totalCount.');
      setResult(old => {
        if (direction === 'replace') {
          return {
            rows: payload.rows, status: 'ready', error: null, totalCount: payload.totalCount,
            firstPage: targetPage, nextPage: targetPage + 1, hasPrevious: mode === 'infinite' && targetPage > 0,
            hasMore: hasMoreRows(payload.rows.length, targetPage, pageSize, payload.totalCount, payload.hasMore)
          };
        }
        const window = { rows: old.rows, firstPage: old.firstPage, nextPage: old.nextPage };
        if (direction === 'next') {
          const next = appendPagedWindow(window, payload.rows, targetPage, pageSize, maxPages, rowKey.current);
          return {
            ...next, status: 'ready', error: null,
            totalCount: payload.totalCount ?? old.totalCount,
            hasPrevious: next.firstPage > 0,
            hasMore: hasMoreRows(payload.rows.length, targetPage, pageSize, payload.totalCount ?? old.totalCount, payload.hasMore)
          };
        }
        const next = prependPagedWindow(window, payload.rows, targetPage, pageSize, maxPages, rowKey.current);
        return {
          ...next, status: 'ready', error: null,
          totalCount: payload.totalCount ?? old.totalCount,
          hasPrevious: targetPage > 0,
          hasMore: next.nextPage < old.nextPage || old.hasMore
        };
      });
      // Call from a microtask after the accepted payload has been scheduled into grid state.
      // Repeat generation/abort checks: navigation may have superseded this request.
      const acceptedRequest = baseRequest;
      void Promise.resolve().then(() => {
        if (abort.signal.aborted || ticket !== generation.current) return;
        // A malformed record key or optional observer must never break the List loader.
        try {
          const id = payload.totalCount === 1 && payload.rows.length === 1
            ? rowKey.current?.(payload.rows[0]) : undefined;
          acceptedListener.current?.({request: acceptedRequest, rows: payload.rows,
            totalCount:payload.totalCount, rowId:id === undefined ? undefined : String(id)});
        } catch (issue) {
          console.error('Grid accepted-page observer failed:', issue);
        }
      });
    } catch (error) {
      if (!abort.signal.aborted && ticket === generation.current) {
        setResult(old => ({ ...old, status: 'error', error: error instanceof Error ? error.message : 'Could not load grid data' }));
        try { errorListener.current?.({request:baseRequest,error}); }
        catch (issue) { console.error('Grid page-error observer failed:', issue); }
      }
    } finally {
      if (ticket === generation.current) inFlight.current = false;
      if (controller.current === abort) controller.current = null;
    }
  }, [dataSource, mode, queryKey, pageSize, maxPages]);

  useEffect(() => {
    generation.current += 1;
    controller.current?.abort(); inFlight.current = false;
    const sameQuery = lastQuery.current?.identity === dataIdentity && lastQuery.current?.source === dataSource;
    lastQuery.current = {identity:dataIdentity,source:dataSource,reloadKey};
    setResult(old => sameQuery
      ? {...old,status:'loading',error:null}
      : {...initial<T>(),status:'loading'});
    if (dataSource) void request(mode === 'infinite' ? restoreTarget.current : paginationPage, 'replace');
    return () => { generation.current += 1; controller.current?.abort(); inFlight.current = false; };
  }, [dataSource, request, paginationPage, dataIdentity]);
  const loadNext = useCallback(() => {
    if (mode !== 'infinite' || !dataSource || inFlight.current) return;
    const snapshot = current.current;
    if (!snapshot.hasMore || snapshot.status !== 'ready') return;
    void request(snapshot.nextPage, 'next');
  }, [mode, dataSource, request]);
  const loadPrevious = useCallback(() => {
    if (mode !== 'infinite' || !dataSource || inFlight.current) return;
    const snapshot = current.current;
    if (!snapshot.hasPrevious || snapshot.status !== 'ready') return;
    void request(snapshot.firstPage - 1, 'previous');
  }, [mode, dataSource, request]);
  const retry = useCallback(() => {
    if (inFlight.current || !dataSource || !lastAttempt.current) return;
    void request(lastAttempt.current.page, lastAttempt.current.direction);
  }, [dataSource, request]);
  const jumpToPage = useCallback((targetPage: number) => {
    if (mode !== 'infinite' || !dataSource) return;
    generation.current += 1; controller.current?.abort(); inFlight.current = false;
    void request(Math.max(0, targetPage), 'replace');
  }, [mode, dataSource, request]);
  // On the render where a query changes (before its effect starts), never show
  // previous-query rows even for one frame. Source/owner changes are isolated.
  const visibleResult = lastQuery.current?.identity === dataIdentity && lastQuery.current?.source === dataSource
    ? lastQuery.current.reloadKey === reloadKey ? result : {...result,status:'loading' as const}
    : {...initial<T>(),status:dataSource ? 'loading' as const : 'idle' as const};
  return { ...visibleResult, loadNext, loadPrevious, retry, jumpToPage };
}
