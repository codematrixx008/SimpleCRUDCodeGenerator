const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { settingsTestLoader } = require('./settings-test-loader.cjs');
const { formPreferencesStorageKey: key, loadFormPreferences: load, saveFormPreferences: save,
  normalizeFormPreferences: normalize, DEFAULT_FORM_PREFERENCES: defaults, resolveFormControlDefaults: resolve } =
  settingsTestLoader()(path.resolve(__dirname, '../src/framework/state/formPreferences.ts'));

function withStorage(action) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, value),
  } });
  try { action(values); }
  finally { if (old) Object.defineProperty(globalThis, 'localStorage', old); else delete globalThis.localStorage; }
}

const a = key('/api', 'main', 1);
const b = key('/api', 'main', 2);
const custom = { layout: 'vertical', controlSize: 'lg', labelCol: 5, showErrorMessages: true };

test('form defaults and normalization preserve existing horizontal appearance and error policy', () => {
  assert.deepEqual(normalize(null), defaults);
  assert.deepEqual(normalize({ controlSize: ['lg'], labelCol: [3] }), defaults);
  assert.deepEqual(normalize({ layout: 'bad', controlSize: 'big', labelCol: '3', showErrorMessages: 1 }), defaults);
  assert.deepEqual(resolve(defaults), { layout: 'horizontal', showErrorMessages: false });
  assert.deepEqual(resolve(custom), { layout: 'vertical', size: 'lg', showErrorMessages: true });
});

test('same account reloads; different accounts and instance scopes never share storage', () => withStorage(() => {
  save(custom, a);
  assert.deepEqual(load(a), custom);
  assert.deepEqual(load(b), defaults);
  assert.deepEqual(load(key('/other-api', 'main', 1)), defaults);
  assert.deepEqual(load(key('/api', 'other', 1)), defaults);
  save({ ...defaults, layout: 'horizontal' }, b);
  // Simulate a late old-store write to the immutable A key.
  save({ ...custom, labelCol: 2 }, a);
  assert.equal(load(b).layout, 'horizontal');
  assert.equal(load(a).labelCol, 2);
}));

test('legacy values are not assigned to an account; guest writes cannot persist', () => withStorage(values => {
  values.set('app_form_preferences_v1', JSON.stringify(custom));
  values.set('smartoffice_poc_form_preferences_v1', JSON.stringify(custom));
  assert.deepEqual(load(a), defaults);
  assert.equal(key('/api', 'main', 0), undefined);
  assert.equal(key('/api', 'main', -1), undefined);
  assert.equal(key('/api', 'main', NaN), undefined);
  assert.deepEqual(load(), defaults);
  save(custom);
  assert.equal(values.size, 2);
}));

test('malformed JSON and inaccessible storage fall back without throwing', () => withStorage(values => {
  values.set(a, '{');
  assert.deepEqual(load(a), defaults);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
  assert.deepEqual(load(a), defaults);
  assert.doesNotThrow(() => save(custom, a));
}));

test('bootstrap captures explicit account and instance rather than mutable global account', () => {
  const calls = [];
  let globalUser = 99;
  const environment = { baseUrl: '/api', scopeKey: 'main' };
  const load = settingsTestLoader({
    '../../framework/state/store': { createAppStore: (...args) => { calls.push(args); return args; } },
    '../../framework/userContext/accountSession': { getAccountUserId: () => globalUser },
    './environment': { readAppEnvironment: () => environment },
  });
  const { bootstrapAppStore } = load(path.resolve(__dirname, '../src/app/config/bootstrap.ts'));
  bootstrapAppStore(undefined, 1);
  globalUser = 2;
  bootstrapAppStore(undefined, 2);
  bootstrapAppStore(undefined, 0);
  assert.equal(calls[0][1].scopeKey, 'main:1');
  assert.equal(calls[0][3], a);
  assert.equal(calls[1][3], b);
  assert.equal(calls[2][3], undefined);
  const storeSource = require('node:fs').readFileSync(path.resolve(__dirname, '../src/framework/state/store.ts'), 'utf8');
  assert.match(storeSource, /loadFormPreferences\(formStorageKey\)/);
  assert.match(storeSource, /saveFormPreferences\(form, formStorageKey\)/);
});
