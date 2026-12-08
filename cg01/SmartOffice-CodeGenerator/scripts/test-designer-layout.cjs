const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-layout-'));

try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [
    compiler, '--strict', '--skipLibCheck', '--target', 'ES2020',
    '--module', 'commonjs', '--outDir', out,
    'src/model/designerLayoutSerializer.ts', 'src/model/factory.ts',
  ], { stdio: 'inherit' });

  const { serializeDesignerLayouts } = require(path.join(out, 'model/designerLayoutSerializer.js'));
  const {
    createDoc, makePage, initializeTabControl, makeTabFromSchema, makeChild, makeControl,
  } = require(path.join(out, 'model/factory.js'));

  const tables = {
    tables: [{
      id: 8400,
      key: '8400',
      name: 'Country',
      columns: [
        { id: 84002, key: '84002', name: 'Name', label: 'Name', type: 'text' },
      ],
    }],
  };
  const doc = createDoc(tables);
  const page = initializeTabControl(makePage('Country'), tables, 8400);
  doc.pages.push(page);
  const parent = page.tabs[0];
  const [list, detail] = parent.children;
  const section = detail.sections[0];
  const bound = section.controls[0];
  bound.tableId = 8400;
  bound.label = 'Country Name';
  const custom = makeControl({ name: 'Comment' }, '', 1);
  section.controls.push(custom);
  const additional = makeTabFromSchema({ name: 'Additional' }, 1);
  additional.children.push(makeChild(additional.id, { name: 'Summary' }, 0, 'Detail'));
  page.tabs.push(additional);

  const snapshot = JSON.stringify(doc);
  const result = serializeDesignerLayouts(doc, {
    [page.id]: { layoutId: 900006, entityId: 1700 },
    [detail.id]: { layoutId: 910016, entityId: 1702 },
  });
  const rows = new Map(result.AppLayoutMappings.map((row) => [row.ClientKey, row]));
  const options = new Map(result.AppLayoutProperties.map((item) => [item.LayoutID, item.Settings]));

  assert.equal(rows.get(page.id).PageID, 1700);
  assert.equal(rows.get(page.id).ParentLayoutID, null);
  assert.equal(rows.get(parent.id).ParentLayoutID, 900006);
  assert.equal(rows.get(list.id).ParentLayoutID, rows.get(parent.id).LayoutID);
  assert.equal(rows.get(detail.id).ParentLayoutID, rows.get(parent.id).LayoutID);
  assert.equal(rows.get(detail.id).LayoutID, 910016);
  assert.equal(rows.get(detail.id).TabID, 1702);
  assert.equal(rows.get(section.id).ParentLayoutID, 910016);
  assert.equal(rows.get(additional.id).ParentLayoutID, 900006);
  assert.equal(rows.get(additional.children[0].id).ParentLayoutID, rows.get(additional.id).LayoutID);
  assert.equal(rows.get(bound.id).ColumnID, 84002);
  assert.equal(rows.get(bound.id).ParentLayoutID, rows.get(section.id).LayoutID);
  assert.equal(rows.get(bound.id).ColumnNo, bound.col + 1);
  assert.equal(options.get(rows.get(bound.id).LayoutID).Label, 'Country Name');
  assert.equal(options.get(rows.get(section.id).LayoutID).SectionColumns, 4);
  assert.equal(rows.get(custom.id).LayoutType, 'CustomControl');
  assert.equal(rows.get(custom.id).ColumnID, null);
  assert.equal(options.get(rows.get(custom.id).LayoutID).CustomControl.name, 'Comment');
  assert.equal(JSON.stringify(doc), snapshot);
  assert.deepEqual(result, serializeDesignerLayouts(doc, {
    [page.id]: { layoutId: 900006, entityId: 1700 },
    [detail.id]: { layoutId: 910016, entityId: 1702 },
  }));
  assert.throws(() => serializeDesignerLayouts(doc, {
    [page.id]: { layoutId: 1, entityId: 1 },
    [detail.id]: { layoutId: 1, entityId: 2 },
  }), /Duplicate LayoutID/);
  console.log('PASS: explicit parent/child layouts, existing and temporary IDs, geometry, custom controls, and immutable deterministic projection.');
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
