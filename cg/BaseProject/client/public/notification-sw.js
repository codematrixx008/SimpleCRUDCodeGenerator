const eventIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validEventId = id => typeof id === 'string' && eventIdPattern.test(id);

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { payload = undefined; }
  const id = payload?.id;
  const title = typeof payload?.appTitle === 'string' && payload.appTitle.length > 0 &&
    payload.appTitle.length <= 80 && !/[\x00-\x1f\x7f]/.test(payload.appTitle) ? payload.appTitle : 'PTS Office';
  event.waitUntil(self.registration.showNotification(title, {
    body: 'Open the app to review a notification.',
    ...(validEventId(id) ? { tag: `pts-notification-${id}`, data: { id } } : {}),
  }));
});

function verifyWindow(client, id) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    function finish(value) {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(value);
    }
    const timeout = setTimeout(() => finish(false), 2_400);
    channel.port1.onmessage = event => finish(event.data === true);
    try {
      client.postMessage({ type: 'VerifyNotificationWindow', id }, [channel.port2]);
    } catch {
      channel.port2.close();
      finish(false);
    }
  });
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const id = event.notification.data?.id;
    if (!validEventId(id)) {
      await self.clients.openWindow('/app?notifications=1');
      return;
    }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const candidates = windows.filter(client => {
      const url = new URL(client.url);
      return url.origin === self.location.origin && (url.pathname === '/' || url.pathname === '/app' || url.pathname.startsWith('/app/'));
    }).slice(0, 16);
    const eligibility = await Promise.all(candidates.map(client => verifyWindow(client, id)));
    const target = candidates.find((_, index) => eligibility[index]);
    if (target) {
      try {
        await target.focus();
        target.postMessage({ type: 'OpenNotifications', id });
        return;
      } catch { /* The selected window closed or became unavailable. */ }
    }
    await self.clients.openWindow(`/app?notifications=1#notification=${id}`);
  })());
});
