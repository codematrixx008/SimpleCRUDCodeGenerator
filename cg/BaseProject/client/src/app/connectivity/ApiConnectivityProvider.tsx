import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { accountFetch, getAccountSessionRevision, getAccountUserId } from '../../framework/userContext/accountSession';
import { API_RECOVERED_EVENT, apiConnectivityMonitor } from '../../framework/connectivity/apiConnectivityMonitor';
import type { ApiConnectivitySnapshot } from '../../framework/connectivity/apiConnectivityState';

/** Only safe GET readers react to this after authenticated session confirmation. */
export const API_SAFE_READS_AVAILABLE_EVENT = 'pts-office-api-safe-reads-available';
const Context = createContext<ApiConnectivitySnapshot | null>(null);

export function ApiConnectivityProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(apiConnectivityMonitor.subscribe, apiConnectivityMonitor.getSnapshot,
    apiConnectivityMonitor.getSnapshot);
  useEffect(() => {
    apiConnectivityMonitor.start(getAccountSessionRevision());
    let disposed = false;
    let recoveryRevision: number | undefined;
    let confirmation: AbortController | undefined;
    const confirmRecovery = () => {
      const revision = recoveryRevision;
      const userId = getAccountUserId();
      if (revision === undefined || revision !== getAccountSessionRevision() || userId <= 0 ||
          apiConnectivityMonitor.getSnapshot().status !== 'online' || confirmation) return;
      const request = new AbortController();
      confirmation = request;
      // Do not remount the application or replay writes. Only confirm the existing session.
      void accountFetch('/api/auth/me', {
        cache: 'no-store', signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
      }).then(async response => {
        if (!response.ok || response.redirected) return;
        const account = await response.json() as { userId?: unknown } | null;
        if (!disposed && !request.signal.aborted && account?.userId === userId &&
            revision === getAccountSessionRevision() && recoveryRevision === revision &&
            apiConnectivityMonitor.getSnapshot().status === 'online') {
          recoveryRevision = undefined;
          window.dispatchEvent(new Event(API_SAFE_READS_AVAILABLE_EVENT));
        }
      }).catch(() => { /* Retain pending confirmation for a later foreground/recovery hint. */ })
        .finally(() => { if (confirmation === request) confirmation = undefined; });
    };
    // No healthy-server polling; a failed session confirmation may retry on a foreground hint.
    const retry = () => {
      if (apiConnectivityMonitor.getSnapshot().status !== 'online') void apiConnectivityMonitor.retry();
      else confirmRecovery();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') retry(); };
    const onRecovered = (event: Event) => {
      const revision = (event as CustomEvent<{ revision: number }>).detail?.revision;
      if (revision !== getAccountSessionRevision()) return;
      confirmation?.abort();
      confirmation = undefined;
      recoveryRevision = revision;
      confirmRecovery();
    };
    window.addEventListener('online', retry);
    window.addEventListener('focus', retry);
    window.addEventListener(API_RECOVERED_EVENT, onRecovered);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', retry);
      window.removeEventListener('focus', retry);
      window.removeEventListener(API_RECOVERED_EVENT, onRecovered);
      document.removeEventListener('visibilitychange', onVisible);
      disposed = true;
      confirmation?.abort();
      apiConnectivityMonitor.stop();
    };
  }, []);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

export function useApiConnectivity(): ApiConnectivitySnapshot {
  const state = useContext(Context);
  if (!state) throw Error('ApiConnectivityProvider is missing.');
  return state;
}
export function retryApiConnectivity(): void { void apiConnectivityMonitor.retry(); }
