import { BsButtonControl } from 'my-bs-controls';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useBsMessages } from 'my-bs-controls';
import { setBsSessionGridAppearance } from 'my-bs-controls/enterprise-grid';
import { normalizeApiFailure } from '../../framework/data/api/apiFailure';
import { useAppDispatch } from '../../framework/state/hooks';
import { DEFAULT_ACCOUNT_DISPLAY_PREFERENCES, setAccountDisplayPreferences } from '../../framework/state/preferencesSlice';
import { getAccountSessionRevision, getAccountUserId, SESSION_EXPIRED_EVENT } from '../../framework/userContext/accountSession';
import { API_SAFE_READS_AVAILABLE_EVENT } from '../connectivity/ApiConnectivityProvider';
import { PREFERENCE_ACCOUNT_CHANGED, readAccountPreferences, updateAccountPreferences } from './accountPreferencesApi';
import { clearAccountPreferencesCache, readAccountPreferencesCache, writeAccountPreferencesCache } from './accountPreferencesCache';
import { accountDisplayPreferences, accountGridAppearance, type PreferenceChanges, type PreferencesSnapshot } from './accountPreferencesSnapshot';
import { createAccountPreferencesSync } from './accountPreferencesSync';

interface PreferencesControl {
  quietHours: string | undefined;
  update: (changes: PreferenceChanges) => void;
  refresh: () => void;
  overrides: readonly string[];
  error: boolean;
}

interface Props {
  children: ReactNode;
  userId: number;
  cacheKey: string;
  initial?: PreferencesSnapshot;
}

const FOREGROUND_REFRESH_INTERVAL = 15_000;
const Context = createContext<PreferencesControl | null>(null);

export function AccountPreferencesProvider({ children, userId, cacheKey, initial }: Props) {
  const dispatch = useAppDispatch();
  const text = useBsMessages();
  const [snapshot, setSnapshot] = useState(initial);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const coordinator = useRef<ReturnType<typeof createAccountPreferencesSync>>();

  useLayoutEffect(() => {
    setBsSessionGridAppearance(initial ? accountGridAppearance(initial) : undefined);
    return () => setBsSessionGridAppearance(undefined);
  }, [initial]);

  useEffect(() => {
    const revision = getAccountSessionRevision();
    const isAccessDenied = (error: unknown) => {
      const { status } = normalizeApiFailure(error);
      return status === 401 || status === 403;
    };
    const sync = createAccountPreferencesSync({
      initial,
      isCurrent: () => getAccountUserId() === userId && getAccountSessionRevision() === revision,
      read: (etag, signal) => readAccountPreferences(userId, etag, signal),
      write: (changes, signal) => updateAccountPreferences(userId, changes, signal),
      isAccountChanged: error => normalizeApiFailure(error).code === PREFERENCE_ACCOUNT_CHANGED,
      accountChanged() {
        clearAccountPreferencesCache(cacheKey);
        setSnapshot(undefined);
        setBsSessionGridAppearance(undefined);
        dispatch(setAccountDisplayPreferences(DEFAULT_ACCOUNT_DISPLAY_PREFERENCES));
        // Existing local session-expired path discards stale UI, without logging out the shared cookie.
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      },
      accept(next) {
        dispatch(setAccountDisplayPreferences(accountDisplayPreferences(next)));
        setBsSessionGridAppearance(accountGridAppearance(next));
        setSnapshot(next);
        writeAccountPreferencesCache(cacheKey, next);
        setLoadFailed(false);
      },
      isAccessDenied,
      readFailed(error, hasSnapshot) {
        if (isAccessDenied(error)) {
          setSnapshot(undefined);
          setBsSessionGridAppearance(undefined);
          dispatch(setAccountDisplayPreferences(DEFAULT_ACCOUNT_DISPLAY_PREFERENCES));
        }
        if (!hasSnapshot) setLoadFailed(true);
      },
      writeFailed: () => setSaveFailed(true),
      writeSucceeded: () => setSaveFailed(false),
    });
    coordinator.current = sync;

    function onForeground() {
      if (document.visibilityState === 'visible' && Date.now() - sync.lastCheck() >= FOREGROUND_REFRESH_INTERVAL) {
        sync.refresh();
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key !== cacheKey) return;
      if (readAccountPreferencesCache(cacheKey)?.etag !== sync.version()) sync.invalidate();
    }

    window.addEventListener('storage', onStorage);
    window.addEventListener('online', sync.refresh);
    window.addEventListener(API_SAFE_READS_AVAILABLE_EVENT, sync.refresh);
    window.addEventListener('focus', onForeground);
    document.addEventListener('visibilitychange', onForeground);
    sync.refresh();
    return () => {
      coordinator.current = undefined;
      sync.dispose();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('online', sync.refresh);
      window.removeEventListener(API_SAFE_READS_AVAILABLE_EVENT, sync.refresh);
      window.removeEventListener('focus', onForeground);
      document.removeEventListener('visibilitychange', onForeground);
    };
  }, [cacheKey, dispatch, initial, userId]);

  const refresh = useCallback(() => coordinator.current?.invalidate(), []);
  function update(changes: PreferenceChanges) {
    if (!Object.keys(changes).length) return;
    setSaveFailed(false);
    coordinator.current?.update(changes);
  }

  if (!snapshot) {
    return (
      <main className="auth-status">
        {loadFailed ? <>
          <p role="alert">{text('LoadSettingsFailed', 'Could not load your settings.')}</p>
          <BsButtonControl variant="primary" type="button" className="btn btn-primary" onClick={() => {
            setLoadFailed(false);
            coordinator.current?.refresh();
          }}>{text('Retry', 'Retry')}</BsButtonControl>
        </> : <p role="status">{text('LoadingSettings', 'Loading settings…')}</p>}
      </main>
    );
  }

  return <Context.Provider value={{ update, refresh, quietHours: typeof snapshot.values['notification.quietHours'] === 'string' ? snapshot.values['notification.quietHours'] : undefined, overrides: snapshot.overrides, error: saveFailed }}>
    {children}
  </Context.Provider>;
}

export function useAccountPreferences() {
  const preferences = useContext(Context);
  if (!preferences) throw Error('AccountPreferencesProvider is missing.');
  return preferences;
}
