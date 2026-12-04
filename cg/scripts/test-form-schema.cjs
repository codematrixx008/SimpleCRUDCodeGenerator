const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const output = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-form-schema-'));
const fixtures = 'tests/fixtures/form-schema';
try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  const ts = require(path.join(path.dirname(compiler), '../lib/typescript.js'));
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020',
    '--module', 'commonjs', '--outDir', output, 'tests/legacy-phase08/model/generation/formSchemaGenerator.ts',
    'src/model/designerDocumentSerializer.ts', 'src/model/designerDocumentDeserializer.ts'], { stdio: 'inherit' });
  const { generateFormSchema } = require(path.join(output, 'tests/legacy-phase08/model/generation/formSchemaGenerator.js'));
  const { serializeDesignerDocument } = require(path.join(output, 'src/model/designerDocumentSerializer.js'));
  const { deserializeDesignerDocument } = require(path.join(output, 'src/model/designerDocumentDeserializer.js'));
  const { createDoc, initializeTabControl, makePage } = require(path.join(output, 'src/model/factory.js'));
  const columns = JSON.parse(fs.readFileSync(`${fixtures}/department.columns.json`, 'utf8'));
  const tables = { tables: [{ id: 8380, name: 'Department', key: 'department',
    metadata: { tableId: 8380, primaryKeyColumnId: 83801 },
    columns: columns.map(row => ({ id: row.ColumnId, key: String(row.ColumnId), name: row.ColumnName,
      label: row.ColumnHeader ?? row.ColumnName, type: row.DataType,
      metadata: Object.fromEntries(Object.entries(row).map(([key, value]) =>
        [key[0].toLowerCase() + key.slice(1), value])) })) }] };
  const doc = createDoc(tables);
  const page = initializeTabControl(makePage('Department'), tables, 8380);
  const form = page.tabs[0].children[1].sections[0];
  // Read the actual reference JSX sequence, not the reference schema array order.
  const jsx = fs.readFileSync(`${fixtures}/DepartmentDetailForm.reference.tsx`, 'utf8');
  const order = Array.from(jsx.matchAll(/fieldName="([^"]+)"/g), match => match[1]);
  assert.deepEqual(order, ['code', 'name', 'cityName', 'category', 'isActive']);
  const byId = new Map(columns.map(row => [row.ColumnId, row]));
  form.controls.sort((a, b) => order.indexOf(byId.get(a.columnId).FieldName) -
    order.indexOf(byId.get(b.columnId).FieldName));
  form.controls.forEach((control, index) => {
    control.index = index;
    control.row = index;
    control.col = 0;
    control.colSpan = 4;
  });
  form.rowSpan = form.controls.length;
  doc.pages.push(page);
  const payload = serializeDesignerDocument(doc);
  // Simulated identity allocation only; no SQL connection is used by this test.
  const idKey = /^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId)$/;
  function remap(value, key = '') {
    if (Array.isArray(value)) return value.map(item => remap(item));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v, k)]));
    return idKey.test(key) && typeof value === 'number' && value < 0 ? 200000 - value : value;
  }
  const saved = remap(JSON.parse(JSON.stringify(payload)));
  const pageId = saved.AppPages[0].PageID;
  const tabId = saved.AppTabs.ChildTabs.find(tab => tab.TabType === 'Detail').TabID;
  saved.Revisions = { [pageId]: 'fixture-revision' };
  const reloaded = deserializeDesignerDocument(saved, tables);
  assert.deepEqual(reloaded.pages[0].tabs[0].children[1].sections[0].controls.map(control => byId.get(control.columnId).FieldName), order);
  const committed = serializeDesignerDocument(reloaded);
  const snapshot = { Document: committed, Columns: columns };
  const generated = generateFormSchema(snapshot, pageId, tabId);
  assert.deepEqual(generated.fields.map(field => field.ColumnName), order);
  assert.equal(generated.relativePath, 'client/src/modules/departments/config/department.schema.ts');
  function loadSchema(source) {
    const result = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, reportDiagnostics: true });
    assert.equal(result.diagnostics.filter(item => item.category === ts.DiagnosticCategory.Error).length, 0);
    const exports = {};
    // The stub only exposes the array and verifies the companion export calls the expected helper.
    vm.runInNewContext(result.outputText, { exports, require: name => {
      assert.equal(name, 'my-bs-controls/forms');
      return { schemaToFieldDefinitions: schema => schema };
    } });
    assert.equal(exports.DEPARTMENT_FORM_FIELDS, exports.DEPARTMENT_FORM_SCHEMA);
    return JSON.parse(JSON.stringify(exports.DEPARTMENT_FORM_SCHEMA));
  }
  const reference = loadSchema(fs.readFileSync(`${fixtures}/department.reference.schema.ts`, 'utf8'));
  const actual = loadSchema(generated.content);
  const sort = rows => rows.slice().sort((a, b) => a.ColumnId - b.ColumnId);
  assert.deepEqual(sort(actual), sort(reference));
  assert.equal(actual.length, 5);
  assert.equal(actual.find(field => field.ColumnName === 'category').Options.length, 3);
  assert.equal(actual.find(field => field.ColumnName === 'cityName').EmptyValue, null);
  assert.equal(actual.find(field => field.ColumnName === 'name').Length, 150);
  assert.equal(actual.find(field => field.ColumnName === 'code').Length, 30);
  console.log('PASS: actual Department metadata + current Designer serialization/reload -> generated five fields; exact field/property parity with the baseline schema (order intentionally follows Designer).');
  const moved = structuredClone(snapshot);
  const controls = moved.Document.AppLayoutMappings.filter(row => row.LayoutType === 'Control');
  controls.forEach(row => { row.PositionIndex = 10 - row.PositionIndex; });
  assert.deepEqual(generateFormSchema(moved, pageId, tabId).fields.map(field => field.ColumnName), order.slice().reverse());
  const subset = structuredClone(snapshot);
  subset.Document.AppLayoutMappings = subset.Document.AppLayoutMappings.filter(row => row.ColumnID !== 83807);
  assert.equal(generateFormSchema(subset, pageId, tabId).fields.length, 4);
  assert.throws(() => generateFormSchema(snapshot, pageId, saved.AppTabs.ChildTabs.find(tab => tab.TabType === 'List').TabID), /Detail tab/);
  const stale = structuredClone(snapshot);
  stale.Document.Revisions = {};
  assert.throws(() => generateFormSchema(stale, pageId, tabId), /committed/);
  const wrongColumn = structuredClone(snapshot);
  wrongColumn.Columns.find(column => column.ColumnId === 83803).TableId = 8400;
  assert.throws(() => generateFormSchema(wrongColumn, pageId, tabId), /Invalid source column/);
  const advanced = structuredClone(snapshot);
  advanced.Columns.find(column => column.ColumnId === 83803).ValidationSettingsJson = '{"Rules":[{"Enabled":true}]}';
  assert.throws(() => generateFormSchema(advanced, pageId, tabId), /reviewed projection/);
  console.log('PASS: order changes, selected fields, List rejection, uncommitted layout rejection, cross-table rejection, unsupported validation rejection.');
  if (process.argv.includes('--write-sample')) {
    fs.mkdirSync('generated/department', { recursive: true });
    fs.writeFileSync('generated/department/department.schema.ts', generated.content);
    fs.writeFileSync('generated/department/department.fixture.json', JSON.stringify(snapshot, null, 2) + '\n');
    console.log('Wrote sample schema and committed-document fixture.');
  }
} finally {
  fs.rmSync(output, { recursive: true, force: true });
}
