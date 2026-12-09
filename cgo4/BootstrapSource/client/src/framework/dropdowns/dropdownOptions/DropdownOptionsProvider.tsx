import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiRequest } from '../../data/api/crudApi';
import { getAccountSessionRevision, getAccountUserId, API_MUTATION_COMMITTED_EVENT, type ApiMutationCommitted } from '../../userContext/accountSession';
import { affectedOptionSources } from './dropdownOptionMutationEvents';
import { DropdownOptionsCache } from './DropdownOptionsCache';
import { queryKey, type OptionBatchResult, type OptionQuery, type OptionResult, type SourceKey } from './contracts';
const Context = createContext<{ cache: DropdownOptionsCache; scope: string } | null>(null);
/** Authenticated account-scoped provider. Consumers are independently gated. */
export function DropdownOptionsProvider({ children, scope }: { children: ReactNode; scope: string }) {
  // Include the real account revision and caller's language/representation/permission scope.
  const revision = getAccountSessionRevision();
  const userId = getAccountUserId();
  const scoped = userId > 0 ? `${userId}:${revision}:${scope}` : '';
  const cache = useMemo(() => {
    const instance = new DropdownOptionsCache(async (sources, signal) => {
      if (revision !== getAccountSessionRevision() || userId !== getAccountUserId()) throw new DOMException('Session changed', 'AbortError');
      const result = await apiRequest<OptionBatchResult>('/dropdown-options/query', 'POST', { sources }, { signal });
      if (revision !== getAccountSessionRevision() || userId !== getAccountUserId()) throw new DOMException('Session changed', 'AbortError');
      return result;
    });
    instance.setScope(scoped);
    return instance;
  }, [scoped, revision, userId]);
  useEffect(() => { cache.setScope(scoped); return () => cache.clear(); }, [cache, scoped]);
  useEffect(() => {
    const invalidate = (event: Event) => {
      const detail = (event as CustomEvent<ApiMutationCommitted>).detail;
      if (detail.revision !== revision || revision !== getAccountSessionRevision()) return;
      for (const source of affectedOptionSources(detail.path, detail.method)) cache.invalidate(source);
    };
    window.addEventListener(API_MUTATION_COMMITTED_EVENT, invalidate);
    return () => window.removeEventListener(API_MUTATION_COMMITTED_EVENT, invalidate);
  }, [cache, revision]);
  return <Context.Provider value={{ cache, scope: scoped }}>{children}</Context.Provider>;
}
function useOptionsContext() {
  const context = useContext(Context);
  if (!context) throw Error('DropdownOptionsProvider is required');
  return context;
}
export function useDropdownOptions() { return useOptionsContext().cache; }
export function useDropdownOptionQuery(query: OptionQuery | null, callerIdentity: string, debounceMs?: number) {
  const { cache, scope } = useOptionsContext();
  // Compute identity here, rather than trusting callers to include context and scalar types.
  const [revision, setRevision] = useState(0);
  const identity = JSON.stringify([scope, callerIdentity, revision, query && queryKey(query)]);
  const delay = debounceMs ?? (query?.mode === 'search' ? 250 : 0);
  const [state, setState] = useState<{ identity: string; loading: boolean; result?: OptionResult; error?: unknown }>({ identity: '', loading: false });
  const source: SourceKey | undefined = query?.sourceKey;
  useEffect(() => source ? cache.subscribe(source, () => {
    // Invalidation is not a warm read: do not leave a now-disabled/deleted row selectable.
    setState({ identity: '', loading: false });
    setRevision(r => r + 1);
  }) : undefined, [cache, source]);
  useEffect(() => {
    if (!query || !scope || (query.mode === 'search' && query.searchText.trim().length < 2)) { setState({ identity, loading: false }); return; }
    const controller = new AbortController();
    setState({ identity, loading: true });
    const run = () => { void cache.get(query, controller.signal).then(result => {
      if (!controller.signal.aborted) setState({ identity, loading: false, result });
    }, error => { if (!controller.signal.aborted) setState({ identity, loading: false, error }); }); };
    const timer = delay > 0 ? setTimeout(run, delay) : undefined;
    if (timer === undefined) run();
    return () => { clearTimeout(timer); controller.abort(); };
  }, [cache, identity, revision, delay]);
  const visible: typeof state = state.identity === identity ? state : { identity, loading: Boolean(query && scope) };
  return { ...visible, retry: () => { if (source) cache.invalidate(source); } };
}
