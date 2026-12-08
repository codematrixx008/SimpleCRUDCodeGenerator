const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { MessageChannel } = require('node:worker_threads');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const worker = readFileSync(require('node:path').join(__dirname, '../public/notification-sw.js'), 'utf8');
const id = '2df08a03-dcbf-470a-a105-63a9fc93e664';

function loadWorker(windows = []) {
  const handlers = {};
  const calls = [];
  runInNewContext(worker, {
    URL, MessageChannel, setTimeout, clearTimeout,
    self: {
      location: { origin: 'https://employee.example.test' },
      registration: {
        showNotification: async (title, options) => calls.push({ title, ...options }),
      },
      clients: {
        matchAll: async () => windows,
        openWindow: async url => calls.push(url),
      },
      addEventListener: (event, handle) => { handlers[event] = handle; },
    },
  });

  async function dispatch(name, event) {
    let completion;
    handlers[name]({ ...event, waitUntil: value => { completion = value; } });
    await completion;
  }
  return { calls, dispatch };
}

test('push notification exposes fixed preview text and an opaque stable event tag', async () => {
  const { calls, dispatch } = loadWorker();
  await dispatch('push', { data: { json: () => ({ id, body: 'private', url: 'https://elsewhere.example.test' }) } });
  assert.equal(calls[0].tag, `pts-notification-${id}`);
  assert.equal(calls[0].data.id, id);
  assert.equal(calls[0].body, 'Open the app to review a notification.');
  assert.ok(!JSON.stringify(calls).includes('private'));
});

test('push click skips a wrong-account tab and keeps the matching workspace route', async () => {
  const messages = [];
  const wrong = {
    url: 'https://employee.example.test/app',
    postMessage(message, [port]) { assert.equal(message.type, 'VerifyNotificationWindow'); port.postMessage(false); port.close(); },
    async focus() { throw Error('A rejected window must not be focused.'); },
  };
  const right = {
    url: 'https://employee.example.test/app/employee/t/1000/1002/r/1',
    postMessage(message, ports) {
      assert.equal(message.id, id);
      if (message.type === 'VerifyNotificationWindow') {
        const [port] = ports;
        port.postMessage(true);
        port.close();
      } else messages.push(message.type);
    },
    async focus() { messages.push('focus'); },
    async navigate() { throw Error('An open workspace must retain its current route.'); },
  };
  const { calls, dispatch } = loadWorker([wrong, right]);
  await dispatch('notificationclick', { notification: { close() {}, data: { id } } });
  assert.deepEqual(messages, ['focus', 'OpenNotifications']);
  assert.equal(calls.length, 0);
});

test('push click uses an authorized entry path when no window claims the item', async () => {
  const { calls, dispatch } = loadWorker([{ url: 'https://outside.example.test/app' }]);
  await dispatch('notificationclick', { notification: { close() {}, data: { id, url: 'https://untrusted.example.test' } } });
  assert.deepEqual(calls, [`/app?notifications=1#notification=${id}`]);
});

test('legacy push with no event identity cannot focus an existing app window', async () => {
  const { calls, dispatch } = loadWorker([{
    url: 'https://employee.example.test/app',
    async focus() { throw Error('An unidentified item cannot select an account window.'); },
  }]);
  await dispatch('notificationclick', { notification: { close() {}, data: { id: '../../different-site' } } });
  assert.deepEqual(calls, ['/app?notifications=1']);
});

test('push branding is configurable and invalid titles fall back without exposing message content', async () => {
  const { calls, dispatch } = loadWorker();
  await dispatch('push', { data: { json: () => ({ id, appTitle: 'PTS Inventory', body: 'secret' }) } });
  assert.equal(calls[0].title, 'PTS Inventory');
  assert.equal(calls[0].body, 'Open the app to review a notification.');
  await dispatch('push', { data: { json: () => ({ id, appTitle: 'a'.repeat(81) }) } });
  assert.equal(calls[1].title, 'PTS Office');
});
