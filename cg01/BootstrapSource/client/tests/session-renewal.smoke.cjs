const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const { chromium } = require('playwright');
const { app, client, signIn } = require('./account-test.cjs');

const name = 'PTS.Office.Employee.Session';
const workspace = '/app/employee/t/1000/1002/r/1';

function sessionCookie(response) {
  return response.headers.getSetCookie().find(value => value.startsWith(`${name}=`));
}

function expiry(response) {
  const cookie = sessionCookie(response);
  const value = cookie?.match(/(?:^|;\s*)expires=([^;]+)/i)?.[1];
  assert.ok(value, 'Expected a persistent authentication cookie');
  return Date.parse(value);
}

async function expect(promise, status) {
  const response = await promise;
  assert.equal(response.status, status, JSON.stringify(response.value));
  return response;
}

async function persistence() {
  const standard = client();
  const remembered = client();
  const defaultLogin = await expect(standard.login('EMP-002'), 200);
  const rememberLogin = await expect(remembered.login('EMP-002', undefined, true), 200);
  assert.ok(sessionCookie(defaultLogin));
  assert.doesNotMatch(sessionCookie(defaultLogin), /expires=|max-age=/i);
  assert.match(sessionCookie(rememberLogin), /httponly/i);
  const expectedLifetime = 7 * 86_400_000;
  assert.ok(Math.abs(expiry(rememberLogin) - Date.parse(rememberLogin.headers.get('date')) - expectedLifetime) <= 2_000);
  assert.equal(defaultLogin.value.userId, rememberLogin.value.userId);
  await expect(standard.request('/auth/logout', { method: 'POST', body: {} }), 204);
  assert.equal((await expect(remembered.request('/auth/me'), 200)).value.userCode, 'EMP-002');

  const profile = mkdtempSync(join(tmpdir(), 'pts-remember-me-'));
  const browserOptions = { executablePath: process.env.PTS_TEST_CHROMIUM || undefined, headless: true, args: ['--no-sandbox'] };
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, browserOptions);
    let page = context.pages()[0] ?? await context.newPage();
    await signIn(page, workspace, 'EMP-002', undefined, true);
    const cookie = (await context.cookies()).find(value => value.name === name);
    assert.ok(cookie && cookie.httpOnly && cookie.expires > Date.now() / 1000);
    await context.close();

    context = await chromium.launchPersistentContext(profile, browserOptions);
    page = context.pages()[0] ?? await context.newPage();
    await page.goto(app + workspace);
    await page.locator('input[name="email"]').waitFor();
    assert.equal(new URL(page.url()).pathname, workspace);
    const user = await page.evaluate(async () => (await fetch('/api/auth/me')).json());
    assert.equal(user.userCode, 'EMP-002');
    await page.locator('.topbar').getByRole('button', { name: 'Profile', exact: true }).click();
    await page.getByRole('dialog', { name: 'Profile', exact: true })
      .getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.waitForURL('**/login');
    assert.equal((await context.cookies()).some(value => value.name === name), false);
  } finally {
    await context?.close();
    rmSync(profile, { recursive: true, force: true });
  }
  console.log('PASS legacy login and opt-in persistence, separate browser sessions, real browser close/reopen, deep link and logout.');
}

async function waitUntil(time) {
  await wait(Math.max(0, time - Date.now()));
}

async function standardRenewal() {
  const standard = client();
  const login = await expect(standard.login('EMP-001', undefined, false), 200);
  const origin = Date.parse(login.headers.get('date'));
  const startCookie = sessionCookie(login);
  assert.ok(startCookie);
  assert.doesNotMatch(startCookie, /expires=|max-age=/i);
  await waitUntil(origin + 5_000);
  const renewed = await expect(standard.request('/auth/me'), 200);
  assert.ok(sessionCookie(renewed));
  assert.doesNotMatch(sessionCookie(renewed), /expires=|max-age=/i);
  await waitUntil(origin + 8_500);
  await expect(standard.request('/auth/me'), 200);
}

async function rememberedRenewal() {
  const remembered = client();
  const login = await expect(remembered.login('EMP-002', undefined, true), 200);
  const originalExpiry = expiry(login);
  const origin = originalExpiry - 12_000;
  const absoluteExpiry = origin + 25_000;
  const olderCookie = remembered.cookieHeader();
  const early = await expect(remembered.request('/auth/me'), 200);
  assert.equal(sessionCookie(early), undefined);

  await waitUntil(origin + 7_000);
  const failed = await expect(remembered.request('/grids/query', { method: 'POST', body: {}, verify: false }), 400);
  assert.equal(failed.value.code, 'ANTIFORGERY_FAILED');
  assert.equal(sessionCookie(failed), undefined);
  assert.equal(sessionCookie(await expect(remembered.request('/auth/antiforgery'), 200)), undefined);

  const sendOld = () => expect(remembered.request('/auth/me', { headers: { Cookie: olderCookie } }), 200);
  const parallel = await Promise.all([sendOld(), sendOld()]);
  const renewedExpiry = expiry(parallel[0]);
  assert.ok(renewedExpiry > originalExpiry);
  assert.equal(expiry(parallel[1]), renewedExpiry);
  assert.equal(expiry(await sendOld()), renewedExpiry);

  let currentExpiry = renewedExpiry;
  for (let index = 0; currentExpiry < absoluteExpiry && index < 3; index++) {
    await waitUntil(currentExpiry - 5_000);
    currentExpiry = expiry(await expect(remembered.request('/auth/me'), 200));
  }
  assert.equal(currentExpiry, absoluteExpiry);
  assert.equal(sessionCookie(await expect(remembered.request('/auth/me'), 200)), undefined);
  await waitUntil(absoluteExpiry + 300);
  await expect(remembered.request('/auth/me'), 401);
}

async function logoutDuringRenewal() {
  const browser = client();
  const login = await expect(browser.login('EMP-001', undefined, true), 200);
  const cookieBeforeLogout = browser.cookieHeader();
  await waitUntil(expiry(login) - 5_000);
  const [renewal, logout] = await Promise.all([
    browser.request('/auth/me', { headers: { Cookie: cookieBeforeLogout } }),
    browser.request('/auth/logout', { method: 'POST', body: {}, headers: { Cookie: cookieBeforeLogout } }),
  ]);
  assert.ok([200, 401].includes(renewal.status));
  assert.equal(logout.status, 204);
  await expect(browser.request('/auth/me', { headers: { Cookie: cookieBeforeLogout } }), 401);
  const lateCookie = sessionCookie(renewal)?.split(';', 1)[0];
  if (lateCookie) await expect(browser.request('/auth/me', { headers: { Cookie: lateCookie } }), 401);
}

async function main() {
  assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1', 'Use a disposable SQL Server database.');
  if (process.env.PTS_TEST_SHORT_SESSION === '1') {
    await Promise.all([standardRenewal(), rememberedRenewal(), logoutDuringRenewal()]);
    console.log('PASS both sliding windows, CSRF rejection, concurrent renewal, stale ticket recovery, logout race and absolute expiry.');
  } else {
    await persistence();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
