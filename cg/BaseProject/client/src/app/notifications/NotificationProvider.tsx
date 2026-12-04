import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getAccountRequestToken,
  getAccountSessionRevision,
  getAccountUserId,
} from '../../framework/userContext/accountSession';
import { useAccountPreferences } from '../auth/AccountPreferencesProvider';
import { applicationApiUrl } from '../config/runtimeEnv';
import {
  getNotificationRestriction,
  getNotificationSummary,
  type NotificationItem,
  type NotificationSummary,
} from './notificationApi';
import {
  createNotificationConnection,
  type NotificationConnectionStatus,
} from './notificationConnection';
import { StrictNotificationLock } from './StrictNotificationLock';
import { API_SAFE_READS_AVAILABLE_EVENT } from '../connectivity/ApiConnectivityProvider';

interface NotificationState {
  summary: NotificationSummary | null;
  blocking: NotificationItem | null;
  restrictionStale: boolean;
  revision: number;
  live: boolean;
  connectionStatus: NotificationConnectionStatus;
  refresh: () => void;
}

const Context = createContext<NotificationState | null>(null);
const REFRESH_INTERVAL = 45_000;
const LIVE_HINT_WINDOW = 150;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [summary, setSummary] = useState<NotificationSummary | null>(null);
  const [blocking, setBlocking] = useState<NotificationItem | null>(null);
  const [restrictionStale, setRestrictionStale] = useState(false);
  const [restrictionChecked, setRestrictionChecked] = useState(false);
  const [connectionStatus, setConnectionStatus] =
    useState<NotificationConnectionStatus>('connecting');
  const [revision, setRevision] = useState(0);
  const { refresh: refreshPreferences } = useAccountPreferences();
  const refresh = useCallback(() => setRevision((current) => current + 1), []);

  const activeRefresh = useRef<AbortController | null>(null);
  const refreshPending = useRef(false);

  useEffect(
    () => () => {
      activeRefresh.current?.abort();
      activeRefresh.current = null;
      refreshPending.current = false;
    },
    [],
  );

  useEffect(() => {
    const userId = getAccountUserId();
    const sessionRevision = getAccountSessionRevision();
    if (!userId) return;
    // A denied page read can emit another refresh hint. Keep the restriction
    // request alive so those hints cannot indefinitely cancel the lock check.
    if (activeRefresh.current) {
      refreshPending.current = true;
      return;
    }
    const request = new AbortController();
    activeRefresh.current = request;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]);
    const current = () =>
      !request.signal.aborted &&
      getAccountUserId() === userId &&
      getAccountSessionRevision() === sessionRevision;
    const summaryRequest = getNotificationSummary(signal)
      .then((value) => {
        if (current()) setSummary(value);
      })
      .catch(() => {
        /* Keep the last summary until the next successful check. */
      });
    const restrictionRequest = getNotificationRestriction(signal)
      .then((value) => {
        if (!current()) return;
        setBlocking(value.item);
        setRestrictionChecked(true);
        setRestrictionStale(false);
      })
      .catch(() => {
        if (current()) setRestrictionStale(true);
      });
    void Promise.allSettled([summaryRequest, restrictionRequest]).then(() => {
      if (activeRefresh.current !== request) return;
      activeRefresh.current = null;
      if (current() && refreshPending.current) {
        refreshPending.current = false;
        refresh();
      }
    });
  }, [revision, refresh]);

  useEffect(() => {
    const userId = getAccountUserId();
    const sessionRevision = getAccountSessionRevision();
    if (!userId) return;
    const hubUrl = new URL(
      `${applicationApiUrl}/notifications/hub`,
      window.location.origin,
    );
    let disposed = false;
    let lastForeground = Date.now();
    let pendingInboxHint: number | undefined;
    const isCurrent = () =>
      !disposed && getAccountUserId() === userId && getAccountSessionRevision() === sessionRevision;
    const refreshInbox = () => {
      if (isCurrent()) refresh();
    };
    const refreshAccount = () => {
      if (isCurrent()) refreshPreferences();
    };
    function queueInboxRefresh() {
      if (!isCurrent() || pendingInboxHint !== undefined) return;
      pendingInboxHint = window.setTimeout(() => {
        pendingInboxHint = undefined;
        refreshInbox();
      }, LIVE_HINT_WINDOW);
    }

    const connection = createNotificationConnection(
      async (closed, retry) => {
        if (!isCurrent() || hubUrl.origin !== window.location.origin)
          throw Error('Notification connection unavailable.');
        const token = await getAccountRequestToken(retry);
        if (!isCurrent()) throw Error('Notification session changed.');
        const hub = new HubConnectionBuilder()
          .withUrl(hubUrl.toString(), { headers: { 'X-CSRF-Token': token }, withCredentials: true })
          .configureLogging(LogLevel.None)
          .build();
        hub.on('InboxChanged', queueInboxRefresh);
        hub.on('UserPreferencesChanged', refreshAccount);
        hub.on('PreferenceDefaultsChanged', refreshAccount);
        hub.onclose(closed);
        return { start: () => hub.start(), stop: () => hub.stop() };
      },
      (status) => {
        if (isCurrent()) setConnectionStatus(status);
      },
      () => {
        refreshInbox();
        refreshAccount();
      },
      refreshInbox,
    );

    function onForeground() {
      if (document.visibilityState === 'visible' && Date.now() - lastForeground >= 2_000) {
        lastForeground = Date.now();
        refreshInbox();
      }
    }
    function onFocus() {
      onForeground();
      connection.resume();
    }
    function onOnline() {
      connection.resume();
      refreshInbox();
      refreshAccount();
    }
    const poll = window.setInterval(onForeground, REFRESH_INTERVAL);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('pts-notification-action-required', refreshInbox);
    window.addEventListener(API_SAFE_READS_AVAILABLE_EVENT, refreshInbox);
    document.addEventListener('visibilitychange', onForeground);
    void connection.start();
    return () => {
      disposed = true;
      window.clearInterval(poll);
      if (pendingInboxHint !== undefined) window.clearTimeout(pendingInboxHint);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pts-notification-action-required', refreshInbox);
      window.removeEventListener(API_SAFE_READS_AVAILABLE_EVENT, refreshInbox);
      document.removeEventListener('visibilitychange', onForeground);
      connection.stop();
    };
  }, [refresh, refreshPreferences]);

  return (
    <Context.Provider
      value={{
        summary,
        blocking,
        restrictionStale,
        revision,
        live: connectionStatus === 'live',
        connectionStatus,
        refresh,
      }}
    >
      {!restrictionChecked || blocking?.lockMode === 'ApplicationFullLock' ? (
        <StrictNotificationLock
          key={blocking?.id ?? 'initial'}
          item={blocking?.lockMode === 'ApplicationFullLock' ? blocking : null}
          stale={restrictionStale}
          refresh={refresh}
        />
      ) : (
        children
      )}
    </Context.Provider>
  );
}

export function useNotifications() {
  const state = useContext(Context);
  if (!state) throw Error('NotificationProvider is missing.');
  return state;
}
