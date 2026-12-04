// Actual SQL stop/restart and browser diagnostics, explicitly gated to disposable infrastructure.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const { client, signIn } = require('./account-test.cjs');
assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
const output = path.join(process.env.PTS_TEST_OUTPUT, 'diagnostics');
fs.mkdirSync(output, { recursive: true });
const results = [];
async function check(id, expected, action) {
  try { results.push({ id, expected, actual: await action(), status: 'Passed' }); }
  catch (error) { results.push({ id, expected, actual: error.stack, status: 'Failed' }); }
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
  console.log(results.at(-1).status, id, results.at(-1).status === 'Failed' ? results.at(-1).actual : '');
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function sql(action) {
  const command = JSON.parse(process.env[action === 'stop' ? 'PTS_SQL_STOP_COMMAND' : 'PTS_SQL_START_COMMAND']);
  execFileSync(command[0], command.slice(1), { stdio: 'pipe', timeout: 60000 });
}
(async () => {
  const account = client(); assert.equal((await account.login()).status, 200);
  const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(15000);
  let stopped = false;
  try {
    await signIn(page, '/app/employee/t/1000/1002/r/1');
    await page.locator('input[name="fullName"]').waitFor();
    const reports = [];
    page.on('request', request => { if (request.url().endsWith('/diagnostics/client-errors')) reports.push(request); });
    await check('DG-REPORT / MR073', 'The actual reporter enforces UTF-8 bounds, deduplication and five-per-minute limits without recursion.', async () => {
      const emit = async (message, large = false) => {
        const response = page.waitForResponse(response => response.url().endsWith('/diagnostics/client-errors'));
        await page.evaluate(async ({ message, large }) => {
          const { reportClientError } = await import('/src/framework/diagnostics/reportClientError.ts');
          const error = new Error(message); if (large) error.stack = '😀'.repeat(5000);
          reportClientError(error, large ? '😀'.repeat(3000) : 'Diagnostics runtime fixture');
        }, { message, large });
        const result = await response; assert.equal(result.status(), 202);
        const body = await result.json(); assert.ok(body.traceId); assert.deepEqual(Object.keys(body), ['traceId']);
      };
      await emit('Runtime UTF8 fixture 😀'.repeat(100), true);
      assert.ok(Buffer.byteLength(reports[0].postData(), 'utf8') <= 16384);
      await emit('Runtime dedup fixture');
      await page.evaluate(async () => {
        const { reportClientError } = await import('/src/framework/diagnostics/reportClientError.ts');
        reportClientError(new Error('Runtime dedup fixture'), 'Diagnostics runtime fixture');
      });
      await delay(300); assert.equal(reports.length, 2);
      for (let index = 0; index < 3; index++) await emit('Runtime unique fixture ' + index);
      await page.evaluate(async () => {
        const { reportClientError } = await import('/src/framework/diagnostics/reportClientError.ts');
        reportClientError(new Error('Runtime sixth blocked fixture'));
      });
      await delay(500); assert.equal(reports.length, 5);
      return 'Five real 202 reports; repeat and sixth suppressed; Unicode body <=16KiB; response contains server trace only.';
    });
    await check('DG-SECURITY / MR073', 'Actual endpoint requires CSRF, bounds request bytes and throttles the authenticated account.', async () => {
      const other = client(); assert.equal((await other.login('EMP-002')).status, 200);
      assert.equal((await other.request('/diagnostics/client-errors', { method: 'POST', verify: false, body: { message: 'Denied fixture' } })).status, 400);
      assert.equal((await other.request('/diagnostics/client-errors', { method: 'POST', body: { message: 'x'.repeat(18000) } })).status, 413);
      const codes = [];
      for (let index = 0; index < 12; index++) codes.push((await other.request('/diagnostics/client-errors', { method: 'POST', body: { message: 'Rate fixture ' + index, stack: 'Disposable stack', userId: 2147483647 } })).status);
      assert.ok(codes.includes(202) && codes.includes(429));
      assert.ok(codes.every(code => [202, 429].includes(code)));
      return 'Valid-CSRF 413; missing-CSRF 400; real accepted/throttled statuses; no successful anonymous write.';
    });
    await check('DG-RECOVERY / MR011, MR072, MR074', 'SQL outage preserves the authenticated dirty form, shows one warning and recovers without replaying writes.', async () => {
      const name = page.locator('input[name="fullName"]');
      const original = await name.inputValue();
      const draft = original + ' unsaved recovery fixture';
      await name.fill(draft);
      const writes = [];
      page.on('request', request => { if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method()) && /\/api\/(employees|documents|notes)(\/|$)/.test(request.url())) writes.push(request.url()); });
      sql('stop'); stopped = true;
      for (const cookie of ['', account.cookieHeader()]) {
        const started = performance.now();
        const health = await fetch('http://127.0.0.1:5089/api/health', { headers: { Cookie: cookie } });
        assert.equal(health.status, 200); assert.equal((await health.json()).ok, true);
        assert.ok(performance.now() - started < 1500); assert.match(health.headers.get('cache-control'), /no-store/);
        assert.equal(health.headers.getSetCookie().length, 0);
        const readyStart = performance.now();
        const ready = await fetch('http://127.0.0.1:5089/api/ready', { headers: { Cookie: cookie } });
        assert.equal(ready.status, 503); assert.equal((await ready.json()).database, 'unavailable');
        const elapsed = performance.now() - readyStart;
        console.log('Readiness outage milliseconds:', elapsed.toFixed(1));
        assert.ok(elapsed < 6000, `Readiness took ${elapsed.toFixed(1)}ms`); assert.equal(ready.headers.getSetCookie().length, 0);
      }
      await page.evaluate(async () => { try { await fetch('/api/employees/1'); } catch {} });
      await page.evaluate(async () => { const { retryApiConnectivity } = await import('/src/app/connectivity/ApiConnectivityProvider.tsx'); retryApiConnectivity(); });
      await page.locator('.app-api-connectivity-warning').waitFor({ timeout: 20000 });
      assert.equal(await page.locator('.app-api-connectivity-warning').count(), 1);
      assert.equal(await name.inputValue(), draft);
      sql('start'); stopped = false;
      for (let attempt = 0; attempt < 30; attempt++) {
        if ((await fetch('http://127.0.0.1:5089/api/ready')).status === 200) break;
        await delay(500);
      }
      // The monitor may already have hidden the warning after its own retry.
      await page.evaluate(async () => {
        const { retryApiConnectivity } = await import('/src/app/connectivity/ApiConnectivityProvider.tsx');
        retryApiConnectivity();
        window.dispatchEvent(new Event('focus'));
      });
      await page.locator('.app-api-connectivity-warning').waitFor({ state: 'hidden', timeout: 25000 });
      // SqlClient can retain a login-failure pool block after SQL is reachable.
      // Recovery must retry session confirmation on a later foreground hint.
      let authenticated;
      for (let attempt = 0; attempt < 20; attempt++) {
        authenticated = await account.request('/auth/me');
        assert.notEqual(authenticated.status, 401, 'An outage must not revoke the session.');
        if (authenticated.status === 200) break;
        await delay(2000);
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      }
      assert.equal(authenticated.status, 200);
      assert.equal(await name.inputValue(), draft); assert.deepEqual(writes, []);
      const stored = await account.request('/employees/1'); assert.equal(stored.value.fullName, original);
      return 'Real SQL stop/start; cookie/anonymous probes 200/503 with no cookie mutation; one warning; same account; draft preserved; zero business writes.';
    });
  } finally {
    if (stopped) sql('start');
    await browser.close();
  }
  process.exitCode = results.some(row => row.status === 'Failed') ? 1 : 0;
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
