// Run against a real built, authenticated SmartOffice URL after fresh SQL setup.
// Read-only fixture account; no marking read or publishing mutations here.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { signIn, client } = require('./account-test.cjs');

async function run() {
  const userCode = process.env.PTS_TEST_NOTIFICATION_USER || 'EMP-001';
  const account = client();
  assert.equal((await account.login(userCode)).status, 200);
  const response = await account.request('/notifications/summary');
  assert.equal(response.status, 200);
  const summary = response.value;
  const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM, headless: true, args: ['--no-sandbox'] });
  try {
    for (const viewport of [{width: 1280,height: 800}, {width: 768,height: 700}, {width: 375,height: 667}, {width: 320,height: 568}]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      try {
        await signIn(page, '/', userCode);
        const trigger = page.locator('.app-notification-trigger');
        await trigger.click();
        const pop = page.locator('.app-notification-popover');
        await pop.waitFor();
        const body = pop.locator('.app-notification-content');
        await body.locator('[role="alert"]').count().then(n => assert.equal(n, 0));
        await pop.locator('.app-notification-tabs button').first().waitFor();
        assert.equal(await pop.locator('.app-notification-tabs button').count(), 4);
        const dims = await pop.boundingBox();
        assert.ok(dims.x >= -1 && dims.x + dims.width <= viewport.width + 1, JSON.stringify(dims));
        assert.ok(dims.y >= -1 && dims.y + dims.height <= viewport.height + 1, JSON.stringify(dims));
        assert.ok(Math.abs(dims.width - Math.min(355, viewport.width - 16)) <= 2, JSON.stringify(dims));
        const more = pop.locator('.app-notification-more-trigger');
        const hasMore = summary.unread > 0 || summary.operatorAccess;
        assert.equal(await more.count(), hasMore ? 1 : 0);
        assert.equal(await pop.locator('.app-notification-new').count(), summary.publishingAccess || summary.delegatedSendingAccess ? 1 : 0);
        if (hasMore) {
          await more.focus();
          await page.keyboard.press('ArrowDown');
          const menu = pop.getByRole('menu');
          await menu.waitFor();
          assert.equal(await menu.getByRole('menuitem').count(), Number(summary.unread > 0) + Number(summary.operatorAccess));
          await page.keyboard.press('End');
          await page.keyboard.press('Home');
          await page.keyboard.press('Escape');
          await menu.waitFor({ state: 'hidden' });
          assert.equal(await pop.isVisible(), true, 'First Escape must not dismiss Bell');
          assert.equal(await more.evaluate(el => el === document.activeElement), true);
        }
        const waitForBucket = page.waitForResponse(r => /\/notifications\?/.test(r.url()) && new URL(r.url()).searchParams.get('bucket') === 'history' && r.ok());
        await pop.getByRole('button', { name: 'History', exact: true }).click();
        await waitForBucket;
        const waitForUnread = page.waitForResponse(r => /\/notifications\?/.test(r.url()) && new URL(r.url()).searchParams.get('unread') === 'true' && r.ok());
        await pop.getByRole('checkbox', { name: 'Unread only' }).check();
        await waitForUnread;
        await page.keyboard.press('Escape');
        await pop.waitFor({ state: 'hidden' });
        assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
        console.log('NT-01 mounted read-only smoke passed:', viewport);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
