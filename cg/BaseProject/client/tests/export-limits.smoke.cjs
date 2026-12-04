// Seed only a disposable DB using the documented ACPTLIMIT fixture SQL before running.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { client } = require('./account-test.cjs');
assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
const output = path.join(process.env.PTS_TEST_OUTPUT, 'export-limits'); fs.mkdirSync(output, { recursive: true });
(async () => {
  const account = client(); assert.equal((await account.login()).status, 200);
  const token = (await account.request('/auth/antiforgery')).value.token;
  const query = Search => ({ GridId: 1011, PageNumber: 1, PageSize: 250, ColumnIds: [83803, 83802], Search, Sort: [{ ColumnId: 83803, Direction: 'asc' }], ContextIds: {} });
  const request = async (Format, GridQuery, status = 200, SelectedRowIds) => {
    const started = performance.now();
    const response = await fetch((process.env.PTS_TEST_API || 'http://127.0.0.1:5089/api') + '/exports/download', {
      method: 'POST', signal: AbortSignal.timeout(150000),
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token, Cookie: account.cookieHeader() },
      body: JSON.stringify({ Format, GridQuery, Scope: SelectedRowIds ? 'selected' : 'allMatching', SelectedRowIds }),
    });
    if (response.status !== status) assert.fail(`${Format}: HTTP ${response.status}: ${await response.text()}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const metric = { format: Format, status, bytes: bytes.length, milliseconds: Math.round(performance.now() - started) };
    metrics.push(metric); console.log(JSON.stringify(metric));
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ status: 'Running', metrics }, null, 2));
    assert.match(response.headers.get('cache-control'), /no-store/);
    if (status === 200) assert.match(response.headers.get('content-disposition'), /attachment/);
    return bytes;
  };
  const metrics = [];
  try {
    const zero = await request('csv', query('ACPTLIMIT-MISSING')); assert.equal(zero.toString().split('\r\n').length, 1);
    const one = await request('csv', query('ACPTLIMIT-00001')); assert.equal(one.toString().split('\r\n').length, 2); assert.ok(one.includes(Buffer.from('सीमा 1')));
    const all = query('ACPTLIMIT-');
    const limited = { ...all, Filters: { Columns: { 83803: { Rule: { Id: 'ceiling', ColumnId: 83803, Operator: 'notEquals', Value: 'ACPTLIMIT-50001' } } } } };
    const fifty = await request('csv', limited); assert.equal(fifty.toString().split('\r\n').length, 50001);
    const overflow = JSON.parse((await request('csv', all, 422)).toString()); assert.equal(overflow.code, 'EXPORT_ROW_LIMIT');
    const xlsx = await request('xlsx', limited); assert.equal(xlsx.subarray(0, 4).toString('hex'), '504b0304'); fs.writeFileSync(path.join(output, '50000.xlsx'), xlsx);
    const pdf = await request('pdf', limited); assert.equal(pdf.subarray(0, 5).toString(), '%PDF-'); fs.writeFileSync(path.join(output, '50000.pdf'), pdf);
    const times = [];
    for (let index = 0; index < 40; index++) {
      const start = performance.now(); const response = await account.request('/grids/query', { method: 'POST', body: { ...all, PageNumber: index % 4 + 1, IncludeSchema: true } });
      assert.equal(response.status, 200); assert.equal(response.value.Data.TotalCount, 50001); assert.equal(response.value.Data.Rows.length, 250); times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    metrics.push({ pagedReads: 40, rows: 50001, p50Milliseconds: times[19], p95Milliseconds: times[37], note: 'One local sequential workload; no production SLA or cache benefit inferred.' });
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ status: 'Passed', metrics }, null, 2));
    console.log('PASS real SQL/API 0/1/50000/50001 row boundaries, Unicode, CSV/XLSX/PDF and measured page latency.');
  } catch (error) {
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ status: 'Failed', metrics, error: error.stack }, null, 2)); throw error;
  }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
