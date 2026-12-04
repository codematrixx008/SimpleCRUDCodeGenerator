const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
const output = process.env.PTS_TEST_OUTPUT;
const fixture = JSON.parse(fs.readFileSync(path.join(output, 'fixture.json'), 'utf8'));
process.env.PTS_TEST_PASSWORD = fixture.password;
const { client } = require('./account-test.cjs');
function sql(text) {
  const file = path.join(output, 'country-failure-query.sql'); fs.writeFileSync(file, text);
  const result = execFileSync(process.env.PTS_TEST_DOTNET, ['run', '--no-build', '--project', 'server/tests/Architecture.AR02.RuntimeSmoke', '--', '.', 'query', file], { encoding: 'utf8', env: process.env });
  return JSON.parse(result.trim());
}
(async () => {
  const c = client(); assert.equal((await c.login('ADMIN')).status, 200);
  let response;
  sql("EXEC sys.sp_rename 'dbo.Country','AR02CountryHidden'; SELECT 1 AS Renamed;");
  try { response = await c.request('/countries', { method: 'POST', body: { isoCode: 'QY', name: 'AR02 controlled SQL failure' } }); }
  finally { sql("EXEC sys.sp_rename 'dbo.AR02CountryHidden','Country'; SELECT 1 AS Restored;"); }
  assert.equal(response.status, 500);
  assert.doesNotMatch(JSON.stringify(response.value), /SqlException|Invalid object|Password=/i);
  const trace = String(response.value.traceId).replaceAll("'", "''");
  const rows = sql(`SELECT EventKind,Source,RequestId,Module,Route,StatusCode,Exception,OtherInfo FROM dbo.ApplicationLogs WHERE RequestId='${trace}' ORDER BY ApplicationLogId;`);
  const failures = rows.filter(r => r.EventKind === 'Exception');
  assert.equal(failures.length, 1);
  assert.match(failures[0].Source, /CountryRepository.*Save/);
  assert.match(failures[0].Exception, /SqlException/);
  assert.equal(failures[0].Module, 'Country');
  assert.equal(failures[0].Route, 'api/countries');
  if (failures[0].OtherInfo) JSON.parse(failures[0].OtherInfo);
  assert.equal(rows.filter(r => r.EventKind === 'ApiRequest' && r.StatusCode === 500).length, 1);
  console.log('PASS: actual Country repository SQL failure retains origin, Country module, original route, one exception plus API completion and valid JSON; response hides SQL internals');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
