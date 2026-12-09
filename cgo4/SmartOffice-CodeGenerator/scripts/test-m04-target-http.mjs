import assert from 'node:assert/strict';
import { randomUUID, webcrypto } from 'node:crypto';

// Test the freshly generated target, not the Code Generator API. Never run against production.
// The operator must explicitly verify that the target API uses the disposable SQL database.
if (!process.argv.includes('--disposable-test-db')) {
  throw new Error('Explicit --disposable-test-db is required after verifying the target connection string.');
}
const base = new URL(process.env.M04_TARGET_API_URL ?? 'http://127.0.0.1:5089/');
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Only a loopback development API is permitted.');
assert(['http:', 'https:'].includes(base.protocol) && !base.username && !base.password && !base.search && !base.hash && base.pathname === '/', 'Use the API origin only.');
const userCode = process.env.M04_TEST_USER;
const password = process.env.M04_TEST_PASSWORD;
const isoCode = process.env.M04_TEST_UNUSED_ISO;
const fixture = process.argv.includes('--p14-fixture');
assert(userCode && password && (fixture || /^[A-Z]{2}$/.test(isoCode ?? '')), 'Set M04_TEST_USER, M04_TEST_PASSWORD and (for the reviewed pair) an unused uppercase M04_TEST_UNUSED_ISO.');
const cookies = new Map();
let token;
let loggedIn = false;
const created = [];
const subtle = webcrypto.subtle;
const b64 = value => Buffer.from(value).toString('base64');

