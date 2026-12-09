import { useEffect, useState } from 'react';
import { BsButtonControl, useBsMessages } from 'my-bs-controls';
import { notificationRequest } from './notificationApi';
import { getAccountSessionRevision } from '../../framework/userContext/accountSession';

interface PushConfig { enabled: boolean; publicKey: string | null }
const path = '/notifications/push';
const worker = '/notification-sw.js';

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const value = key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '=');
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

function subscriptionKeyMatches(subscription: PushSubscription, key: Uint8Array) {
  const serverKey = subscription.options.applicationServerKey;
  if (!serverKey || serverKey.byteLength !== key.length) return false;
  return new Uint8Array(serverKey).every((value, index) => value === key[index]);
}

export function NotificationPushSettings() {
  const text = useBsMessages();
  const supported = window.isSecureContext && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  const [config, setConfig] = useState<PushConfig>();
  const [subscribed, setSubscribed] = useState(false);
  const [pending, setPending] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [feedback, setFeedback] = useState<'denied' | 'failed'>();

  useEffect(() => {
    const request = new AbortController();
    setLoadFailed(false);
    void notificationRequest<PushConfig>(`${path}/config`, 'GET', undefined, request.signal)
      .then(value => { if (!request.signal.aborted) setConfig(value); })
      .catch(() => { if (!request.signal.aborted) setLoadFailed(true); });
    if (supported) void navigator.serviceWorker.getRegistration(worker).then(async registration => {
      const current = registration?.active?.scriptURL.endsWith(worker) && await registration.pushManager.getSubscription();
      if (!request.signal.aborted) setSubscribed(Boolean(current));
    }).catch(() => {});
    return () => request.abort();
  }, [supported, reload]);

  async function enable() {
    if (pending || !config?.publicKey) return;
    const revision = getAccountSessionRevision();
    setPending(true);
    setFeedback(undefined);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setFeedback('denied');
        return;
      }
      if (revision !== getAccountSessionRevision()) return;
      const existing = await navigator.serviceWorker.getRegistration(worker);
      if (existing?.active && !existing.active.scriptURL.endsWith(worker))
        throw Error('Another service worker already owns this scope.');
      await navigator.serviceWorker.register(worker, { scope: '/' });
      const registration = await navigator.serviceWorker.ready;
      const options = { userVisibleOnly: true, applicationServerKey: keyBytes(config.publicKey) };
      let subscription = await registration.pushManager.getSubscription();
      if (revision !== getAccountSessionRevision()) return;
      if (subscription) {
        const renewal = await notificationRequest<{ requiresRenewal: boolean }>(`${path}/subscription/check`, 'POST',
          { endpoint: subscription.endpoint }, AbortSignal.timeout(15_000));
        if (renewal.requiresRenewal || !subscriptionKeyMatches(subscription, options.applicationServerKey)) {
          await notificationRequest(`${path}/subscription`, 'DELETE', { endpoint: subscription.endpoint }, AbortSignal.timeout(15_000));
          await subscription.unsubscribe();
          subscription = null;
        }
      }
      if (revision !== getAccountSessionRevision()) return;
      subscription ??= await registration.pushManager.subscribe(options);
      if (revision !== getAccountSessionRevision()) return;
      const data = subscription.toJSON();
      await notificationRequest(`${path}/subscription`, 'PUT', {
        endpoint: subscription.endpoint, p256dh: data.keys?.p256dh, auth: data.keys?.auth,
      }, AbortSignal.timeout(15_000));
      setSubscribed(true);
    } catch {
      setFeedback('failed');
    } finally {
      setPending(false);
    }
  }

  async function disable() {
    if (pending) return;
    const revision = getAccountSessionRevision();
    setPending(true);
    setFeedback(undefined);
    try {
      const registration = await navigator.serviceWorker.getRegistration(worker);
      const subscription = await registration?.pushManager.getSubscription();
      if (revision !== getAccountSessionRevision()) return;
      if (subscription) {
        await notificationRequest(`${path}/subscription`, 'DELETE', { endpoint: subscription.endpoint }, AbortSignal.timeout(15_000));
        await subscription.unsubscribe();
      }
      setSubscribed(false);
    } catch {
      setFeedback('failed');
    } finally {
      setPending(false);
    }
  }

  if (loadFailed) return <div role="alert"><p>{text('NotificationPushConfigFailed', 'Browser alert settings could not be loaded.')}</p><BsButtonControl variant="secondary" onClick={() => setReload(value => value + 1)}>{text('Retry', 'Retry')}</BsButtonControl></div>;
  if (!config && !subscribed) return <p role="status">{text('NotificationPushLoading', 'Loading browser alert settings…')}</p>;
  if (!config?.enabled && !subscribed) return <p role="status">{text('NotificationPushDeploymentDisabled', 'Browser alerts are not enabled for this deployment.')}</p>;
  if (!supported) return <p className="app-notification-status">
    {text('NotificationPushUnsupported', 'This browser does not support browser alerts.')}
  </p>;
  const denied = Notification.permission === 'denied' || feedback === 'denied';
  return <div className="app-notification-actions app-navbar-card-body">
    {config?.enabled && !denied && <BsButtonControl variant="primary" type="button" className="app-navbar-card-action" disabled={pending} onClick={() => void enable()}>
      {subscribed ? text('NotificationPushRefresh', 'Link browser alerts to this session') : text('NotificationPushEnable', 'Enable browser alerts')}
    </BsButtonControl>}
    {subscribed && <BsButtonControl variant="secondary" type="button" className="app-navbar-card-action" disabled={pending} onClick={() => void disable()}>
      {text('NotificationPushDisable', 'Disable browser alerts')}
    </BsButtonControl>}
    {denied && <p role="status">{text('NotificationPushPermission', 'Allow notifications in your browser settings to enable alerts.')}</p>}
    {feedback === 'failed' && <p role="alert">{text('NotificationPushFailed', 'Browser alerts could not be updated.')}</p>}
  </div>;
}
