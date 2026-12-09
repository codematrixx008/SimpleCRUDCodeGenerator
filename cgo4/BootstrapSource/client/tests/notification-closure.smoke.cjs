const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { app, client, signIn } = require('./account-test.cjs');

async function status(request, expected) {
  const result = await request;
  assert.equal(result.status, expected, JSON.stringify(result.value));
  return result.value;
}

async function run() {
  assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
  assert.ok(process.env.PTS_TEST_NOTIFICATION_API_DLL);
  const owner = client();
  const other = client();
  const { userId } = await status(owner.login('EMP-001'), 200);
  const { userId: otherId } = await status(other.login('EMP-002'), 200);
  const fileDir = mkdtempSync(join(tmpdir(), 'pts-notice-'));
  const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM, headless: true, args: ['--no-sandbox'] });
  try {
    function publish(input, overrideEnvironment = {}) {
      const file = join(fileDir, 'notice.json');
      writeFileSync(file, JSON.stringify(input), { mode: 0o600 });
      const result = execFileSync(process.env.PTS_TEST_DOTNET || 'dotnet',
        [process.env.PTS_TEST_NOTIFICATION_API_DLL, '--notification-publish', file],
        { encoding: 'utf8', env: { ...process.env, ...overrideEnvironment }, stdio: ['ignore', 'pipe', 'pipe'] });
      return JSON.parse(result).id;
    }
    const options = (method, body, headers) => ({ method, body, headers });
    const preferences = '/account/preferences';
    const prefix = '/notifications';
    const notice = { eventId: randomUUID(), userIds: [userId],
      expiresUtc: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
      template: 'EmployeeAcknowledgement', severity: 'CriticalL2' };
    const itemId = publish(notice);
    const item = await status(owner.request(`${prefix}/${itemId}`), 200);
    assert.equal(item.policyVersion, 'closure-test-v2');
    assert.deepEqual(item.postponeOptions, [15]);
    assert.equal(item.messageVersion, 1);
    assert.throws(() => publish({ ...notice, eventId: randomUUID() },
      { Notifications__CriticalPolicy__CriticalL2__Allow60: 'true' }), error =>
      error.stderr.includes('requires a new version'));
    for (let attempt = 0; attempt < 20; attempt++) {
      const state = await status(owner.request(`${prefix}/${itemId}/history`), 200);
      if (state.entries.some(entry => entry.actionName === 'Activate')) break;
      await new Promise(resolve => setTimeout(resolve, 125));
    }
    const latest = await status(owner.request(`${prefix}/${itemId}`), 200);
    await status(owner.request(`${prefix}/${itemId}/actions`, options('POST', {
      action: 'Postpone', operationId: randomUUID(), version: latest.version, minutes: 60,
    })), 422);
    await status(owner.request(`${prefix}/${itemId}/actions`, options('POST', {
      action: 'Read', operationId: randomUUID(), version: item.version, extra: 'rejected',
    })), 400);
    await status(owner.request(`${prefix}/${itemId}/actions`, options('POST', {
      action: 'Acknowledge', operationId: randomUUID(), version: item.version, note: 'x'.repeat(241),
    })), 422);
    await status(owner.request(`${prefix}/${itemId}/actions`, options('POST', {
      action: 'Acknowledge', operationId: randomUUID(), version: item.version, note: 'x'.repeat(8000),
    })), 413);
    await status(owner.request(`${prefix}/target/${notice.eventId}`), 200);
    await status(other.request(`${prefix}/target/${notice.eventId}`), 404);
    await status(owner.request(`${prefix}/${itemId}/actions`, options('POST', {
      action: 'Acknowledge', operationId: randomUUID(), version: item.version,
    }, { 'X-Notification-Account': String(otherId) })), 409);
    assert.equal((await status(owner.request(`${prefix}/${itemId}`), 200)).state, 'ActionRequired');

    const context = await browser.newContext({ viewport: { width: 390, height: 730 } });
    const page = await context.newPage();
    const acceptedTarget = page.waitForResponse(response => response.url().includes(`/notifications/target/${notice.eventId}`) && response.ok());
    await signIn(page, `/app?notifications=1#notification=${notice.eventId}`);
    await acceptedTarget;
    await page.locator('.app-notification-trigger[aria-expanded="true"]').waitFor({ state: 'attached' });
    // Capture whether the protected return route opened the bell behind the mandatory modal.
    const dialog = page.getByRole('dialog', { name: 'Employee action required' });
    await dialog.waitFor();
    await dialog.getByLabel('Optional action note').fill('Reviewed during closure QA.');
    await dialog.getByRole('button', { name: 'Acknowledge' }).click();
    await dialog.waitFor({ state: 'hidden' });
    const bell = page.locator('.app-notification-trigger');
    if ((await bell.getAttribute('aria-expanded')) === 'false') await bell.click();
    await page.getByRole('button', { name: 'History', exact: true }).waitFor();
    const history = await status(owner.request(`${prefix}/${itemId}/history`), 200);
    assert.ok(history.entries.some(entry => entry.actionName === 'Acknowledge' && entry.note === 'Reviewed during closure QA.'));
    await status(other.request(`${prefix}/${itemId}/history`), 404);

    await status(owner.request(preferences, options('PATCH', { 'notification.quietHours': '25:00-07:00' })), 422);
    await status(owner.request(preferences, options('PATCH', { 'notification.quietHours': '07:00-07:00' })), 422);
    const saved = await status(owner.request(preferences, options('PATCH', { 'notification.quietHours': '22:00-07:00' })), 200);
    assert.equal(saved.values['notification.quietHours'], '22:00-07:00');
    assert.equal((await status(other.request(preferences), 200)).values['notification.quietHours'], 'off');
    await status(owner.request(preferences, options('PATCH', { 'notification.quietHours': null })), 200);

    const announcement = { eventId: randomUUID(), allActive: true, template: 'OfficeAnnouncement', severity: 'Warning' };
    const broadcast = publish(announcement);
    const pastUtc = new Date(Math.floor(Date.now() / 60_000) * 60_000 - 120_000);
    const startInKolkata = new Date(pastUtc.getTime() + 330 * 60_000).toISOString().slice(0, 16);
    const localNotice = { ...announcement, eventId: randomUUID(), startsLocal: startInKolkata, timeZone: 'Asia/Kolkata' };
    const localId = publish(localNotice);
    const ingested = await status(owner.request(`${prefix}/${localId}`), 200);
    assert.equal(new Date(ingested.startsUtc).toISOString(), pastUtc.toISOString());
    assert.equal(publish({ ...announcement, eventId: localNotice.eventId, startsUtc: pastUtc.toISOString() }), localId);
    assert.throws(() => publish({ ...announcement, eventId: randomUUID(), startsLocal: '2026-10-25T01:30', timeZone: 'Europe/London' }),
      error => error.stderr.includes('invalid or ambiguous'));
    await status(owner.request(`${prefix}/${broadcast}`), 200);
    await status(other.request(`${prefix}/${broadcast}`), 200);
    await status(other.request(`${prefix}/operations`), 403);
    assert.ok(Array.isArray((await status(owner.request(`${prefix}/operations`), 200)).alerts));
    await page.getByRole('link', { name: 'Notification operations', exact: true }).waitFor();
    await page.getByText('Warning', { exact: true }).first().waitFor();
    await page.getByText(/unread in inbox.*match current filter.*on this page/).waitFor();
    const operations = await context.newPage();
    await operations.goto(app + '/app/notification-operations');
    await operations.getByRole('heading', { name: 'Notification operations' }).waitFor();
    await operations.getByRole('heading', { name: 'Threshold alerts' }).waitFor();

    const wrongContext = await browser.newContext();
    let liveSocket;
    let socketCount = 0;
    await wrongContext.routeWebSocket(/\/notifications\/hub\?/, socket => {
      socketCount++;
      liveSocket = socket;
      socket.connectToServer();
    });
    const wrong = await wrongContext.newPage();
    const deniedTarget = wrong.waitForResponse(response => response.url().includes(`/notifications/target/${notice.eventId}`) && response.status() === 404);
    await signIn(wrong, `/app?notifications=1#notification=${notice.eventId}`, 'EMP-002');
    await deniedTarget;
    assert.equal(await wrong.locator('.app-notification-trigger').getAttribute('aria-expanded'), 'false');
    await wrong.locator('.app-notification-trigger').click();
    const historyButton = wrong.getByRole('button', { name: 'History', exact: true });
    const historyUrl = /\/api\/notifications\?bucket=history(?:&|$)/;
    const initialHistory = wrong.waitForResponse(response => historyUrl.test(response.url()) && response.ok());
    await historyButton.click();
    await initialHistory;
    await wrong.getByText('Live updates unavailable. The inbox refreshes periodically.').waitFor({ state: 'hidden' });
    assert.ok(liveSocket);
    assert.equal(socketCount, 1);
    const listRequests = [];
    wrong.on('request', request => { if (historyUrl.test(request.url())) listRequests.push(request); });
    const refreshedHistory = wrong.waitForResponse(response => historyUrl.test(response.url()) && response.ok());
    for (let index = 0; index < 5; index++) {
      liveSocket.send(JSON.stringify({
        type: 1, target: 'InboxChanged', arguments: [{ eventId: randomUUID() }],
      }) + '\x1e');
    }
    await refreshedHistory;
    assert.equal(listRequests.length, 1);
    assert.equal(socketCount, 1);
    assert.equal(await historyButton.getAttribute('aria-pressed'), 'true');
    console.log('PASS A burst of five live inbox hints refreshed the current bucket once without creating another Hub.');

    const badBrowserSession = other.cookieHeader().split('; ').map(cookie => {
      const separator = cookie.indexOf('=');
      return { name: cookie.slice(0, separator), value: cookie.slice(separator + 1), url: app };
    });
    await context.addCookies(badBrowserSession);
    await page.getByRole('button', { name: 'History', exact: true }).click();
    await page.waitForURL('**/login');
    console.log('PASS Configured policy snapshots and version collision, strict validation, authorization, notes, protected return path, quiet preferences, all-active publish and authorized operations.');
  } finally {
    await browser.close();
    rmSync(fileDir, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
