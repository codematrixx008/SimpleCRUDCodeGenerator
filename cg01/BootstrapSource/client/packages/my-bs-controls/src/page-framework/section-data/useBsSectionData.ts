import { useCallback, useEffect, useRef, useState } from 'react';

export type BsSectionLoadMode = 'on-mount' | 'on-expand' | 'manual';
interface BsSectionDataOptions<T> {
  /** Includes owner/module/record ID. A new key must never display another owner's data. */
  scopeKey: string;
  load: (signal: AbortSignal) => Promise<T>;
  initialData: T;
  enabled?: boolean;
  expanded?: boolean;
  mode?: BsSectionLoadMode;
  onError?: (error: Error) => void;
}
interface BsSectionDataState<T> {
  key: string;
  value: T;
  loading: boolean;
  ready: boolean;
  error: Error | null;
}
/** Independent collection loader; supports cancellation, owner isolation and explicit reload. */
export function useBsSectionData<T>({ scopeKey, load, initialData, enabled = true,
  expanded = true, mode = 'on-mount', onError }: BsSectionDataOptions<T>) {
  const request = useRef(0);
  const loadedKey = useRef<string | null>(null);
  const loader = useRef(load);
  loader.current = load;
  const initial = useRef(initialData);
  initial.current = initialData;
  const reporter = useRef(onError);
  reporter.current = onError;
  const [state, setState] = useState<BsSectionDataState<T>>({
    key: scopeKey, value: initialData, loading: false, ready: false, error: null,
  });
  const current = state.key === scopeKey ? state : {
    key: scopeKey, value: initialData, loading: false, ready: false, error: null,
  };
  const reload = useCallback(async (signal?: AbortSignal) => {
    if (!enabled || !scopeKey.trim() || signal?.aborted) return null;
    const id = ++request.current;
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    setState(s => ({ ...s, key: scopeKey, value: s.key === scopeKey ? s.value : initial.current,
      loading: true, ready: false, error: null }));
    try {
      const next = await loader.current(controller.signal);
      if (controller.signal.aborted || id !== request.current) return null;
      loadedKey.current = scopeKey;
      setState({ key: scopeKey, value: next, loading: false, ready: true, error: null });
      return next;
    } catch (cause) {
      if (controller.signal.aborted || id !== request.current) return null;
      const error = cause instanceof Error ? cause : new Error(String(cause));
      setState({ key: scopeKey, value: initial.current, loading: false, ready: false, error });
      reporter.current?.(error);
      return null;
    } finally {
      signal?.removeEventListener('abort', abort);
    }
  }, [enabled, scopeKey]);
  useEffect(() => {
    const controller = new AbortController();
    // Request invalidation must happen before a late response from a previous owner resolves.
    request.current += 1;
    if (enabled && scopeKey.trim() && loadedKey.current !== scopeKey &&
      (mode === 'on-mount' || (mode === 'on-expand' && expanded)))
      void reload(controller.signal);
    return () => { controller.abort(); request.current += 1; };
  }, [enabled, scopeKey, mode, expanded, reload]);
  return {
    data: current.value, loading: current.loading, ready: current.ready,
    error: current.error, reload: () => reload(),
  };
}
