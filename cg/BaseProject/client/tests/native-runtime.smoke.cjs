// Real HTTP and Chromium checks. Requires the isolated running API and Vite host.
// This deliberately does not certify SQL-backed workflows when readiness is 503.
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1', 'Use an isolated test runtime only.');
const api = process.env.PTS_TEST_API || 'http://127.0.0.1:5089';
const app = process.env.PTS_TEST_APP || 'http://127.0.0.1:5173';
const output = path.resolve(process.env.PTS_TEST_OUTPUT);
const screenshots = path.join(output, 'screenshots');
mkdirSync(screenshots, { recursive: true });
const results = [];
const captures = [];

function record(id, expected, actual, status = 'Passed') {
  results.push({ id, expected, actual, status });
  writeFileSync(path.join(output, 'native-runtime-results.json'), JSON.stringify(results, null, 2));
  console.log(`${status}: ${id}: ${actual}`);
}

async function check(id, expected, action) {
  try { record(id, expected, await action()); }
  catch (error) { record(id, expected, error.stack || String(error), 'Failed'); }
}

async function capture(page, title, ids, description, scope) {
  const filename = `${String(captures.length + 1).padStart(3, '0')}_${title}.png`;
  await page.screenshot({ path: path.join(screenshots, filename), fullPage: true });
  captures.push({ filename, title, ids, description, scope });
  writeFileSync(path.join(screenshots, 'index.json'), JSON.stringify(captures, null, 2));
}

