const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { settingsTestLoader } = require('./settings-test-loader.cjs');

const load = settingsTestLoader();
const auth = path.resolve(__dirname, '../src/app/auth');
const { accountPreferencesCacheKey, readAccountPreferencesCache, writeAccountPreferencesCache } = load(path.join(auth, 'accountPreferencesCache.ts'));
const { accountDisplayPreferences, parsePreferenceETag, parsePreferencesSnapshot } = load(path.join(auth, 'accountPreferencesSnapshot.ts'));
const { createAccountPreferencesSync } = load(path.join(auth, 'accountPreferencesSync.ts'));

const snapshot = (version, language = 'en') => ({
  etag: `W/"${version}"`,
  overrides: [],
  values: {
    'ui.language': language,
    'format.date': 'default', 'format.time': 'default', 'format.timeZone': 'UTC', 'format.numericAlignment': 'right',
    'grid.density': 'normal', 'grid.cellWrap': false, 'grid.horizontalLines': true,
    'grid.verticalLines': true, 'grid.verticalAlign': 'top',
  },
});

test('Preference cache is scoped, validated and tolerant of unavailable storage', () => {
  const stored = new Map();
  let writes = 0;
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => stored.get(key),
      setItem(key, value) { writes++; stored.set(key, value); },
    },
  });
  try {
    const key = accountPreferencesCacheKey('/api', 'demo', 7);
    const other = accountPreferencesCacheKey('/api', 'demo', 8);
    const anotherScope = accountPreferencesCacheKey('/api', 'other', 7);
    const next = snapshot('current', 'hi');
    writeAccountPreferencesCache(key, next);
    writeAccountPreferencesCache(key, next);
    assert.equal(writes, 1);
    assert.deepEqual(readAccountPreferencesCache(key), next);
    assert.equal(readAccountPreferencesCache(anotherScope), undefined);
    stored.set(other, stored.get(key));
    assert.equal(readAccountPreferencesCache(other), undefined);
    stored.set(key, '{garbage');
    assert.equal(readAccountPreferencesCache(key), undefined);
    stored.set(key, JSON.stringify({ cacheFormat: 1, scope: key, ...next, values: { 'ui.language': 'hi' } }));
    assert.equal(readAccountPreferencesCache(key), undefined);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true, get() { throw Error('storage blocked'); },
    });
    assert.equal(readAccountPreferencesCache(key), undefined);
    assert.doesNotThrow(() => writeAccountPreferencesCache(key, next));
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('Snapshot validation supports a previous API without Number Alignment', () => {
  const previous = snapshot('previous', 'hi');
  delete previous.values['format.numericAlignment'];
  assert.equal(parsePreferencesSnapshot(previous, null), undefined);
  const parsed = parsePreferencesSnapshot(previous, null, true);
  assert.equal(accountDisplayPreferences(parsed).numericAlignment, 'right');
  assert.equal(accountDisplayPreferences(parsed).uiLanguage, 'hi');
  assert.equal(parsePreferenceETag('unquoted'), null);
  assert.equal(parsePreferenceETag('W/"quoted"'), 'W/"quoted"');
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const settled = () => new Promise(resolve => setImmediate(resolve));

function coordinator(initial, extra = {}) {
  const reads = [];
  const writes = [];
  const accepted = [];
  const failures = [];
  const sync = createAccountPreferencesSync({
    initial,
    isCurrent: () => true,
    read(etag, signal) {
      const request = deferred();
      reads.push({ ...request, etag, signal });
      return request.promise;
    },
    write(changes, signal) {
      const request = deferred();
      writes.push({ ...request, changes, signal });
      return request.promise;
    },
    accept: next => accepted.push(next),
    readFailed: (_error, hasSnapshot) => failures.push(hasSnapshot),
    isAccessDenied: error => error.status === 401,
    writeFailed: () => failures.push('write'),
    writeSucceeded: () => {},
    ...extra,
  });
  return { sync, reads, writes, accepted, failures };
}

test('A warm read coalesces signals, reuses the snapshot on 304 and handles access rejection', async () => {
  const start = snapshot('initial');
  const { sync, reads, accepted, failures } = coordinator(start);
  sync.refresh();
  sync.refresh();
  assert.deepEqual(reads.map(request => request.etag), [start.etag]);
  reads[0].resolve(null);
  await settled();
  assert.equal(sync.version(), start.etag);
  assert.deepEqual(accepted, []);
  sync.refresh();
  reads[1].reject(Error('offline'));
  await settled();
  assert.deepEqual(failures, [true]);
  sync.refresh();
  reads[2].reject({ status: 401 });
  await settled();
  assert.deepEqual(failures, [true, false]);
  assert.equal(sync.version(), undefined);
  sync.dispose();
});

test('A cold 304 requests an unconditional snapshot once', async () => {
  const { sync, reads, accepted } = coordinator();
  sync.refresh();
  reads[0].resolve(null);
  await settled();
  assert.deepEqual(reads.map(request => request.etag), [null, null]);
  reads[1].resolve(snapshot('cold'));
  await settled();
  assert.deepEqual(accepted, [snapshot('cold')]);
  sync.dispose();
});

test('Invalidations during a read skip its stale result and share a follow-up', async () => {
  const initial = snapshot('initial');
  const { sync, reads, accepted } = coordinator(initial);
  sync.refresh();
  sync.invalidate();
  sync.invalidate();
  reads[0].resolve(snapshot('superseded'));
  await settled();
  assert.deepEqual(accepted, []);
  assert.deepEqual(reads.map(request => request.etag), [initial.etag, initial.etag]);
  reads[1].resolve(snapshot('latest', 'hi'));
  await settled();
  assert.deepEqual(accepted, [snapshot('latest', 'hi')]);
  sync.dispose();
});

test('Writes drop stale reads, serialize with each other and defer invalidation until committed', async () => {
  const { sync, reads, writes, accepted } = coordinator(snapshot('initial'));
  sync.refresh();
  sync.update({ 'ui.language': 'hi' });
  sync.update({ 'format.numericAlignment': 'center' });
  sync.refresh();
  await settled();
  assert.equal(reads[0].signal.aborted, true);
  assert.equal(writes.length, 1);
  reads[0].resolve(snapshot('stale'));
  writes[0].resolve(snapshot('write-one', 'hi'));
  await settled();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].changes, { 'format.numericAlignment': 'center' });
  assert.equal(reads.length, 1);
  const final = snapshot('write-two', 'hi');
  writes[1].resolve(final);
  await settled();
  assert.equal(reads[1].etag, final.etag);
  reads[1].resolve(null);
  await settled();
  assert.deepEqual(accepted.map(item => item.etag), ['W/"write-one"', 'W/"write-two"']);
  sync.dispose();
});

test('A session change ignores pending and queued writes', async () => {
  let current = true;
  const { sync, writes, accepted } = coordinator(snapshot('initial'), { isCurrent: () => current });
  sync.update({ 'ui.language': 'hi' });
  sync.update({ 'format.time': '12h' });
  await settled();
  current = false;
  sync.dispose();
  assert.equal(writes[0].signal.aborted, true);
  writes[0].resolve(snapshot('previous-login', 'hi'));
  await settled();
  assert.equal(writes.length, 1);
  assert.deepEqual(accepted, []);
});
