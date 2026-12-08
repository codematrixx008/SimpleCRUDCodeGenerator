const {seal}=require('./credential-envelope.cjs');
const assert = require('node:assert/strict');

const app = process.env.PTS_TEST_APP || 'http://127.0.0.1:5173';
const api = process.env.PTS_TEST_API || 'http://127.0.0.1:5089/api';
const password = () => {
  assert.ok(process.env.PTS_TEST_PASSWORD, 'Set PTS_TEST_PASSWORD to the demo seed password.');
  return process.env.PTS_TEST_PASSWORD;
};

function client() {
  const cookies = new Map();
  let csrf;
  async function request(path, { method = 'GET', body, token, headers = {}, verify = true } = {}) {
    const writing = !['GET', 'HEAD', 'OPTIONS'].includes(method);
    if (writing && verify && !token && !csrf) await renew();
    const operation = path.match(/^\/auth\/(login|activate|reset-password)$/)?.[1];
    if (verify && operation && body && Object.hasOwn(body,'password')) {
      const challenge = await request('/auth/credential-challenge',{method:'POST',body:{operation}});
      assert.equal(challenge.status,200);
      body = seal(challenge.value,operation,body);
    }
    const response = await fetch(api + path, {
      method,
      headers: {
        ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: 'Bearer ' + token } : { Cookie: cookieHeader() }),
        ...(writing && verify && !token ? { 'X-CSRF-Token': csrf } : {}),
        ...headers,
      },
      body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    for (const setCookie of response.headers.getSetCookie()) {
      const [cookie] = setCookie.split(';');
      const separator = cookie.indexOf('=');
      const name = cookie.slice(0, separator);
      const value = cookie.slice(separator + 1);
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    return {
      status: response.status,
      headers: response.headers,
      value: response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text(),
    };
  }
  function cookieHeader() { return [...cookies].map(([key, value]) => `${key}=${value}`).join('; '); }
  async function renew() {
    const response = await request('/auth/antiforgery');
    assert.equal(response.status, 200, JSON.stringify(response.value));
    csrf = response.value.token;
  }
  async function login(userCode = 'EMP-001', secret = password(), rememberMe) {
    await renew();
    const response = await request('/auth/login', { method: 'POST', body: { userCode, password: secret, ...(rememberMe === undefined ? {} : { rememberMe }) } });
    if (response.status === 200) await renew();
    return response;
  }
  return { request, login, cookieHeader };
}

async function signIn(page, path = '/', userCode = 'EMP-001', secret = password(), rememberMe = false) {
  const responses = [];
  const track = response => { if (response.url().includes('/api/')) responses.push([response.request().method(), new URL(response.url()).pathname, response.status()]); };
  page.on('response', track);
  await page.goto(app + path);
  await page.locator('input[name="userCode"]').fill(userCode);
  await page.locator('input[name="password"]').fill(secret);
  const remember = page.locator('input[name="rememberMe"]');
  assert.equal(await remember.isChecked(), false);
  if (rememberMe) await remember.check();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  try { await page.locator('.topbar-actions .app-navbar-language').waitFor(); }
  catch (error) {
    console.error('Browser sign-in:', new URL(page.url()).pathname, await page.locator('body').innerText(), responses);
    throw error;
  } finally { page.off('response', track); }
}

module.exports = { app, client, signIn };
