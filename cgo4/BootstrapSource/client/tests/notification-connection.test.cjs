const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { settingsTestLoader } = require('./settings-test-loader.cjs');

// Exercise the real, dependency-free TypeScript module without a browser bundler.
const load = settingsTestLoader();
const { createNotificationConnection, notificationRetryDelay } = load(
  path.join(__dirname, '../src/app/notifications/notificationConnection.ts'),
);
const settle = () => new Promise(resolve => setImmediate(resolve));

test('retry delays vary within bounded intervals and exhaust', () => {
  assert.equal(notificationRetryDelay(0, () => 0), 750);
  assert.equal(notificationRetryDelay(0, () => 0.99), 1245);
  assert.equal(notificationRetryDelay(5, () => 0.99), 30000);
  assert.equal(notificationRetryDelay(6), undefined);
});

test('failed starts exhaust, foreground recovery gets fresh token, and disconnect starts one retry', async () => {
  let available = false;
  let ready = 0;
  let disconnected = 0;
  let closed;
  const scheduled = new Map();
  const statuses = [];
  const retries = [];
  const connector = createNotificationConnection(async (callback, retry) => {
    closed = callback;
    retries.push(retry);
    return { async start() { if (!available) throw Error('negotiation failed'); }, async stop() {} };
  }, status => statuses.push(status), () => ready++, () => disconnected++, {
    set(callback) { const id = Symbol(); scheduled.set(id, callback); return id; },
    clear(id) { scheduled.delete(id); },
  });
  await connector.start();
  for (let index = 0; index < 6; index++) {
    assert.equal(scheduled.size, 1);
    const [[id, next]] = scheduled;
    scheduled.delete(id);
    next();
    await settle();
  }
  assert.equal(statuses.at(-1), 'exhausted');
  assert.equal(scheduled.size, 0);
  assert.deepEqual(retries, [false, true, true, true, true, true, true]);
  available = true;
  connector.resume();
  connector.resume();
  await settle();
  assert.equal(ready, 1);
  assert.equal(retries.at(-1), true);
  closed();
  closed();
  assert.equal(disconnected, 1);
  assert.equal(scheduled.size, 1);
  connector.stop();
  assert.equal(scheduled.size, 0);
});

test('cleanup during a pending setup stops the stale connection before it starts', async () => {
  let finish;
  let calls = 0;
  let stopped = 0;
  const connector = createNotificationConnection(() => new Promise(resolve => { finish = resolve; }),
    () => {}, () => {}, () => {});
  const pending = connector.start();
  connector.stop();
  finish({ async start() { calls++; }, async stop() { stopped++; } });
  await pending;
  assert.equal(calls, 0);
  assert.equal(stopped, 1);
});
