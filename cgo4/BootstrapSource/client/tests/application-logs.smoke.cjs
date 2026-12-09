const {securePost}=require('./credential-envelope.cjs');
// Run against server/tests/ApplicationLogs.Smoke's disposable seeded database and a local API/client pair.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { request, chromium } = require('playwright');
const fixturePath = process.env.PTS_TEST_FIXTURE;
if (!fixturePath) throw Error('PTS_TEST_FIXTURE is required; never run with production credentials.');
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
const baseURL = process.env.PTS_TEST_API_URL || 'http://127.0.0.1:5089';
const appURL = process.env.PTS_TEST_APP_URL || 'http://127.0.0.1:5173';
let checks = 0;
function check(value, title) { assert.ok(value, title); console.log('PASS:', title); checks++; }
async function login(code) {
  const context = await request.newContext({ baseURL });
  let token = (await (await context.get('/api/auth/antiforgery')).json()).token;
  const response = await securePost(context,'/api/auth/login', { headers: { 'X-CSRF-Token': token }, data: { userCode: code, password: 'Demo-Employee-2026!' } });
  assert.equal(response.status(), 200, await response.text());
  token = (await (await context.get('/api/auth/antiforgery')).json()).token;
  return { context, token, post: (path, data) => context.post(path, { data, headers: { 'X-CSRF-Token': token } }) };
}
(async () => {
  const anonymous = await request.newContext({ baseURL });
  check((await anonymous.get('/api/application-logs/context')).status() === 401, 'anonymous viewer API access denied');
  const operator = await login('EMP-001'), other = await login('EMP-002');
  check((await (await operator.context.get('/api/application-logs/access')).json()).allowed === true, 'operator capability is visible');
  check((await (await other.context.get('/api/application-logs/access')).json()).allowed === false, 'nonoperator capability is hidden');
  const params = new URLSearchParams({ fromUtc: new Date(Date.now() - 86400000).toISOString(), toUtc: new Date(Date.now() + 60000).toISOString(), module: 'ViewerFixture' });
  const ctxResponse = await operator.context.get('/api/application-logs/context?' + params);
  assert.equal(ctxResponse.status(), 200, await ctxResponse.text());
  const context = await ctxResponse.json();
  check(/no-store/.test(ctxResponse.headers()['cache-control']), 'query contexts are not cacheable');
  const body = { GridId: 1021, PageNumber: 1, PageSize: 25, IncludeSchema: true, ContextIds: { logQuery: context.token } };
  const result = await operator.post('/api/grids/query', body);
  assert.equal(result.status(), 200, await result.text());
  const page = await result.json();
  check(page.Schema.RowIdColumnId === 84501 && page.Data.Rows.length === 25 && typeof page.Data.Rows[0]['84501'] === 'string', 'actual GridId API returns paged schema and exact string IDs');
  check(/no-store/.test(result.headers()['cache-control']), 'diagnostic grid responses are not cacheable');
  check(!JSON.stringify(page.Data.Rows).includes('Fixture.Save'), 'main list never sends exception stacks');
  const summaryResponse = await operator.context.get('/api/application-logs/summary?' + new URLSearchParams({ token: context.token }));
  assert.equal(summaryResponse.status(), 200, await summaryResponse.text());
  const summary = await summaryResponse.json();
  check(summary.failedRequests === 2 && summary.exceptionEvents === 3, 'summary counts distinct failed requests without counting exception rows twice');
  const reference = await operator.context.get('/api/application-logs/' + fixture.exceptionId + '/reference');
  check(reference.status() === 200 && Object.keys(await reference.json()).join(',') === 'id', 'route preflight sends only a saved ID, without prefetching diagnostics');
  const detailResponse = await operator.context.get('/api/application-logs/' + fixture.exceptionId);
  assert.equal(detailResponse.status(), 200, await detailResponse.text());
  const detail = await detailResponse.json();
  check(detail.log.id === fixture.exceptionId && detail.relatedApiRequest.statusCode === 500 && detail.relatedRequestCount === 1, 'detail correlates a saved exception to the actual request summary');
  check(detail.log.createdUtc.endsWith('Z') && detail.timelineToken, 'detail timestamps are explicitly UTC and timeline has its own context');
  const timeline = await operator.post('/api/grids/query', { ...body, GridId: 1022, ContextIds: { logQuery: detail.timelineToken } });
  assert.equal(timeline.status(), 200, await timeline.text());
  check((await timeline.json()).Data.TotalCount === 2, 'actual timeline GridId returns correlated events');
  const noRequest = await (await operator.context.get('/api/application-logs/' + fixture.noRequestId)).json();
  check(noRequest.timelineToken === null && noRequest.relatedApiRequest === null, 'uncorrelated events do not invent a request or timeline');
  const big = await (await operator.context.get('/api/application-logs/' + fixture.bigId)).json();
  check(big.log.id === fixture.bigId, 'large selected ID remains exact through the detail API');
  for (const path of ['/api/application-logs/context','/api/application-logs/summary?token=' + encodeURIComponent(context.token), '/api/application-logs/' + fixture.exceptionId, '/api/grids/1021/preferences', '/api/application-logs/' + fixture.exceptionId + '/reference']) {
    check((await other.context.get(path)).status() === 403, 'direct unauthorized GET denied: ' + path.split('?')[0]);
  }
  for (const [path, payload] of [
    ['/api/grids/query', body], ['/api/grids/query', { ...body, GridId: 1022, ContextIds: { logQuery: detail.timelineToken } }],
    ['/api/grids/chooser-metadata', { GridId: 1021 }], ['/api/grids/distinct-values', { ...body, ColumnId: 84505 }],
    ['/api/grids/export', { ...body, Format: 'csv' }],
  ]) check((await other.post(path, payload)).status() === 403, 'direct unauthorized grid operation denied: ' + path);
  check((await operator.post('/api/grids/query', { ...body, ContextIds: { logQuery: context.token + 'tamper' } })).status() === 400, 'tampered context rejected');
  check((await operator.post('/api/grids/query', { ...body, GridId: 1022 })).status() === 400, 'list context cannot be reused as a timeline context');
  check((await operator.post('/api/grids/query', { ...body, PageSize: 101 })).status() === 400, 'server enforces maximum log page size');
  check((await operator.post('/api/grids/query', { ...body, PageSize: 'bad' })).status() === 400, 'malformed paging is a safe rejection');
  check((await operator.post('/api/grids/export', { ...body, Format: 'csv' })).status() === 403, 'diagnostic export remains disabled even for an operator');
  check((await operator.context.get('/api/application-logs/context?fromUtc=2026-01-01T00:00:00Z&toUtc=2026-11-21T00:00:00Z')).status() === 400, 'unbounded query range rejected');
  check((await operator.context.get('/api/application-logs/context?fromUtc=2026-11-21T00:00:00&toUtc=2026-11-21T01:00:00')).status() === 400, 'offset-less dates cannot silently infer the server timezone');
  check((await operator.context.get('/api/application-logs/context?'+new URLSearchParams({fromUtc:'2026-11-21T05:30:00+05:30',toUtc:'2026-11-21T06:30:00+05:30'}))).status() === 200, 'explicit timezone offsets remain supported');
  check((await operator.context.get('/api/application-logs/context?userId=2147483648')).status() === 400, 'account IDs outside INT range are safely rejected');
  const distinct = await operator.post('/api/grids/distinct-values', { ...body, ColumnId: 84505 });
  assert.equal(distinct.status(), 200, await distinct.text());
  check((await distinct.json()).values.includes('Error'), 'column filter distinct values use the protected GridId scope');
  const prefs = await operator.context.get('/api/grids/1021/preferences');
  assert.equal(prefs.status(), 200, await prefs.text());
  check((await prefs.json()).GridId === 1021, 'new GridId preferences validate against the registered SQL metadata');
  check((await operator.context.get('/api/application-logs/9223372036854775807')).status() === 404, 'missing or retained-away event returns 404');
  check(!(await operator.post('/api/grids/query',{...body,GridId:1023})).ok(),'retired diagnostic GridId rejected');
  check(!(await operator.context.get('/api/application-logs/groups/1/context')).ok(),'retired group route unavailable');
  const employeeRows=await other.post('/api/grids/query',{GridId:1010,PageNumber:1,PageSize:25,IncludeSchema:true});
  assert.equal(employeeRows.status(),200,await employeeRows.text());
  check((await employeeRows.json()).Data.Rows.length>=2,'existing Employee GridId remains available to a normal signed-in user');
  check((await other.context.get('/api/grids/1010/preferences')).status()===200,'existing business-grid preferences are unaffected by the diagnostic gate');
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.PTS_TEST_CHROMIUM || undefined, args: ['--no-sandbox','--disable-dev-shm-usage'] });
  } catch (error) {
    fs.writeFileSync(require('node:path').join(require('node:path').dirname(fixturePath), 'browser-limitation.txt'), String(error));
    console.log('BLOCKED: Chromium launch unavailable; API/SQL tests passed, browser acceptance is not marked passed.');
  }
  if (browser) {
    try {
      const state = await operator.context.storageState();
      const browserContext = await browser.newContext({ storageState: state });
      const tab = await browserContext.newPage();
      const failures=[];tab.on('pageerror', e=>failures.push(String(e)));
      await tab.goto(appURL); await tab.getByRole('button',{name:'Application Logs',exact:true}).waitFor();
      await tab.getByRole('button',{name:'Application Logs',exact:true}).click();
      await tab.getByRole('button',{name:'Application Logs Search',exact:true}).click();
      await tab.locator('#logs-module').fill('ViewerFixture');await tab.getByRole('button',{name:'Search',exact:true}).click();
      await tab.getByRole('button',{name:/literal exception/}).first().waitFor();
      await tab.getByRole('button',{name:/literal exception/}).first().click();
      await tab.locator('[data-section-id="application-log-information"]').waitFor();
      await tab.locator('[data-section-id="application-log-api-request"]').waitFor();
      check(await tab.locator('[data-section-id^="application-log-"]').count()===2,'only the two required detail sections are shown');
      for(const name of ['Overview','Exception & Context','Request Timeline']){
        check(await tab.getByRole('tab',{name,exact:true}).count()===0,`${name} tab is absent`);
      }
      check(await tab.locator('[data-section-id="application-log-information"] img').count()===0,'stored HTML-like content is escaped in the real browser');
      check(await tab.locator('textarea[name="message"]').evaluate(el=>el.readOnly),'log message remains read-only');
      await tab.getByRole('button',{name:'Back to List',exact:true}).click();
      check(await tab.locator('#logs-module').count()===0,'inline log filters are absent');
      check(await tab.getByRole('tab',{name:'Repeated Errors',exact:true}).count()===0,'retired tab is absent');
      await tab.getByRole('button',{name:'Application Logs Search',exact:true}).click();
      check(await tab.locator('#logs-module').inputValue()==='ViewerFixture','Back restores the applied filter draft');
      await tab.getByRole('button',{name:'Cancel',exact:true}).click();
      await tab.setViewportSize({width:390,height:844});
      check(await tab.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'narrow viewport has no page-level horizontal overflow');
      check(failures.length===0,'list/detail navigation produces no browser exceptions');
    } finally {await browser.close();}
  }
  await operator.context.dispose();await other.context.dispose();await anonymous.dispose();
  fs.writeFileSync(require('node:path').join(require('node:path').dirname(fixturePath), 'api-results.json'), JSON.stringify({checks,browser:!!browser},null,2));
  console.log(`PASS: ${checks} actual API/browser checks.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
