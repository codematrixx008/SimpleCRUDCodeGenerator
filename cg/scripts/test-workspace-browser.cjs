// Optional browser harness. Uses real workspace HTTP endpoints and explicit API-compatible metadata fixtures.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const project = path.resolve(__dirname, '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'so-browser-'));
const evidence = [];
let api;
let vite;
let browser;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const base = 'http://127.0.0.1:5087/api';
async function call(route, body, origin) {
  const response = await fetch(base + route, { method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
}
function check(label, actual, expected) { assert.equal(actual, expected, label); evidence.push({ label, result: 'Pass', actual }); }
async function ready(url) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { const response = await fetch(url); if (response.status < 500) return; } catch {}
    await delay(200);
  }
  throw new Error('Server startup timed out: ' + url);
}
(async () => {
  const log = fs.openSync(path.join(temporary, 'api.log'), 'w');
  api = spawn('dotnet', ['run', '--no-build', '--project', 'Server/CodeGenerator.Api.csproj', '--no-launch-profile', '--urls', 'http://127.0.0.1:5087'], {
    cwd: project, stdio: ['ignore', log, log], env: { ...process.env, ASPNETCORE_ENVIRONMENT: 'Development',
      Workspaces__EnableFilesystem: 'true', Workspaces__ApprovedRoots__0: temporary,
      Workspaces__RegistrationDirectory: path.join(temporary, 'registrations') } });
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5173'], {
    cwd: project, stdio: 'ignore', env: { ...process.env, API_PROXY_TARGET: 'http://127.0.0.1:5087' } });
  await ready(base + '/workspaces');
  await ready('http://127.0.0.1:5173');
  check('unapproved origin denied', (await call('/workspaces', undefined, 'https://unapproved.example')).status, 403);
  check('unknown workspace', (await call('/workspaces/' + 'a'.repeat(32))).status, 404);
  check('unapproved root', (await call('/workspaces/validate', { name: 'Bad', rootPath: '/tmp/outside-approved', mode: 'New' })).status, 403);
  const request = { name: 'Browser workspace', rootPath: path.join(temporary, 'empty'), mode: 'New' };
  check('validate new', (await call('/workspaces/validate', request)).status, 200);
  check('validate no source writes', fs.existsSync(request.rootPath), false);
  const registration = await call('/workspaces', request);
  check('register', registration.status, 200);
  check('get registration', (await call('/workspaces/' + registration.body.workspaceId)).status, 200);
  check('new mode guarded', (await call('/generation/workspace/preview', { workspaceId: registration.body.workspaceId,
    workspaceRevision: 1, generation: { modules: [], artifactTypes: [] } })).status, 422);
  check('malformed apply rejected', (await call('/generation/workspace/apply', {})).status, 400);
  fs.writeFileSync(path.join(project, 'docs/evidence/workspace-api-http.json'), JSON.stringify(evidence, null, 2) + '\n');
  if (process.env.WORKSPACE_HTTP_ONLY === '1') { console.log('PASS real workspace HTTP checks:', evidence.length); return; }
  const { chromium } = require(require.resolve('playwright', { paths: [process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES || process.cwd()] }));
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('http://127.0.0.1:5173');
  await page.getByRole('heading', { name: 'Workspace Configuration' }).waitFor();
  check('workspace setup renders', await page.getByRole('button', { name: 'Save and Continue' }).isDisabled(), true);
  await page.getByText('Project name', { exact: false }).locator('input').fill('UI validated');
  await page.getByText('Root path', { exact: false }).locator('input').fill(path.join(temporary, 'ui-empty'));
  await page.getByText('Mode', { exact: true }).locator('select').selectOption('New');
  await page.getByRole('button', { name: 'Validate', exact: true }).click();
  await page.getByRole('button', { name: 'Save and Continue' }).waitFor({ state: 'visible' });
  await page.waitForFunction(() => ![...document.querySelectorAll('button')].find(b => b.textContent === 'Save and Continue')?.disabled);
  check('validated UI enables continue', await page.getByRole('button', { name: 'Save and Continue' }).isEnabled(), true);
  // Avoid live SQL claims: metadata is intentionally intercepted with a committed-fixture compatible shape.
  const fixture = JSON.parse(fs.readFileSync(path.join(project, 'tests/fixtures/react-list/countries.json'), 'utf8'));
  await page.route('**/api/appTables', route => route.fulfill({ json: [{ tableId: 8400, tableName: 'Country', displayName: 'Country', schemaName: 'dbo' }] }));
  await page.route('**/api/appColumns', route => route.fulfill({ json: fixture.Columns || fixture.columns }));
  await page.getByRole('button', { name: 'Save and Continue' }).click();
  await page.getByRole('button', { name: 'UI validated · Switch Workspace' }).waitFor();
  check('selected workspace displayed', await page.getByRole('button', { name: 'UI validated · Switch Workspace' }).count(), 1);
  await page.getByRole('button', { name: 'UI validated · Switch Workspace' }).click();
  await page.getByRole('heading', { name: 'Workspace Configuration' }).waitFor();
  check('workspace switch returns setup', true, true);
  check('browser uncaught exceptions', pageErrors.length, 0);
  fs.writeFileSync(path.join(project, 'docs/evidence/workspace-browser-http.json'), JSON.stringify({ fixtureDisclosure: 'Real workspace API; metadata routes use explicit fixtures; no live SQL claim.', checks: evidence }, null, 2) + '\n');
  console.log('PASS workspace browser and HTTP checks:', evidence.length);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await browser?.close();
  api?.kill(); vite?.kill();
  await delay(200);
  fs.rmSync(temporary, { recursive: true, force: true });
});
