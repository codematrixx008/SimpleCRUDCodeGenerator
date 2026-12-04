const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { chromium } = require('playwright');
const { randomUUID } = require('node:crypto');
const { client, signIn } = require('./account-test.cjs');

async function expect(promise, status) {
  const response = await promise;
  assert.equal(response.status, status, JSON.stringify(response.value));
  return response;
}

async function main() {
  assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
  const a = client();
  const b = client();
  const guest = client();
  await expect(guest.request('/employees/1', { headers: { 'X-PTS-Demo-UserId': '1' } }), 401);
  await expect(guest.request('/auth/login', { method: 'POST', body: {}, verify: false }), 400);
  const first = await expect(a.login('EMP-001'), 200);
  const second = await expect(b.login('EMP-002'), 200);
  assert.equal(first.value.employeeId, 1);
  assert.equal(second.value.employeeId, 2);
  assert.notEqual(first.value.userId, second.value.userId);
  assert.match(first.headers.getSetCookie().join(' '), /httponly/i);
  assert.match(first.headers.getSetCookie().join(' '), /samesite=lax/i);
  await expect(a.request('/account/preferences', { method: 'PATCH', body: { 'format.time': '24h' }, verify: false }), 400);

  const pref = '/account/preferences';
  const initial = await expect(a.request(pref), 200);
  const initialVersion = initial.headers.get('etag');
  assert.match(initialVersion, /^W\/"prefs-[a-f0-9]{64}"$/);
  assert.deepEqual(Object.keys(initial.value.values).sort(), [
    'format.date', 'format.numericAlignment', 'format.time', 'format.timeZone',
    'grid.cellWrap', 'grid.density', 'grid.horizontalLines', 'grid.verticalAlign', 'grid.verticalLines',
    'notification.quietHours', 'ui.language',
  ]);
  assert.equal(initial.value.values['notification.quietHours'], 'off');
  assert.equal(initial.value.values['format.numericAlignment'], 'right');
  const unchanged = await expect(a.request(pref, { headers: { 'If-None-Match': initialVersion } }), 304);
  assert.equal(unchanged.value, '');
  assert.equal(unchanged.headers.get('etag'), initialVersion);
  await expect(guest.request(pref, { headers: { 'If-None-Match': initialVersion } }), 401);

  const other = await expect(b.request(pref), 200);
  const saved = await expect(a.request(pref, { method: 'PATCH', body: {
    'ui.language': 'hi', 'format.date': 'iso', 'grid.density': 'compact', 'format.numericAlignment': 'left',
  } }), 200);
  const updated = saved.value;
  assert.notEqual(saved.headers.get('etag'), initialVersion);
  assert.equal(updated.values['format.date'], 'iso');
  assert.equal(updated.values['ui.language'], 'hi');
  assert.equal(updated.values['grid.density'], 'compact');
  assert.equal(updated.values['format.numericAlignment'], 'left');
  assert.equal((await expect(a.request(pref, { headers: { 'If-None-Match': initialVersion } }), 200)).headers.get('etag'),
    saved.headers.get('etag'));
  const otherAfter = await expect(b.request(pref), 200);
  assert.deepEqual(otherAfter.value, other.value);
  assert.equal(otherAfter.headers.get('etag'), other.headers.get('etag'));
  await expect(a.request(pref, { method: 'PATCH', body: { 'grid.cellWrap': 'false' } }), 422);
  const alignmentReset = await expect(a.request(pref + '/format.numericAlignment', { method: 'DELETE' }), 200);
  assert.equal(alignmentReset.value.values['format.numericAlignment'], 'right');
  assert.ok(!alignmentReset.value.overrides.includes('format.numericAlignment'));
  assert.notEqual(alignmentReset.headers.get('etag'), saved.headers.get('etag'));
  const reset = (await expect(a.request(pref, { method: 'PATCH', body: {
    'ui.language': null, 'format.date': null, 'grid.density': null,
  } }), 200)).value;
  assert.equal(reset.values['ui.language'], 'en');
  assert.equal(reset.values['grid.density'], 'normal');
  const grid = (await expect(b.request('/grids/1010/preferences', { headers: { 'X-PTS-Demo-UserId': String(first.value.userId) } }), 200)).value;
  assert.equal(grid.UserId, second.value.userId);

  const employee = (await expect(a.request('/employees/1'), 200)).value;
  await expect(a.request('/employees/1', { method: 'PATCH', body: { rowVersion: employee.rowVersion, email: null } }), 422);
  const fixtureId = randomUUID().slice(0, 8);
  const activationEmail = `activate-qa-${fixtureId}@example.test`;
  const payload = { employeeCode: `EMP-AUTH-${fixtureId}`, fullName: 'Activation fixture', description: '',
    salaryCurrencyId: employee.salaryCurrencyId, statusChoiceId: employee.statusChoiceId,
    quantity: '0.000', salaryAmount: '10.0000', growthPercent: '0.0000' };
  await expect(a.request('/employees', { method: 'POST', body: payload }), 422);
  await expect(a.request('/employees', { method: 'POST', body: { ...payload, email: 'wrong@localhost' } }), 422);
  const created = (await expect(a.request('/employees', { method: 'POST', body: { ...payload, email: activationEmail } }), 201)).value;
  await expect(a.request('/employees', { method: 'POST', body: { ...payload, email: activationEmail } }), 422);
  const secret = 'Activation-Fixture-2026!';
  await expect(guest.login(created.employeeCode, secret), 401);
  const mailPath = process.env.PTS_TEST_MAIL;
  assert.ok(mailPath, 'Set PTS_TEST_MAIL to the Development SMTP pickup directory.');
  const mail = readdirSync(mailPath).map(name => readFileSync(`${mailPath}/${name}`, 'utf8'))
    .find(message => message.includes(activationEmail));
  assert.ok(mail, 'Received activation email in the local pickup directory.');
  const token = mail.replace(/=\r?\n/g, '').match(/\/activate#([A-Za-z0-9_-]{43})/)?.[1];
  assert.ok(token, 'Activation message contains a setup link.');
  const activation = await Promise.all([1, 2].map(() => guest.request('/auth/activate', { method: 'POST', body: { token, password: secret } })));
  assert.deepEqual(activation.map(response => response.status).sort(), [204, 422]);
  const activated = await expect(guest.login(created.employeeCode, secret), 200);
  assert.equal(activated.value.employeeId, created.employeeId);
  const rememberedBrowser = client();
  const remembered = await expect(rememberedBrowser.login(created.employeeCode, secret, true), 200);
  assert.equal(remembered.value.userId, activated.value.userId);
  await expect(a.request(`/employees/${created.employeeId}`, { method: 'PATCH', body: { rowVersion: created.rowVersion, isActive: false } }), 200);
  await expect(guest.request('/auth/me'), 401);
  await expect(rememberedBrowser.request('/auth/me'), 401);
  await expect(guest.login(created.employeeCode, secret), 401);

  const savedCookie = b.cookieHeader();
  await expect(b.request('/auth/logout', { method: 'POST', body: {} }), 204);
  await expect(b.request('/auth/me', { headers: { Cookie: savedCookie } }), 401);

  const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await signIn(page, '/app/employee/t/1000/1002/r/1', 'EMP-002');
    await page.locator('input[name="email"]').waitFor();
    assert.equal(await page.locator('input[name="email"]').getAttribute('aria-required'), 'true');
    assert.equal(await page.locator('input[name="email"]').getAttribute('maxlength'), '254');
    await page.reload();
    await page.locator('input[name="email"]').waitFor();
    await page.locator('.topbar').getByRole('button', { name: 'Profile', exact: true }).click();
    await page.getByRole('dialog', { name: 'Profile', exact: true })
      .getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.waitForURL('**/login');
  } finally { await browser.close(); }
  console.log('PASS both seed logins, Email validation, SQL settings isolation, activation/replay, session revocation, reload and logout.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