async function request(path, method = 'GET', body, expected = [200]) {
  const headers = { Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join('; ') };
  if (method !== 'GET') {
    assert(token, 'Request verification token is missing.');
    headers['X-CSRF-Token'] = token;
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(new URL(path, base), {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(30000),
  });
  for (const entry of response.headers.getSetCookie()) {
    const [pair] = entry.split(';');
    const separator = pair.indexOf('=');
    if (separator < 1) continue;
    const key = pair.slice(0, separator), value = pair.slice(separator + 1);
    if (value) cookies.set(key, value); else cookies.delete(key);
  }
  assert(expected.includes(response.status), `${method} ${path}: expected ${expected.join('/')}, received ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
async function refreshToken() {
  token = (await request('/api/auth/antiforgery')).token;
  assert(typeof token === 'string' && token.length > 0);
}
async function login() {
  await refreshToken();
  const challenge = await request('/api/auth/credential-challenge', 'POST', { operation: 'login' });
  const publicKey = await subtle.importKey('spki', Buffer.from(challenge.publicKey, 'base64'), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const rawKey = webcrypto.getRandomValues(new Uint8Array(32));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify({ userCode, password, rememberMe: false, operation: 'login', challengeId: challenge.challengeId }));
  try {
    const key = await subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt']);
    const wrappedKey = await subtle.encrypt('RSA-OAEP', publicKey, rawKey);
    const encrypted = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, plaintext));
    const account = await request('/api/auth/login', 'POST', { challengeId: challenge.challengeId, keyId: challenge.keyId,
      wrappedKey: b64(wrappedKey), iv: b64(iv), ciphertext: b64(encrypted.slice(0, -16)), tag: b64(encrypted.slice(-16)) });
    loggedIn = true;
    assert(account.userId > 0, 'Login response missing account identity.');
    await refreshToken();
    assert.equal((await request('/api/auth/me')).userId, account.userId);
  } finally { rawKey.fill(0); plaintext.fill(0); }
}
async function crud(module, input, gridId, versioned = false) {
  const route = `/api/${module}`;
  const added = await request(route, 'POST', input, [201]);
  assert(Number.isInteger(added.id) && added.id > 0, 'Create response missing record ID.');
  const item = { route: `${route}/${added.id}`, deleted: false };
  created.push(item);
  const current = await request(item.route);
  assert.equal(current.name, input.name);
  const patch = { name: `${input.name} updated` };
  if (versioned) {
    assert(typeof current.rowVersion === 'string' && Buffer.from(current.rowVersion, 'base64').length === 8);
    patch.rowVersion = current.rowVersion;
  }
  const changed = await request(item.route, 'PATCH', patch);
  assert.equal(changed.name, patch.name);
  if (versioned) {
    assert.notEqual(changed.rowVersion, current.rowVersion);
    await request(item.route, 'PATCH', patch, [409]);
  }
  assert.equal((await request(item.route)).name, patch.name);
  assert(Array.isArray((await request(`${route}/options`)).items), 'Options envelope missing.');
  const grid = await request('/api/grids/query', 'POST', { GridId: gridId, PageNumber: 1, PageSize: 10 });
  assert.equal(grid.GridId, gridId);
  assert(Array.isArray(grid.Data?.Rows), 'Grid response missing rows.');
  await request(item.route, 'DELETE');
  item.deleted = true;
  await request(item.route, 'GET', undefined, [404]);
}
async function fixtureAcceptance(suffix) {
  async function create(module, input) {
    const route = `/api/${module}`;
    const result = await request(route, 'POST', input, [201]);
    assert(Number.isInteger(result.id) && result.id > 0);
    created.push({ route: `${route}/${result.id}`, deleted: false });
    return result;
  }
  const first = await create('fixtureCategories', { name: `P14 A ${suffix}` });
  const second = await create('fixtureCategories', { name: `P14 B ${suffix}` });
  const productA = await create('fixtureProducts', { name: `P14 P1 ${suffix}`, categoryId: first.id, relatedProductId: null });
  const productB = await create('fixtureProducts', { name: `P14 P2 ${suffix}`, categoryId: second.id, relatedProductId: null });
  await crud('fixtureCustomers', { name: `P14 C ${suffix}` }, 1903);
  const related = await request('/api/options/query', 'POST', { sources: [
    { requestKey: 'a', sourceKey: 'fixtureProducts', mode: 'list', filters: { categoryId: first.id } },
    { requestKey: 'b', sourceKey: 'fixtureProducts', mode: 'resolve', filters: { categoryId: second.id }, selectedValues: [productA.id, productB.id] },
    { requestKey: 'c', sourceKey: 'fixtureCategories', mode: 'list' },
  ] });
  const [a, b, c] = related.sources;
  assert.equal(a.status, 'ok'); assert.equal(b.status, 'ok'); assert.equal(c.status, 'ok');
  assert(a.items.some(i => i.id === productA.id) && !a.items.some(i => i.id === productB.id));
  assert.deepEqual(b.items.map(i => i.id), [productB.id]);
  assert(c.items.some(i => i.id === first.id));
  await request('/api/options/query', 'POST', { sources: [{ requestKey: 'missing', sourceKey: 'fixtureProducts', mode: 'list' }] }, [400]);
  for (const [gridId, rowId] of [[1901, first.id], [1902, productA.id]]) {
    const grid = await request('/api/grids/query', 'POST', { GridId: gridId, PageNumber: 1, PageSize: 10, Search: suffix });
    assert.equal(grid.GridId, gridId);
    assert(grid.Data.Rows.some(row => Number(row[String(gridId === 1901 ? 99010 : 99020)]) === rowId));
  }
  const changed = await request(`/api/fixtureProducts/${productB.id}`, 'PATCH', { categoryId: first.id, relatedProductId: productA.id });
  assert.equal(changed.relatedProductId, productA.id);
  console.log('PASS: synthetic CRUD, GridID, filtered central options, resolve isolation and missing-parent rejection.');
}
try {
  await login();
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
  if (fixture) await fixtureAcceptance(suffix);
  else {
  const options = await request('/api/countries/options');
  assert(Array.isArray(options.items));
  assert(!options.items.some(item => item.isoCode === isoCode), 'Choose an unused ISO code. No existing record will be modified.');
  await crud('countries', { isoCode, name: `M04 ${suffix}`, isActive: true }, 1013);
  await crud('departments', { code: `M04-${suffix}`, name: `M04 ${suffix}`, isActive: true, cityName: null, category: null }, 1011, true);
  console.log('PASS: encrypted login, cookie/CSRF session, Country and Department CRUD, options, GridID and stale rowVersion rejection.');
  }
} finally {
  // Delete only records created by this invocation. Retain failures for explicit operator review.
  for (const item of created.reverse().filter(item => !item.deleted)) {
    try { await request(item.route, 'DELETE', undefined, [200, 404]); }
    catch { console.error(`Cleanup failed for test record ${item.route}; inspect the disposable database.`); process.exitCode = 1; }
  }
  if (loggedIn) {
    try { await request('/api/auth/logout', 'POST', {}, [204]); }
    catch { console.error('Test logout failed.'); process.exitCode = 1; }
  }
}
