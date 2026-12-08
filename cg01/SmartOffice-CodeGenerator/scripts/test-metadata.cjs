// Compile the dependency-free model and exercise the Country and Department contracts from the supplied SQL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-metadata-'));
try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [
    compiler, '--strict', '--skipLibCheck', '--target', 'ES2020',
    '--module', 'commonjs', '--outDir', out, 'src/model/index.ts',
  ], { stdio: 'inherit' });

  const model = require(path.join(out, 'model/index.js'));
  const table = {
    tableId: 8400, tableName: 'Country', primaryKeyColumnId: 84001,
    tableLabel: 'Countries', softDeleteColumnName: null,
  };
  // Test-only fixture. Production loads all values through HTTP.
  const columns = [
    [84001, 'Id', 'integer', null, null, null, false, null, null],
    [84002, 'Name', 'text', 'name', 'Name', 'TXT', null, true, 150],
    [84003, 'IsoCode', 'text', 'isoCode', 'ISO Code', 'TXT', null, true, 2],
    [84004, 'IsActive', 'boolean', 'isActive', 'Active', 'CHK', null, null, null],
  ].map(([columnId, columnName, dataType, fieldName, columnHeader, controlType, includedInForm, isRequired, length]) => ({
    columnId, tableId: 8400, columnName, dataType, fieldName, columnHeader,
    labelKey: fieldName, controlType, valueKind: null, isRequired, length,
    precision: null, isReadOnly: null, isHidden: null, includedInForm,
    sourceKey: null, choiceGroupId: null, choiceValueMode: null, actionKey: null,
  }));

  assert.deepEqual(model.createDoc().schemas.tables.tables, []);
  const department = {
    tableId: 8380, tableName: 'Department', primaryKeyColumnId: 83801,
    tableLabel: 'Departments', softDeleteColumnName: null,
  };
  const departmentColumns = [
    [83801, 'Id', 'integer', null, null, null, false, null, null],
    [83802, 'Name', 'text', 'name', 'Name', 'TXT', null, true, 150],
    [83803, 'Code', 'text', 'code', 'Code', 'TXT', null, true, 30],
    [83804, 'CityName', 'text', 'cityName', 'City Name', 'TXT', null, null, 150],
    [83805, 'IsActive', 'boolean', 'isActive', 'Active', 'CHK', null, null, null],
    [83806, 'CreatedUtc', 'datetime', null, null, null, false, null, null],
    [83807, 'Category', 'text', 'category', 'Department Category', 'DRP', null, null, null],
  ].map(([columnId, columnName, dataType, fieldName, columnHeader, controlType, includedInForm, isRequired, length]) => ({
    columnId, tableId: 8380, columnName, dataType, fieldName, columnHeader,
    labelKey: fieldName, controlType, valueKind: null, isRequired, length,
    precision: null, isReadOnly: null, isHidden: null, includedInForm,
    sourceKey: null, choiceGroupId: null, choiceValueMode: null, actionKey: null,
  }));
  assert.deepEqual(model.parseDesignerTableIds(), [8400, 8380]);
  assert.deepEqual(model.parseDesignerTableIds('8380, 8400,8380'), [8380, 8400]);
  for (const invalid of ['', '8400,', '0', '-1', 'abc', '1.5', '2147483648']) {
    assert.throws(() => model.parseDesignerTableIds(invalid));
  }
  const tables = {
    tables: [
      ...model.toDesignerSchema(table, columns).tables,
      ...model.toDesignerSchema(department, departmentColumns).tables,
    ],
  };
  assert.deepEqual(tables.tables.map((item) => item.id), [8400, 8380]);
  assert.equal(tables.tables[0].id, 8400);
  assert.deepEqual(tables.tables[0].columns.map((column) => column.id), [84001, 84002, 84003, 84004]);
  assert.deepEqual(tables.tables[0].columns[2].metadata, columns[2]);
  assert.throws(() => model.toDesignerSchema(table, [...columns, columns[0]]));
  assert.throws(() => model.toDesignerSchema(table, columns.slice(1)));
  assert.throws(() => model.toDesignerSchema(table, [{ ...columns[0], tableId: 999 }, ...columns.slice(1)]));

  // CGI-006: independent fixture; physical names and field names are distinct,
  // and neither the table ID nor primary key follows the reference numbering.
  const independent = { tableId: 193, tableName: 'FixtureAsset', primaryKeyColumnId: 917,
    tableLabel: 'Fixture assets', softDeleteColumnName: null };
  const physical = [
    { ...columns[0], tableId: 193, columnId: 917, columnName: 'AssetKey' },
    { ...columns[1], tableId: 193, columnId: 412, columnName: 'AssetDisplayName', fieldName: 'displayName' },
  ];
  const independentSchema = model.toDesignerSchema(independent, physical);
  assert.equal(independentSchema.tables[0].metadata.primaryKeyColumnId, 917);
  const display = independentSchema.tables[0].columns.find(item => item.id === 412);
  assert.equal(display.name, 'AssetDisplayName');
  assert.equal(display.metadata.fieldName, 'displayName');
  assert.equal(display.metadata.dataType, 'text');
  for (const invalid of [0, -1, 2147483648, 2.5]) {
    assert.throws(() => model.toDesignerSchema({ ...independent, tableId: invalid },
      physical.map(item => ({ ...item, tableId: invalid }))));
    assert.throws(() => model.toDesignerSchema(independent,
      [physical[0], { ...physical[1], columnId: invalid }]));
  }
  assert.throws(() => model.toDesignerSchema({ ...independent, primaryKeyColumnId: 999 }, physical));
  assert.throws(() => model.toDesignerSchema(independent,
    [physical[0], { ...physical[1], columnName: physical[0].columnName }]));
  assert.throws(() => model.toDesignerSchema(independent,
    [physical[0], { ...physical[1], columnName: '  ' }]));
  console.log('PASS CGI-006: independent non-default key, physical/field identity and SQL INT bounds.');

  const doc = model.createDoc(tables);
  assert.equal(doc.pages.length, 0);
  assert.equal(doc.schemas.tabs.tabs.length, 0);
  assert.equal(doc.schemas.sections.sections.length, 0);
  const page = model.initializeTabControl(model.makePage('Country'), tables);
  doc.pages.push(page);
  const tab = page.tabs[0];
  assert.equal(tab.tableId, 8400);
  assert.deepEqual(tab.children.map((child) => child.name), ['List', 'Detail']);
  assert.equal(model.getPageList(tab.children[0], { ...tab, name: 'Renamed' }, tables).columns.length, 4);
  const section = tab.children[1].sections[0];
  assert.deepEqual(section.controls.map((control) => control.columnId), [84002, 84003, 84004]);
  const payload = model.buildFinalUISchema(doc);
  assert.equal(payload.FinalUISchema.length, 8);
  assert.deepEqual(payload.AppColumns.DbColumns.map((column) => column.ColumnID), [84002, 84003, 84004]);
  const copied = model.cloneNodeDeep(section);
  tab.children[1].sections.push(copied);
  const duplicatePayload = model.buildFinalUISchema(doc);
  const refs = duplicatePayload.FinalUISchema.filter((row) => row.ColumnID === 84002);
  assert.equal(refs.length, 2);
  assert.notEqual(refs[0].ControlID, refs[1].ControlID);
  assert.equal(duplicatePayload.AppColumns.DbColumns.length, 3);
  assert.throws(() => model.restoreDoc({ ...doc, version: 4 }, tables));
  const restored = model.restoreDoc({ ...doc, schemas: { ...doc.schemas, tables: { tables: [] } } }, tables);
  assert.equal(restored.schemas.tables.tables[0].id, 8400);
  assert.equal(model.createDoc(tables).schemas.tables.tables[0].id, 8400);
  const departmentPage = model.initializeTabControl(model.makePage('Department'), tables, 8380);
  const departmentTab = departmentPage.tabs[0];
  assert.equal(departmentTab.tableId, 8380);
  assert.deepEqual(departmentTab.children.map((child) => child.name), ['List', 'Detail']);
  assert.deepEqual(model.getPageList(departmentTab.children[0], departmentTab, tables).columns.map((column) => column.id),
    [83801, 83802, 83803, 83804, 83805, 83806, 83807]);
  assert.deepEqual(departmentTab.children[1].sections[0].controls.map((control) => control.columnId),
    [83802, 83803, 83804, 83805, 83807]);
  const custom = model.initializeTabControl(model.makePage('CustomDepartment'), tables, 8380);
  assert.equal(custom.tabs[0].tableId, 8380);
  assert.equal(model.getPageList(custom.tabs[0].children[0], custom.tabs[0], tables).columns.length, 7);
  assert.throws(() => model.initializeTabControl(model.makePage('Missing'), tables, 999));
  doc.pages.push(departmentPage);
  const both = model.buildFinalUISchema(doc);
  assert.deepEqual(both.AppColumns.DbColumns.map((column) => column.ColumnID).sort((a, b) => a - b),
    [83802, 83803, 83804, 83805, 83807, 84002, 84003, 84004]);
  assert.equal(model.restoreDoc(doc, tables).pages.length, 2);
  assert.throws(() => model.restoreDoc(doc, model.toDesignerSchema(table, columns)));
  assert.equal(model.createDoc(tables).schemas.tables.tables.length, 2);
  // Metadata changes refresh bound controls without moving them or resetting manual labels.
  const position = { ...section.controls[0] };
  section.controls[1].label = 'My custom ISO label';
  const updatedColumns = columns.map((column) => column.columnId === 84002
    ? { ...column, columnHeader: 'Country Name', isRequired: false, length: 120 }
    : column.columnId === 84003 ? { ...column, columnHeader: 'Country ISO Code' } : column);
  const updatedTables = { tables: [...model.toDesignerSchema(table, updatedColumns).tables, tables.tables[1]] };
  const refreshed = model.restoreDoc(doc, updatedTables);
  const refreshedControls = refreshed.pages[0].tabs[0].children[1].sections[0].controls;
  assert.equal(refreshedControls[0].label, 'Country Name');
  assert.equal(refreshedControls[0].id, position.id);
  for (const key of ['row', 'col', 'rowSpan', 'colSpan', 'columnId']) assert.equal(refreshedControls[0][key], position[key]);
  assert.equal(refreshedControls[1].label, 'My custom ISO label');
  assert.equal(refreshed.schemas.tables.tables[0].columns[1].metadata.length, 120);
  assert.equal(model.isIncludedInForm(columns[0]), false);
  assert.equal(model.isIncludedInForm(columns[1]), true);
  assert.equal(model.isIncludedInForm({ ...columns[1], includedInForm: false }), false);
  assert.deepEqual(model.getColumnChanges(columns, columns), []);
  const changes = model.getColumnChanges(columns, updatedColumns);
  assert.equal(changes.length, 2);
  assert.deepEqual(changes[0].original, columns[1]);
  assert.equal(changes[0].value.columnHeader, 'Country Name');
  const additional = { ...columns[1], columnId: 84099, columnName: 'NewColumn' };
  assert.equal(model.getColumnChanges(columns, [...columns, additional])[0].original, null);
  assert.equal(model.sameDocument(columns, JSON.parse(JSON.stringify(columns))), true);
  console.log('PASS: metadata reconciliation, position and custom label preservation, form defaults, original snapshots and change sets.');
  console.log('PASS: two-table allowlist, Country and Department hierarchy, custom page binding, combined export, stable IDs, restore and reset.');
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
