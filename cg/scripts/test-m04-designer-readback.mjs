import assert from 'node:assert/strict';

// Read committed source and freshly deployed destination metadata. This script is read-only.
const source = process.env.M04_SOURCE_CG_API;
const destination = process.env.M04_DESTINATION_CG_API;
assert(source && destination, 'Set M04_SOURCE_CG_API and M04_DESTINATION_CG_API to two local Code Generator API origins.');
function origin(value) {
  const url = new URL(value);
  assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && ['http:', 'https:'].includes(url.protocol));
  assert(!url.username && !url.password && !url.search && !url.hash && url.pathname === '/');
  return url;
}
const from = origin(source), to = origin(destination);
assert.notEqual(from.origin, to.origin, 'Configure independent source and destination API instances.');
async function read(base, path) {
  const response = await fetch(new URL(path, base), { redirect: 'error', signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, `${path}: ${response.status}`);
  return response.json();
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical); // preserve meaningful nested JSON array order
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
function rows(value, omit = []) {
  assert(Array.isArray(value));
  return value.map(row => canonical(Object.fromEntries(Object.entries(row).filter(([key]) => !omit.includes(key)))))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
for (const pageId of [1700, 1100]) {
  const expected = await read(from, `/api/designer/pages/${pageId}`), actual = await read(to, `/api/designer/pages/${pageId}`);
  assert.equal(expected.SchemaVersion, 3);
  assert.equal(actual.SchemaVersion, 3);
  for (const key of ['AppPages', 'AppSections', 'AppLayoutMappings', 'AppLayoutProperties', 'AppGridColumns', 'AppGridSources']) {
    assert.deepEqual(rows(actual[key], key === 'AppLayoutMappings' ? ['ClientKey'] : []), rows(expected[key], key === 'AppLayoutMappings' ? ['ClientKey'] : []), `Page ${pageId}: ${key} readback differs.`);
  }
  for (const key of ['Tabs', 'ChildTabs']) assert.deepEqual(rows(actual.AppTabs[key]), rows(expected.AppTabs[key]), `Page ${pageId}: ${key} differs.`);
  assert.deepEqual(rows(actual.AppColumns.DbColumns), rows(expected.AppColumns.DbColumns), `Page ${pageId}: column identities differ.`);
  assert.deepEqual(rows(actual.AppGrids, ['SchemaVersion']), rows(expected.AppGrids, ['SchemaVersion']), `Page ${pageId}: grid identities differ.`);
  assert.deepEqual(rows(actual.ToolbarActions), rows(expected.ToolbarActions), `Page ${pageId}: preserved toolbar actions differ; review separately (toolbar generation is on hold).`);
  assert(expected.Revisions[String(pageId)] && actual.Revisions[String(pageId)], `Page ${pageId}: committed revisions missing.`);
  console.log(`PASS: page ${pageId} committed layout, field identities, properties, grid and preserved toolbar readback.`);
}

function normalizeColumn(column) {
  return Object.fromEntries(Object.entries(column).map(([key, value]) => [key,
    /Json$/i.test(key) && typeof value === 'string' ? canonical(JSON.parse(value)) : value]));
}
const columnSet = (data, tableId) => rows(data.filter(column => (column.tableId ?? column.TableId) === tableId).map(normalizeColumn));
const sourceColumns = await read(from, '/api/appColumns');
const destinationColumns = await read(to, '/api/appColumns');
for (const tableId of [8400, 8380]) {
  const expected = columnSet(sourceColumns, tableId);
  assert(expected.length > 0, `Missing source columns for ${tableId}`);
  assert.deepEqual(columnSet(destinationColumns, tableId), expected, `AppColumns/AppColumnProperties readback differs for ${tableId}`);
  console.log(`PASS: table ${tableId} committed column properties readback.`);
}
