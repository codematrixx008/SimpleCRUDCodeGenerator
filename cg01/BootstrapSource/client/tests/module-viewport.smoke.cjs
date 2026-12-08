// Real authenticated module and preview checks; no mocked business API responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { signIn } = require('./account-test.cjs');
assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
const output = path.join(process.env.PTS_TEST_OUTPUT, 'viewports'); fs.mkdirSync(output, { recursive: true });
const previewOnly = process.env.PTS_PREVIEW_ONLY === '1';
const results = [];
async function check(id, expected, work) {
  try { results.push({ id, expected, actual: await work(), status: 'Passed' }); }
  catch (error) { results.push({ id, expected, actual: error.stack, status: 'Failed' }); }
  fs.writeFileSync(path.join(output, previewOnly ? 'preview-retest-results.json' : 'results.json'), JSON.stringify(results, null, 2));
  console.log(results.at(-1).status, id, results.at(-1).status === 'Failed' ? results.at(-1).actual : '');
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); page.setDefaultTimeout(12000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  try {
    await signIn(page, '/app/departments', 'ADMIN');
    for (const language of previewOnly ? [] : ['en', 'hi']) {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.locator('.topbar .app-navbar-language').click();
      await page.getByRole('button', { name: language === 'hi' ? 'हिंदी' : 'English', exact: true }).click();
      await page.waitForFunction(language => document.documentElement.lang === language, language);
      for (const width of [1440, 768, 390]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
        for (const module of ['employee', 'departments', 'skills', 'countries', 'states', 'cities', 'phone-numbers', 'addresses', 'app-choices', 'app-choice-groups', 'users', 'roles', 'my-notifications', 'notification-management', 'application-logs']) {
          await check(`${language}/${width}/${module} / MR023, MR062`, 'Authenticated module renders without uncaught error, 5xx, login redirect or document overflow.', async () => {
            const failures = [];
            const listener = response => { if (response.status() >= 500 && response.url().includes('/api/')) failures.push(new URL(response.url()).pathname); };
            page.on('response', listener);
            try {
              await page.goto('http://127.0.0.1:5173/app/' + module, { waitUntil: 'networkidle' });
              assert.ok(!page.url().includes('/login'));
              assert.deepEqual(failures, []); assert.deepEqual(errors, []);
              const measured = await page.evaluate(() => ({ width: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
              assert.ok(measured.document <= width + 1, JSON.stringify(measured));
              return `Real ${language} module at ${width}px; no document overflow, 5xx or page exception.`;
            } finally { page.off('response', listener); }
          });
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('.topbar .app-navbar-language').click(); await page.getByRole('button', { name: 'English', exact: true }).click();
    for (const module of ['employee', 'phone-numbers']) {
      await check(`PREVIEW-UI ${module} / MR052, MR053, MR054`, 'The real grid opens the shared live Employee preview; Escape restores trigger focus and warm reopen is cached.', async () => {
        const calls = []; const listener = request => { if (request.url().includes('/record-previews/')) calls.push(request.url()); };
        page.on('request', listener);
        try {
          await page.goto('http://127.0.0.1:5173/app/' + module, { waitUntil: 'networkidle' });
          const trigger = page.locator('.edg-preview-button').first();
          await trigger.waitFor(); await trigger.click();
          const popup = page.getByRole('dialog', { name: 'Employee preview', exact: true }); await popup.waitFor();
          await popup.getByText('EMP-001', { exact: true }).waitFor();
          assert.match(await popup.innerText(), /EMP-001/);
          await page.waitForFunction(element => element.contains(document.activeElement), await popup.elementHandle());
          await page.keyboard.press('Escape'); await popup.waitFor({ state: 'hidden' });
          assert.equal(await trigger.evaluate(element => document.activeElement === element), true);
          const initialCalls = calls.length;
          await trigger.click(); await popup.waitFor();
          await page.waitForFunction(element => element.contains(document.activeElement), await popup.elementHandle());
          await page.keyboard.press('Escape'); await popup.waitFor({ state: 'hidden' });
          assert.equal(calls.length, initialCalls);
          return `${module} live preview, Escape/focus and no duplicate warm request passed.`;
        } finally { page.off('request', listener); }
      });
    }
  } finally { await browser.close(); }
  process.exitCode = results.some(row => row.status === 'Failed') ? 1 : 0;
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
