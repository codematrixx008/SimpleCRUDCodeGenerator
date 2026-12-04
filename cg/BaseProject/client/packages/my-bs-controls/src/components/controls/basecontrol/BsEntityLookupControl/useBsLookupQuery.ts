import { useEffect, useMemo, useRef, useState } from 'react';
import { matchesOption, type BsOptionColumn } from '../BsOptionTable/BsOptionTable';
import { bsLookupFilterKey, bsLookupNormalizeItems, bsLookupSameId } from './lookupUtils';
import type {
  BsLookupFilters, BsLookupItem, BsLookupPage, BsLookupQuerySource, BsLookupSelection, BsLookupSort,
} from './types';

const emptyPage: BsLookupPage = { items: [], totalCount: 0 };

function localPage(items: BsLookupItem[], text: string, page: number, pageSize: number, sort?: BsLookupSort, columns?: readonly BsOptionColumn[]) {
  const searchText = text.toLowerCase();
  const matches = items.filter(item => columns
    ? matchesOption({ value: item.id, label: item.text, cells: item.cells }, text.toLocaleLowerCase(), columns)
    : item.text.toLowerCase().includes(searchText));
  const field = sort?.field;
  if (field === 'id' || field === 'text') {
    const direction = sort?.direction === 'desc' ? -1 : 1;
    matches.sort((a, b) => direction * String(a[field]).localeCompare(String(b[field]), undefined, { numeric: true }));
  }
  return { items: matches.slice(page * pageSize, (page + 1) * pageSize), totalCount: matches.length };
}

export function useBsLookupPage(
  source: BsLookupQuerySource | undefined,
  clientItems: BsLookupItem[],
  request: { open: boolean; text: string; page: number; pageSize: number; filters: BsLookupFilters; sort?: BsLookupSort; revision: number; columns?: readonly BsOptionColumn[] },
) {
  const { open, page, pageSize, filters, sort, columns } = request;
  const text = request.text.trim();
  const filterKey = bsLookupFilterKey(filters);
  const sortField = sort?.field;
  const sortDirection = sort?.direction;
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(current => current + 1);
  const remote = source?.mode === 'server' ? source : undefined;
  const requestKey = JSON.stringify([open, text, page, pageSize, filterKey, sortField, sortDirection, attempt, request.revision]);
  const [response, setResponse] = useState<{
    source: typeof remote; key: string; result?: BsLookupPage; error?: string;
  }>();

  useEffect(() => {
    if (!open || !remote) return;
    const controller = new AbortController();
    const requestFilters = { ...filtersRef.current };
    const timer = setTimeout(async () => {
      try {
        const result = await remote.search({
          text, page, pageSize, filters: requestFilters, signal: controller.signal,
          sort: sortField && sortDirection ? { field: sortField, direction: sortDirection } : undefined,
        });
        if (!Number.isSafeInteger(result.totalCount) || result.totalCount < 0) {
          throw new Error('Invalid lookup total count.');
        }
        const items = bsLookupNormalizeItems(result.items);
        if (!controller.signal.aborted) {
          setResponse({ source: remote, key: requestKey, result: { items, totalCount: result.totalCount } });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResponse({
            source: remote, key: requestKey,
            error: error instanceof Error ? error.message : 'Lookup search failed.',
          });
        }
      }
    }, text ? 250 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, remote, text, page, pageSize, requestKey, sortField, sortDirection]);

  const local = useMemo(() => source?.mode === 'client' && open
    ? localPage(clientItems, text, page, pageSize,
      sortField && sortDirection ? { field: sortField, direction: sortDirection } : undefined, columns)
    : emptyPage,
  [source, open, clientItems, text, page, pageSize, sortField, sortDirection, columns]);

  const current = response && response.source === remote && response.key === requestKey ? response : undefined;
  return {
    result: remote ? current?.result ?? emptyPage : local,
    loading: Boolean(open && remote && !current),
    error: current?.error,
    retry,
  };
}

export function useBsLookupLabel(
  source: BsLookupQuerySource | undefined, id: BsLookupSelection, picked: BsLookupItem | undefined,
) {
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(current => current + 1);
  const [resolution, setResolution] = useState<{
    source: BsLookupQuerySource; id: BsLookupSelection; attempt: number; item?: BsLookupItem; error?: string;
  }>();
  useEffect(() => {
    if (source?.mode !== 'server' || id === '' || picked) return;
    const controller = new AbortController();
    async function resolve(remote: Extract<BsLookupQuerySource, { mode: 'server' }>) {
      try {
        const item = await remote.resolveById(id, controller.signal);
        if (controller.signal.aborted) return;
        if (item && !bsLookupSameId(item.id, id)) throw new Error('Invalid lookup selection.');
        setResolution({ source: remote, id, attempt, item: item ? bsLookupNormalizeItems([item])[0] : undefined });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResolution({
            source: remote, id, attempt,
            error: error instanceof Error ? error.message : 'Could not load selected record.',
          });
        }
      }
    }
    void resolve(source);
    return () => controller.abort();
  }, [source, id, picked, attempt]);

  const current = resolution && resolution.source === source &&
    resolution.id === id && resolution.attempt === attempt ? resolution : undefined;
  const item = picked ?? (source?.mode === 'client' ? source.items.find(option => bsLookupSameId(option.id, id)) : current?.item);
  const loading = source?.mode === 'server' && id !== '' && !picked && !current;
  return { item, loading, error: current?.error, retry };
}