async function run() {
  await check('HTTP01 / MR009, MR072', 'Process-only 200 JSON with no-store.', async () => {
    const response = await fetch(`${api}/api/health`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.equal((await response.json()).ok, true);
    return '200 JSON, ok=true, Cache-Control=no-store.';
  });
  await check('HTTP02 / MR009, MR072', 'Readiness reflects actual SQL connection availability within six seconds.', async () => {
    const started = performance.now();
    const response = await fetch(`${api}/api/ready`);
    const elapsed = performance.now() - started;
    const value = await response.json();
    assert.ok([200, 503].includes(response.status));
    assert.equal(value.ok, response.status === 200);
    assert.equal(value.database, response.status === 200 ? 'connected' : 'unavailable');
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.ok(elapsed < 6000, `Readiness took ${elapsed}ms`);
    return `${response.status} JSON; database=${value.database}; ${elapsed.toFixed(1)}ms. This does not verify schema readiness.`;
  });
  await check('HTTP03 / MR005, MR051, MR064', 'Actual generated OpenAPI retains preview, canonical and legacy exports.', async () => {
    const response = await fetch(`${api}/swagger/v1/swagger.json`);
    assert.equal(response.status, 200);
    const document = await response.json();
    writeFileSync(path.join(output, 'openapi.json'), JSON.stringify(document, null, 2));
    assert.ok(document.paths['/api/exports/download']?.post);
    assert.ok(document.paths['/api/grids/export']?.post);
    assert.ok(document.paths['/api/record-previews/employees/{id}']?.get);
    return `${Object.keys(document.paths).length} real generated paths; canonical/legacy exports and Employee preview present.`;
  });
  for (const route of ['/api/auth/me', '/api/entity-types', '/api/record-previews/employees/1']) {
    await check(`HTTP04 ${route} / MR012, MR055`, 'Anonymous protected reads return 401 without protected data.', async () => {
      const response = await fetch(api + route, { redirect: 'manual' });
      assert.equal(response.status, 401);
      return '401; no successful protected read.';
    });
  }
  for (const route of ['/api/exports/download', '/api/diagnostics/client-errors', '/api/dropdown-options/query']) {
    await check(`HTTP05 ${route} / MR039, MR068, MR073`, 'Anonymous protected writes are denied.', async () => {
      const response = await fetch(api + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      assert.equal(response.status, 401);
      return '401 before protected operation.';
    });
  }
  await check('HTTP06 / MR012, MR068', 'Anonymous login still requires antiforgery verification.', async () => {
    const response = await fetch(`${api}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'ANTIFORGERY_FAILED');
    return '400 ANTIFORGERY_FAILED; no credential or database operation.';
  });

  const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM, headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  context.setDefaultTimeout(10000);
  context.setDefaultNavigationTimeout(20000);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  try {
    await check('UI01 / MR009, MR012, MR023', 'Actual application shows the anonymous sign-in form.', async () => {
      await page.goto(app, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
      writeFileSync(path.join(output, 'sign-in-labels.json'), JSON.stringify(await page.locator('input').evaluateAll(elements => elements.map(element => ({
        id: element.id, name: element.name, type: element.type,
        labels: [...element.labels].map(label => label.textContent),
        labelledBy: element.getAttribute('aria-labelledby'),
      }))), null, 2));
      assert.equal(await page.getByLabel(/^Password\s*\*?$/).getAttribute('type'), 'password');
      await capture(page, 'Application_SignIn_Desktop', 'MR009;MR012;MR023', 'Actual anonymous application at 1440px. No administrator login or business data acceptance is implied.', 'Application');
      return 'Real React sign-in form rendered; password masked.';
    });
    await check('UI02 / MR023', 'The sign-in form fits a 390px mobile viewport.', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflow, false);
      await capture(page, 'Application_SignIn_Mobile', 'MR023', 'Actual anonymous sign-in form at 390px; measured no horizontal document overflow.', 'Application');
      await page.setViewportSize({ width: 1440, height: 1000 });
      return '390px viewport; no horizontal document overflow.';
    });
    await check('UI03 / MR053, RP02', 'Existing generic preview fixture opens, closes on Escape and returns focus; empty registry cannot open.', async () => {
      await page.goto(`${app}/tests/browser-fixtures/record-previews.html`);
      const trigger = page.getByRole('button', { name: 'Open custom preview', exact: true });
      await trigger.click();
      const popup = page.getByRole('dialog', { name: 'Sample preview', exact: true });
      await popup.waitFor();
      assert.match(await popup.innerText(), /F-42/);
      await capture(page, 'Generic_Preview_Fixture', 'MR052;MR053;RP02', 'Existing no-network fixture renders arbitrary custom TSX and reference F-42. This is a component fixture, not Employee/Phone data verification.', 'Isolated component fixture');
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'hidden' });
      assert.equal(await trigger.evaluate(element => document.activeElement === element), true);
      const empty = page.getByRole('button', { name: 'Empty registry (must not open)', exact: true });
      await empty.click();
      assert.equal(await empty.getAttribute('data-opened'), 'false');
      assert.equal(await page.getByRole('dialog').count(), 0);
      return 'Custom preview opened with F-42; Escape restored focus; empty registry refused.';
    });
    await check('UI04 / MR032, MR043', 'Existing custom dropdown content selects and returns its typed callback value.', async () => {
      await page.goto(`${app}/tests/browser-fixtures/dropdown-options.html`);
      const trigger = page.locator('.bs-field').filter({ has: page.getByText('Custom dropdown', { exact: true }) });
      await trigger.getByRole('button', { name: 'Toggle dropdown', exact: true }).click();
      const popup = page.getByRole('dialog', { name: 'Custom dropdown', exact: true });
      await popup.waitFor();
      await capture(page, 'Custom_Dropdown_Fixture', 'MR032;MR043', 'Actual existing custom-content fixture. The arrow popup contains developer buttons, without an API substitute.', 'Isolated component fixture');
      await popup.getByRole('button', { name: 'Engineering', exact: true }).click();
      const selected = JSON.parse(await page.getByTestId('selected').innerText());
      assert.equal(selected.dropdown, '2');
      await popup.waitFor({ state: 'hidden' });
      return 'Real custom popup selected Engineering and returned dropdown value "2".';
    });
    await check('UI05 / MR023', 'Existing document/note scroll fixture passes measured browser overflow contract.', async () => {
      await page.goto(`${app}/tests/browser-fixtures/custom-tabs.html`);
      assert.equal(await page.locator('body').getAttribute('data-browser-contract'), 'PASS');
      await capture(page, 'Document_Note_Scroll_Fixture', 'MR023', 'Existing CSS fixture measures independent Documents/Notes scroll areas. Actual authenticated tabs remain a separate acceptance gate.', 'Isolated CSS fixture');
      return await page.locator('body').getAttribute('data-measured');
    });
    await check('UI07 / MR031, MR043', 'Local filtering and explicit external filtering retain separate behavior.', async () => {
      await page.goto(`${app}/tests/browser-fixtures/dropdown-options.html`);
      const regular = page.locator('.bs-field').filter({ has: page.getByText('Regular', { exact: true }) });
      await regular.getByRole('button', { name: 'Toggle dropdown', exact: true }).click();
      await regular.getByRole('textbox', { name: 'Search Regular', exact: true }).fill('Eng');
      assert.equal(await regular.getByRole('option').count(), 1);
      assert.match(await regular.getByRole('option').innerText(), /Engineering/);
      await capture(page, 'Local_Dropdown_Filter_Fixture', 'MR031;MR043;FC01.08', 'Actual existing local dropdown filters Eng to Engineering. Server-owned filtering is checked separately on the same fixture.', 'Isolated component fixture');
      await page.keyboard.press('Escape');
      const external = page.locator('.bs-field').filter({ has: page.getByText('Server-owned search', { exact: true }) });
      await external.getByRole('button', { name: 'Toggle dropdown', exact: true }).click();
      await external.getByRole('textbox', { name: 'Search Server-owned search', exact: true }).fill('No local match');
      assert.equal(await external.getByRole('option').count(), 2);
      await page.keyboard.press('Escape');
      return 'Local query shows one matching row; explicit external mode preserves both supplied rows.';
    });
    await check('UI06 / MR006', 'No uncaught browser exception in the executed pages.', async () => {
      assert.deepEqual(pageErrors, []);
      return 'No pageerror event.';
    });
  } finally {
    await context.close();
    await browser.close();
    writeFileSync(path.join(screenshots, 'README.md'), '# Actual screenshot evidence\n\n' + captures.map(item => `- ${item.filename}: ${item.description} IDs: ${item.ids}. Scope: ${item.scope}.`).join('\n') + '\n');
  }
  if (results.some(result => result.status === 'Failed')) process.exitCode = 1;
}

run().catch(error => { record('Native runner', 'Runner completes with actual results.', error.stack || String(error), 'Failed'); process.exitCode = 1; });
