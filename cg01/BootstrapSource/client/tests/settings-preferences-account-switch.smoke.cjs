// Run only against a fresh disposable SQL/API environment with two active standalone test users.
const assert = require('node:assert/strict');
const { client } = require('./account-test.cjs');

async function expect(pending, status) {
  const result = await pending;
  assert.equal(result.status, status, `Expected HTTP ${status}, received ${result.status}`);
  return result;
}

async function main() {
  assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1', 'Use a disposable database only.');
  const credentials = ['A', 'B'].map(key => {
    const code = process.env[`PTS_SETTINGS_USER_${key}`];
    const password = process.env[`PTS_SETTINGS_PASSWORD_${key}`];
    assert.ok(code && password, `Configure disposable account ${key} credentials.`);
    return [code, password];
  });
  const browserCookieJar = client();
  const route = '/account/preferences';
  const header = 'X-Preference-Account';
  const loginA = await expect(browserCookieJar.login(...credentials[0]), 200);
  const a = String(loginA.value.userId);
  const first = await expect(browserCookieJar.request(route, { headers: { [header]: a } }), 200);
  assert.equal(first.headers.get(header), a);
  const unchanged = await expect(browserCookieJar.request(route, { headers: { [header]: a, 'If-None-Match': first.headers.get('etag') } }), 304);
  assert.equal(unchanged.headers.get(header), a);
  // Reuse the same cookie jar, representing a second tab replacing the browser cookie.
  // login() also renews CSRF for B; a stale expected A must still fail with a valid B token.
  const loginB = await expect(browserCookieJar.login(...credentials[1]), 200);
  const b = String(loginB.value.userId);
  assert.notEqual(a, b);
  const before = await expect(browserCookieJar.request(route, { headers: { [header]: b } }), 200);
  for (const [method, endpoint, body] of [
    ['GET', route, undefined], ['PATCH', route, { 'grid.cellWrap': !before.value.values['grid.cellWrap'] }],
    ['DELETE', route + '/grid.cellWrap', undefined],
  ]) {
    for (const expected of [a, '', `0${b}`, `${b}, ${b}`]) {
      const rejected = await expect(browserCookieJar.request(endpoint, { method, body, headers: { [header]: expected } }), 409);
      assert.equal(rejected.value.code, 'PREFERENCE_ACCOUNT_CHANGED');
    }
  }
  const stale304 = await expect(browserCookieJar.request(route, { headers: { [header]: a, 'If-None-Match': before.headers.get('etag') } }), 409);
  assert.equal(stale304.value.code, 'PREFERENCE_ACCOUNT_CHANGED');
  const after = await expect(browserCookieJar.request(route, { headers: { [header]: b } }), 200);
  assert.deepEqual(after.value, before.value);
  assert.equal(after.headers.get('etag'), before.headers.get('etag'));
  assert.equal((await expect(browserCookieJar.request(route), 200)).headers.get(header), b);
  await expect(browserCookieJar.request(route, { method: 'PATCH', verify: false, headers: { [header]: b }, body: {} }), 400);
  const prior = before.value.overrides.includes('notification.quietHours') ? before.value.values['notification.quietHours'] : null;
  try {
    for (const value of ['off', '22:00-07:00']) {
      const saved = await expect(browserCookieJar.request(route, { method: 'PATCH', headers: { [header]: b }, body: { 'notification.quietHours': value } }), 200);
      assert.equal(saved.headers.get(header), b);
      assert.equal(saved.value.values['notification.quietHours'], value);
    }
    for (const value of [{}, '07:00-07:00', '25:00-07:00']) {
      await expect(browserCookieJar.request(route, { method: 'PATCH', headers: { [header]: b }, body: { 'notification.quietHours': value } }), 422);
    }
    const reset = await expect(browserCookieJar.request(route + '/notification.quietHours', { method: 'DELETE', headers: { [header]: b } }), 200);
    assert.equal(reset.headers.get(header), b);
    assert.ok(!reset.value.overrides.includes('notification.quietHours'));
  } finally {
    await expect(browserCookieJar.request(route, { method: 'PATCH', headers: { [header]: b }, body: { 'notification.quietHours': prior } }), 200);
  }
  const swaggerUrl = process.env.PTS_TEST_SWAGGER_URL;
  assert.ok(swaggerUrl, 'Provide the actual generated OpenAPI JSON URL for the disposable API.');
  const swaggerResponse = await fetch(swaggerUrl);
  assert.equal(swaggerResponse.status, 200);
  const swagger = await swaggerResponse.json();
  const patch = swagger.paths['/api/account/preferences'].patch;
  const schema = patch.requestBody.content['application/json'].schema;
  const quiet = schema.properties['notification.quietHours'];
  assert.equal(quiet.type, 'string');
  assert.equal(quiet.nullable, true);
  assert.ok(!(schema.required || []).includes('notification.quietHours'));
  assert.notEqual(quiet.additionalProperties, true);
  assert.ok(patch.parameters.some(parameter => parameter.name === header));
  assert.ok(swagger.paths['/api/account/preferences'].get.responses['304'].headers[header]);
  await expect(browserCookieJar.request('/auth/logout', { method: 'POST', body: {} }), 204);
  await expect(browserCookieJar.request(route, { headers: { [header]: b } }), 401);
  console.log('PASS: shared-cookie account-switch HTTP guard, valid CSRF, unchanged B snapshot, quiet hours, Swagger, logout.');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
