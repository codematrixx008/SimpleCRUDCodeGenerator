// Actual disposable API/UI verification. No real external notifications.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
const fixture = JSON.parse(fs.readFileSync(path.join(process.env.PTS_TEST_OUTPUT, 'fixture.json'), 'utf8'));
process.env.PTS_TEST_PASSWORD = fixture.password;
const { client } = require('./account-test.cjs');
const results = [];
const output = process.env.PTS_AR02_EVIDENCE || process.env.PTS_TEST_OUTPUT;
async function check(id, work) {
  try { await work(); results.push({ id, status: 'Passed' }); }
  catch (error) { results.push({ id, status: 'Failed', actual: error.message }); }
  console.log(id, results.at(-1).status);
}
async function expect(c, status, route, options) {
  const response = await c.request(route, options);
  assert.equal(response.status, status, route + ': ' + JSON.stringify(response.value));
  return response.value;
}
const write = (method, body, headers) => ({ method, body, headers });
(async () => {
  const c = client();
  const docClient = client();
  await check('authenticated ADMIN login and role', async () => {
    const r = await c.login('ADMIN'); assert.equal(r.status, 200);
    const me = await expect(c, 200, '/auth/me'); assert.ok(me.roles.some(r => r.roleCode === 'ADMIN'));
  });
  if (results[0].status !== 'Passed') throw new Error('Authenticated fixture unavailable.');
  await check('API health/readiness and same-origin Vite proxy', async () => { for (const url of ['http://127.0.0.1:5089/api/health', 'http://127.0.0.1:5089/api/ready', 'http://127.0.0.1:5173/api/ready']) assert.equal((await fetch(url)).status, 200); });
  await check('anonymous access denied', async () => { await expect(client(), 401, '/departments/1'); });
  await check('Department HTTP CRUD, duplicate, stale version, validation and missing record', async () => {
    const departmentCode = 'AR2HTTP' + require('node:crypto').randomUUID().slice(0, 6);
    const d = await expect(c, 201, '/departments', write('POST', { code: departmentCode, name: 'AR02 HTTP department' }));
    await expect(c, 200, '/departments/' + d.id);
    await expect(c, 422, '/departments', write('POST', { code: departmentCode, name: 'duplicate' }));
    const changed = await expect(c, 200, '/departments/' + d.id, write('PATCH', { rowVersion: d.rowVersion, name: 'Changed by actual API' }));
    await expect(c, 409, '/departments/' + d.id, write('PATCH', { rowVersion: d.rowVersion, name: 'stale' }));
    await expect(c, 404, '/departments/2147483647', write('PATCH', []));
    // Preserve the explicitly documented legacy non-object PATCH response.
    await expect(c, 500, '/departments/' + d.id, write('PATCH', []));
    await expect(c, 422, '/departments/' + d.id, write('PATCH', { rowVersion: changed.rowVersion, code: '' }));
    await expect(c, 200, '/departments/' + d.id, { method: 'DELETE' });
    await expect(c, 404, '/departments/' + d.id);
  });
  await check('linked Employee login for owner-restricted records', async () => { assert.equal((await docClient.login('AR2MANAGER')).status, 200); });
  const owner = { entityTypeId: 102, entityId: '1' };
  const headers = { 'X-PTS-Owner-Type': '102', 'X-PTS-Owner-Id': '1' };
  await check('Phone direct-owner CRUD and missing owner rejection', async () => {
    const p = await expect(c, 201, '/phones', write('POST', { employeeId: 1, phoneType: 'Mobile', fullPhone: '+91 90000 00001', dial: false, remarks: '' }));
    await expect(c, 200, '/phones/' + p.phoneId, write('PATCH', { fullPhone: '+91 90000 00002' }));
    await expect(c, 422, '/phones', write('POST', { employeeId: 2147483647, phoneType: 'Mobile', fullPhone: '1234', dial: false, remarks: '' }));
    await expect(c, 200, '/phones/' + p.phoneId, { method: 'DELETE' });
  });
  await check('Address owner isolation, mutation guard and multiple result list/count', async () => {
    const a = await expect(c, 201, '/addresses', write('POST', { ...owner, addressType: 'Home', completeAddress: 'AR02 test address', map: false }, headers));
    await expect(c, 404, '/addresses/' + a.addressId, { headers: { ...headers, 'X-PTS-Owner-Id': '2' } });
    await expect(c, 422, '/addresses/' + a.addressId, write('PATCH', { entityId: '2' }, headers));
    await expect(c, 200, '/addresses/' + a.addressId, write('PATCH', { map: true }, headers));
    const list = await expect(c, 200, '/addresses?' + new URLSearchParams({ ...owner, page: '0', pageSize: '10' }));
    assert.ok(list.rows.some(r => r.addressId === a.addressId)); assert.ok(list.totalCount >= 1);
    await expect(c, 200, '/addresses/distinct?' + new URLSearchParams({ ...owner, columnId: 'completeAddress' }));
    const exported = await expect(c, 200, '/addresses/export', write('POST', { ...owner, format: 'csv', selectedIds: [a.addressId] }));
    assert.ok(exported.content.includes('AR02 test address'));
    await expect(c, 200, '/addresses/' + a.addressId, { method: 'DELETE', headers });
  });
  await check('Note real owner create/patch, rowVersion and wrong owner', async () => {
    const n = await expect(docClient, 201, '/notes', write('POST', { ...owner, subject: 'AR02 note', noteHtml: '<p>Controlled note</p>' }));
    const query = '?' + new URLSearchParams(owner);
    await expect(docClient, 200, '/notes/' + n.noteId + query, write('PATCH', { subject: 'AR02 patched note', rowVersion: n.rowVersion }));
    await expect(docClient, 409, '/notes/' + n.noteId + query, write('PATCH', { subject: 'stale', rowVersion: n.rowVersion }));
    await expect(docClient, 403, '/notes/' + n.noteId + '?entityTypeId=102&entityId=2');
  });
  await check('Document staged-file create, content read and wrong-owner denial', async () => {
    const form = new FormData(); for (const [k, v] of Object.entries({ ...owner, title: 'AR02 document' })) form.set(k, String(v));
    form.set('file', new Blob(['%PDF-1.7\nAR02 disposable verification'], { type: 'application/pdf' }), 'ar02.pdf');
    const d = await expect(docClient, 201, '/documents', write('POST', form));
    await expect(docClient, 200, '/documents/' + d.documentId + '/content?' + new URLSearchParams(owner));
    await expect(docClient, 403, '/documents/' + d.documentId + '?entityTypeId=102&entityId=2');
    const replacement = () => { const f = new FormData(); f.set('rowVersion', d.rowVersion); f.set('file', new Blob(['%PDF-1.7\nAR02 replacement'], { type: 'application/pdf' }), 'replacement.pdf'); return f; };
    await expect(docClient, 200, '/documents/' + d.documentId + '/replace-file?' + new URLSearchParams(owner), write('POST', replacement()));
    await expect(docClient, 409, '/documents/' + d.documentId + '/replace-file?' + new URLSearchParams(owner), write('POST', replacement()));
  });
  await check('Employee related/account delete guards', async () => { await expect(c, 409, '/employees/1', { method: 'DELETE' }); await expect(c, 200, '/employees/1'); });
  await check('Preferences atomic multi-key patch, no-change and reset', async () => {
    await expect(c, 200, '/account/preferences');
    await expect(c, 200, '/account/preferences', write('PATCH', { 'format.date': 'iso', 'format.time': '24h' }));
    await expect(c, 200, '/account/preferences', write('PATCH', { 'format.date': 'iso', 'format.time': '24h' }));
    await expect(c, 422, '/account/preferences', write('PATCH', { 'format.date': 'dmy', 'format.time': 'invalid' }));
    await expect(c, 200, '/account/preferences/format.date', { method: 'DELETE' });
    await expect(c, 200, '/account/preferences/format.time', { method: 'DELETE' });
  });
  if (process.env.PTS_AR02_SKIP_BROWSER === '1') {
    results.push({ id: 'Browser ADMIN login and representative mounted workspaces', status: 'Blocked', actual: 'Managed runtime denies Chromium process-singleton socket; extension unavailable; cloud browser cannot reach local app.' });
  } else await check('Browser ADMIN login and representative mounted workspaces', async () => {
    const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto('http://127.0.0.1:5173/login');
      await page.locator('input[autocomplete="username"]').fill('ADMIN');
      await page.locator('input[autocomplete="current-password"]').fill(fixture.password);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 25000 });
      for (const route of ['departments', 'employee', 'application-logs']) {
        await page.goto('http://127.0.0.1:5173/app/' + route);
        await page.waitForTimeout(1200);
        assert.ok(!page.url().includes('/login'));
        assert.deepEqual(errors, []);
      }
      console.log('Mounted browser workspaces completed without page exception.');
    } finally { await browser.close(); }
  });
})().catch(error => { results.push({ id: 'runner', status: 'Failed', actual: error.message }); }).finally(() => {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'ar02-api-ui-results.json'), JSON.stringify(results, null, 2));
  process.exitCode = results.some(r => r.status === 'Failed') ? 1 : 0;
});
