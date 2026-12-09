import { useEffect, useRef, useState } from 'react';
import type { BsEntitySource } from './BsEntityContracts';

/** Supplied data never fetches. Loader results are isolated by provider scope + ID. */
export function useBsEntitySource<TEntity extends object>(source: BsEntitySource<TEntity>, getRecordId?: (record: TEntity) => string | number) {
  const latest = useRef(source); latest.current = source;
  const identity = source.kind === 'byId' ? JSON.stringify([source.scopeKey, source.recordId]) : 'supplied';
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; value?: TEntity; error?: Error }>({ key: '' });
  useEffect(() => {
    const input = latest.current;
    if (input.kind !== 'byId') return;
    const controller = new AbortController();
    let active = true;
    setState({ key: identity });
    void (async () => {
      try {
        const value = await input.load(input.recordId, controller.signal);
        if (!active || controller.signal.aborted) return;
        const key = getRecordId?.(value) ?? (value as { id?: string | number }).id;
        if (key == null || String(key) !== input.recordId) throw new Error('Loaded entity does not match the requested record ID.');
        setState({ key: identity, value });
      } catch (cause) {
        if (active && !controller.signal.aborted)
          setState({ key: identity, error: cause instanceof Error ? cause : new Error(String(cause)) });
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [identity, attempt, getRecordId]);
  if (source.kind === 'supplied') return { record: source.value, loading: false, error: undefined, retry: () => {} };
  const current = state.key === identity ? state : undefined;
  return { record: current?.value, loading: !current?.value && !current?.error,
    error: current?.error, retry: () => setAttempt(value => value + 1) };
}
