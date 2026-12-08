const assert = require('node:assert/strict');
const { client } = require('./account-test.cjs');

const api = process.env.PTS_TEST_API || 'http://127.0.0.1:5089/api';
const listIds = [1003, 1004, 1008, 1009, 1010, 1011, 1012, 1013, 1014, 1015];
const sectionIds = [1005, 1006, 1007, 1019, 1020];
const stems = {1003:'phone-numbers',1004:'addresses',1005:'employee-phone-numbers',1006:'owner-addresses',1007:'group-choices',1008:'app-choices',1009:'app-choice-groups',1010:'employees',1011:'departments',1012:'skills',1013:'countries',1014:'states',1015:'cities',1019:'owner-documents',1020:'owner-notes'};
const query = GridId => ({
  GridId, PageNumber: 1, PageSize: 1, IncludeSchema: false, Sort: [],
  Search: '', Criteria: {}, Filters: { Columns: {}, Advanced: { Id: 'root', Combinator: 'and', Rules: [] } },
  ContextIds: {}, TimeZone: 'Asia/Kolkata',
});

async function main() {
  assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
  const account = client();
  assert.equal((await account.login('EMP-001')).status, 200);
  const csrf = await account.request('/auth/antiforgery');
  assert.equal(csrf.status, 200);
  const send = body => fetch(api + '/exports/download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.value.token, Cookie: account.cookieHeader() },
    body: JSON.stringify(body),
  });
  const getFile = async body => {
    const response = await send(body);
    if (!response.ok) assert.fail(`${body.GridQuery.GridId} ${body.Format} HTTP ${response.status} ${await response.text()}`);
    assert.match(response.headers.get('Content-Disposition'), new RegExp(`${stems[body.GridQuery.GridId]}\\.${body.Format}`));
    const type = response.headers.get('Content-Type');
    const contents = Buffer.from(await response.arrayBuffer());
    if (body.Format === 'csv') {
      assert.match(type, /^text\/csv/);
      assert.equal(contents.subarray(0, 3).toString('hex'), 'efbbbf');
    } else if (body.Format === 'xlsx') {
      assert.match(type, /^application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/);
      assert.equal(contents.subarray(0, 4).toString('hex'), '504b0304');
      assert.ok(contents.includes(Buffer.from('xl/worksheets/sheet1.xml')));
    } else {
      assert.match(type, /^application\/pdf/);
      assert.equal(contents.subarray(0, 5).toString(), '%PDF-');
    }
    return contents;
  };

  const types = await account.request('/entity-types');
  assert.equal(types.status, 200);
  const entityTypeId = types.value.find(entity => entity.entityTypeCode === 'EMP').entityTypeId;
  const owner = { entityTypeId, entityId: '1' };
  const contexts = {1005:{employee:'1'},1006:owner,1007:{group:1},1019:owner,1020:owner};
  for (const GridId of [...listIds, ...sectionIds]) {
    const GridQuery = { ...query(GridId), ContextIds: contexts[GridId] ?? {} };
    const schema = await account.request('/grids/query', { method: 'POST', body: { ...GridQuery, IncludeSchema: true } });
    assert.equal(schema.status, 200);
    assert.ok(schema.value.ExportCapabilities);
    assert.deepEqual(schema.value.ExportCapabilities.Formats, ['csv','xlsx','pdf']);
    assert.equal(schema.value.ExportCapabilities.AllowSelected, true);
    assert.equal(schema.value.ExportCapabilities.AllowAllMatching, true);
    assert.equal(schema.value.ExportCapabilities.DateRangeLabel ?? null, GridId === 1010 ? 'Last updated' : null);

    const legacy = await account.request('/grids/export', { method: 'POST', body: { ...GridQuery, Format: 'csv' } });
    assert.equal(legacy.status, 200, `GridId ${GridId}: ${JSON.stringify(legacy.value)}`);
    const request = { GridQuery, Scope: 'allMatching' };
    const csv = await getFile({ ...request, Format: 'csv' });
    assert.equal(csv.toString(), legacy.value.content, `legacy CSV parity for GridId ${GridId}`);
    await getFile({ ...request, Format: 'xlsx' });
    await getFile({ ...request, Format: 'pdf' });
    const visible = schema.value.Schema.Columns.filter(column => !column.IsHidden).slice(0, 2).map(column => column.ColumnId).reverse();
    assert.ok(visible.length > 0);
    const explicitQuery = { ...GridQuery, ColumnIds: visible };
    const explicitLegacy = await account.request('/grids/export', { method: 'POST', body: { ...explicitQuery, Format: 'csv' } });
    assert.equal(explicitLegacy.status, 200);
    const explicitCsv = await getFile({ GridQuery: explicitQuery, Scope: 'allMatching', Format: 'csv' });
    assert.equal(explicitCsv.toString(), explicitLegacy.value.content, `explicit ColumnIds/order byte parity for ${GridId}`);
    console.log(`PASS GridId ${GridId}: default and explicit-column CSV parity, XLSX and PDF`);
  }

  const GridQuery = query(1010);
  Object.assign(GridQuery, {
    Search: 'EMP-',
    Sort: [{ ColumnId: 83703, Direction: 'desc' }],
    Filters: {
      Columns: { 83703: { SelectedValues: ['EMP-002'] } },
      Advanced: { Id: 'root', Combinator: 'and', Rules: [] },
    },
    HeaderLanguage: 'hi',
  });
  const request = { GridQuery, Format: 'csv', Scope: 'selected', SelectedRowIds: ['1', '2'] };
  const csv = (await getFile(request)).toString();
  assert.ok(csv.includes('EMP-002') && !csv.includes('EMP-001'));
  const translated = await account.request('/grids/export', { method: 'POST', body: { ...GridQuery, Format: 'csv', SelectedRowIds: ['1', '2'] } });
  assert.equal(translated.status, 200);
  assert.equal(csv, translated.value.content);

  const dateRange = { FromDate: '1901-01-01', ToDate: '1901-01-06' };
  const dated = (await getFile({ ...request, DateRange: dateRange })).toString();
  assert.ok(!dated.includes('EMP-002'));
  for (const [body, status] of [
    [{ ...request, SelectedRowIds: [] }, 400],
    [{ ...request, Format: 'xls' }, 400],
    ...[[], [83703,83703], [0], [-1], [1.5], ['83703'], {}, true].map(ColumnIds => [{ ...request, GridQuery: { ...GridQuery, ColumnIds } }, 400]),
    [{ ...request, GridQuery: { ...GridQuery, ColumnIds: [999999999] } }, 400],
    [{ ...request, DateRange: { FromDate: '2026-12-01', ToDate: '2026-11-01' } }, 400],
    [{ ...request, GridQuery: query(1011), DateRange: dateRange }, 400],
    [{ ...request, GridQuery: query(1019) }, 400],
    ...[1016,1017,1018,1021,1022,1024,1025,1030,1031,1032,1033,1042].map(GridId => [{ ...request, GridQuery: query(GridId) }, 404]),
  ]) {
    const response = await send(body);
    assert.equal(response.status, status, await response.text());
  }
  console.log('PASS ten GridId Lists and five owner sections, export capabilities, legacy CSV parity, CSV/XLSX/PDF downloads, selected filters and invalid requests.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
