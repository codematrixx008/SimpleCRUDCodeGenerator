const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => readFileSync(path.join(root, p), 'utf8');
const mod = 'client/src/modules/applicationLogs/';
const lib = 'client/packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/';
const seed = 'database/SeedData/016_ApplicationLogMetadata.sql';

test('GT-16 both diagnostic Message columns use schema link, no custom renderer, correct row identity and tab', () => {
  for (const gridId of [1021, 1022]) {
    const row = `(${gridId},84506,N'Message',5,0,1,N'text',1,NULL,NULL,300)`;
    assert.ok(read(seed).includes(row));
    assert.ok(read('database/Utilities/Combined_Setup.sql').includes(row));
    assert.ok(read(seed).includes(`(${gridId},8450,84501,2002,2)`));
  }
  assert.ok(read('database/Utilities/DatabaseManifest.json').includes(createHash('sha256').update(readFileSync(path.join(root,seed))).digest('hex')));
  const sql = read('database/StoredProcedures/001_USP_Grid_ExecuteCore.sql');
  assert.match(sql, /a\.IsLink AS isLink/);
  assert.match(sql, /IIF\(a\.ColumnId=@RowId OR a\.IsLink=0,NULL,@OpenTabId\) AS openTab/);
});

test('GT-16 both grid consumers retain navigation and badges, remove custom Message override', () => {
  for (const [file, callback] of [['pages/ApplicationLogsList.tsx','page.open'],['sections/LogRequestTimelineSection.tsx','onOpen']]) {
    const code = read(mod+file);
    assert.ok(code.includes(`onOpenRecord={${callback}}`));
    assert.match(code,/renderers=\{renderers\}/);
    assert.match(code,/useApplicationLogGridRenderers\(\)/);
    assert.doesNotMatch(code,/rendererByColumnId|logMessage/);
    assert.match(code,/readOnly: true/);
  }
  const hook = read(mod+'hooks/useApplicationLogGridRenderers.tsx');
  for (const key of ['logLevel','logEvent','logHttp','logOutcome']) assert.match(hook,new RegExp(`\\b${key}:`));
  assert.doesNotMatch(hook,/BsButtonControl|logMessage|onOpen/);
  assert.doesNotMatch(read(mod+'config/ApplicationLogs.css'),/log-message-link/);
});

test('GT-16 shared GridId link maps stable string row ID and retains standard style and double-click', () => {
  const adapter = read(lib+'byId/BsGridIdAdapter.tsx');
  assert.match(adapter,/rendererByColumnId\?\.\[column\.id\] \?\? column\.rendererKey/);
  assert.match(adapter,/row\[currentSchema\.rowIdField\]/);
  assert.match(adapter,/return String\(id\)/);
  assert.match(adapter,/onOpenRecord\?\.\(getRowKey\(row\), openTab\)/);
  assert.match(adapter,/onRowDoubleClick=\{onRowDoubleClick \?\?/);
  assert.match(adapter,/onHyperlinkClick=\{onHyperlinkClick \?\?/);
  assert.match(read(lib+'core/types.ts'),/link: c\.isLink \|\| component === 'hyperlink'/);
  assert.match(read(lib+'core/BsBaseDataGrid.tsx'),/c\.link && props\.onHyperlinkClick\s*\? <button type="button" className=\{`edg-schema-link/);
  assert.match(read(lib+'core/BsBaseDataGrid.css'),/\.edg-schema-link \{ background:none; border:0; padding:0;[^}]*text-decoration:underline/);
  assert.match(read(lib+'core/BsBaseDataGrid.css'),/\.edg-schema-link:focus-visible/);
});

test('GT-16 reference Country/State and current two-section log detail remain unchanged in contract', () => {
  const seed = read('database/SeedData/005_GridMetadata.sql');
  assert.match(seed,/\(1013,84002,N'Name',1,0,1,/);
  assert.match(seed,/\(1014,84102,N'Name',1,0,1,/);
  const form = read(mod+'form/ApplicationLogDetailForm.tsx');
  assert.deepEqual([...form.matchAll(/<(\w+Section)\b/g)].map(x=>x[1]),['LogInformationSection','RelatedApiRequestSection']);
  const host = read('client/tests/application-logs.host.smoke.cjs');
  assert.match(host,/\.edg-schema-link/);
  assert.doesNotMatch(host,/\.log-message-link/);
});
