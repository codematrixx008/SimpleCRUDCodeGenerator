const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { settingsTestLoader } = require('./settings-test-loader.cjs');
const auth = path.resolve(__dirname, '../src/app/auth');
const header = 'X-Preference-Account';
const mismatch = 'PREFERENCE_ACCOUNT_CHANGED';
const values = {
  'ui.language': 'en', 'format.date': 'default', 'format.time': 'default', 'format.timeZone': 'UTC',
  'format.numericAlignment': 'right', 'grid.density': 'normal', 'grid.verticalAlign': 'top',
  'grid.cellWrap': false, 'grid.horizontalLines': true, 'grid.verticalLines': true, 'notification.quietHours': 'off',
};
const snapshot = { values, overrides: [], etag: 'W/"test"' };
const signal = new AbortController().signal;
const settle = () => new Promise(resolve => setImmediate(resolve));

function apiWith(responder) {
  const calls = [];
  const load = settingsTestLoader({
    '../config/runtimeEnv': { employeeEnvironment: { employeeGridApiUrl: '/api' } },
    '../../framework/userContext/accountSession': { accountFetch: async (url, init) => {
      calls.push({ url, init });
      return responder(url, init);
    } },
  });
  return { ...load(path.join(auth, 'accountPreferencesApi.ts')), calls };
}

function response(id, status = 200) {
  const headers = { ETag: snapshot.etag, ...(id === undefined ? {} : { [header]: String(id) }) };
  return status === 304 ? new Response(null, { status, headers }) : Response.json(snapshot, { status, headers });
}

function isMismatch(error) { return error.status === 409 && error.code === mismatch; }

test('GET and PATCH assert the account and preserve ETag, body and abort signal', async () => {
  const api = apiWith(() => response(7));
  assert.deepEqual(await api.readAccountPreferences(7, snapshot.etag, signal), snapshot);
  assert.deepEqual(await api.updateAccountPreferences(7, { 'ui.language': 'hi' }, signal), snapshot);
  assert.equal(api.calls[0].init.headers[header], '7');
  assert.equal(api.calls[0].init.headers['If-None-Match'], snapshot.etag);
  assert.equal(api.calls[1].init.headers[header], '7');
  assert.equal(api.calls[1].init.method, 'PATCH');
  assert.equal(api.calls[1].init.signal, signal);
  assert.deepEqual(JSON.parse(api.calls[1].init.body), { 'ui.language': 'hi' });
});

test('wrong or absent response identity is rejected on 200 and 304; correct 304 remains valid', async () => {
  for (const id of [8, undefined, '7, 8']) {
    for (const status of [200, 304]) {
      const api = apiWith(() => response(id, status));
      await assert.rejects(api.readAccountPreferences(7, snapshot.etag, signal), isMismatch);
    }
    await assert.rejects(apiWith(() => response(id)).updateAccountPreferences(7, {}, signal), isMismatch);
  }
  assert.equal(await apiWith(() => response(7, 304)).readAccountPreferences(7, snapshot.etag, signal), null);
});

test('server mismatch and ordinary auth/validation/conflict errors remain distinguishable', async () => {
  for (const [status, code] of [[409, mismatch], [409, 'OTHER_CONFLICT'], [401, 'AUTH'], [403, 'DENIED'], [422, 'VALIDATION']]) {
    const api = apiWith(() => Response.json({ code, error: 'Fixture error' }, { status }));
    await assert.rejects(api.updateAccountPreferences(7, {}, signal), error => error.status === status && error.code === code);
  }
});

test('coordinator mismatch terminates pending queue and does not replay rejected writes', async () => {
  const { createAccountPreferencesSync } = settingsTestLoader()(path.join(auth, 'accountPreferencesSync.ts'));
  let rejectWrite, writes = 0, accepted = 0, mismatchCount = 0, failed = 0, reads = 0;
  const sync = createAccountPreferencesSync({
    initial: snapshot, isCurrent: () => true,
    read: async () => { reads++; return snapshot; },
    write: () => { writes++; return new Promise((_, reject) => { rejectWrite = reject; }); },
    accept: () => accepted++, readFailed: () => failed++, writeFailed: () => failed++, writeSucceeded() {},
    isAccessDenied: () => false, isAccountChanged: isMismatch, accountChanged: () => mismatchCount++,
  });
  sync.update({ 'ui.language': 'hi' });
  sync.update({ 'format.date': 'iso' });
  await settle();
  rejectWrite({ status: 409, code: mismatch });
  await settle();
  sync.refresh();
  sync.update({ 'format.time': '12h' });
  await settle();
  assert.deepEqual({ writes, reads, accepted, mismatchCount, failed }, { writes: 1, reads: 0, accepted: 0, mismatchCount: 1, failed: 0 });
  assert.equal(sync.version(), undefined);
});

test('read mismatch clears coordinator snapshot and disables subsequent operations', async () => {
  const { createAccountPreferencesSync } = settingsTestLoader()(path.join(auth, 'accountPreferencesSync.ts'));
  let mismatchCount = 0, accepted = 0, writes = 0;
  const sync = createAccountPreferencesSync({
    initial: snapshot, isCurrent: () => true,
    read: async () => { throw { status: 409, code: mismatch }; },
    write: async () => { writes++; return snapshot; },
    accept: () => accepted++, readFailed: () => assert.fail('mismatch must be terminal'),
    writeFailed: () => assert.fail('unexpected write'), writeSucceeded() {},
    isAccessDenied: () => false, isAccountChanged: isMismatch, accountChanged: () => mismatchCount++,
  });
  sync.refresh();
  await settle();
  sync.update({ 'ui.language': 'hi' });
  await settle();
  assert.deepEqual({ mismatchCount, accepted, writes }, { mismatchCount: 1, accepted: 0, writes: 0 });
  assert.equal(sync.version(), undefined);
});

test('old unverified caches are invalidated; clearing A never clears B', () => {
  const { accountPreferencesCacheKey, readAccountPreferencesCache, writeAccountPreferencesCache, clearAccountPreferencesCache } =
    settingsTestLoader()(path.join(auth, 'accountPreferencesCache.ts'));
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const map = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => map.get(key), setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key),
  } });
  try {
    const a = accountPreferencesCacheKey('/api', 'main', 7), b = accountPreferencesCacheKey('/api', 'main', 8);
    map.set(a, JSON.stringify({ cacheFormat: 1, scope: a, ...snapshot }));
    assert.equal(readAccountPreferencesCache(a), undefined);
    writeAccountPreferencesCache(a, snapshot);
    writeAccountPreferencesCache(b, snapshot);
    assert.deepEqual(readAccountPreferencesCache(a), snapshot);
    clearAccountPreferencesCache(a);
    assert.equal(readAccountPreferencesCache(a), undefined);
    assert.deepEqual(readAccountPreferencesCache(b), snapshot);
  } finally { if (old) Object.defineProperty(globalThis, 'localStorage', old); else delete globalThis.localStorage; }
});
