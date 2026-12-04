// Fresh fixture: build a design, move a control, simulate committed SQL identities,
// then reconstruct from a GET response whose client keys differ from Final Save.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-saved-pages-'));
const root = path.resolve(__dirname, '..');
let checks = 0;
function check(name, run) { run(); checks++; console.log(`PASS ${name}`); }
try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', '--outDir', out, 'src/model/designerPageNavigation.ts'], { cwd: root, stdio: 'inherit' });
  const { createDoc, makePage, initializeTabControl, makeSection } = require(path.join(out, 'model/factory.js'));
  const { serializeDesignerDocument } = require(path.join(out, 'model/designerDocumentSerializer.js'));
  const { deserializeDesignerDocument } = require(path.join(out, 'model/designerDocumentDeserializer.js'));
  const { describeLocation, resolvePageLocation, canReloadSavedPage, readPageLocation, rememberPageLocation } = require(path.join(out, 'model/designerPageNavigation.js'));
  const tableId = 7771;
  const tables = { tables: [{ id: tableId, name: 'FreshDepartment', key: String(tableId),
    metadata: { tableId, primaryKeyColumnId: 77711 },
    columns: ['Id', 'Title', 'Code'].map((name, i) => ({ id: 77711 + i, key: String(77711 + i), name,
      label: name, type: 'text', metadata: { tableId, columnId: 77711 + i, fieldName: name, controlType: 'TXT', includedInForm: i !== 0 } })) }] };
  const draft = createDoc(tables);
  const page = initializeTabControl(makePage('FreshDepartmentDesign'), tables, tableId);
  draft.pages.push(page);
  const tab = page.tabs[0];
  const detail = tab.children[1];
  const moved = detail.sections[0].controls.pop();
  assert(moved);
  const newSection = makeSection({ name: 'Moved Fields' }, 1, 'Detail');
  newSection.row = 2;
  moved.row = 0; moved.col = 0;
  newSection.controls.push(moved);
  detail.sections.push(newSection);
  const active = { pageId: page.id, tabId: tab.id, childId: detail.id };
  const request = serializeDesignerDocument(draft);
  const numericKeys = /^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId)$/;
  function allocate(value, key = '') {
    if (Array.isArray(value)) return value.map((item) => allocate(item));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, allocate(v, k)]));
    return numericKeys.test(key) && typeof value === 'number' && value < 0 ? 900000 - value : value;
  }
  const committed = allocate(JSON.parse(JSON.stringify(request)));
  committed.Revisions = Object.fromEntries(committed.AppPages.map((item) => [item.PageID, 'fresh-revision']));
  const saved = deserializeDesignerDocument(committed, tables);
  check('new draft is not automatically replaced', () => assert.equal(canReloadSavedPage(draft, false, false), false));
  check('Final Save response preserves selected Details tab', () => assert.deepEqual(resolvePageLocation(saved, describeLocation(draft, active)), active));
  check('committed design permits SQL reload', () => assert.equal(canReloadSavedPage(saved, false, false), true));
  const location = describeLocation(saved, active);
  check('persistent page and child IDs recorded', () => { assert(location.pageId > 0); assert(location.tabLayoutId > 0); assert(location.childLayoutId > 0); });
  const response = structuredClone(committed);
  response.AppLayoutMappings.forEach((item) => { item.ClientKey = `layout-${item.LayoutID}`; });
  const reloaded = deserializeDesignerDocument(response, tables);
  const restored = resolvePageLocation(reloaded, location);
  check('SQL GET restores Details by stable layout ID after client keys change', () => {
    assert.equal(restored.childId, `layout-${location.childLayoutId}`);
    assert.equal(restored.tabId, `layout-${location.tabLayoutId}`);
    assert.equal(reloaded.pages[0].tabs[0].children[1].id, restored.childId);
  });
  check('new section and moved control are reconstructed from SQL layout', () => {
    const sections = reloaded.pages[0].tabs[0].children[1].sections;
    const target = sections.find((item) => item.name === 'Moved Fields');
    assert(target); assert.equal(target.controls[0].columnId, moved.columnId);
    assert(!sections[0].controls.some((item) => item.columnId === moved.columnId));
  });
  const modified = structuredClone(reloaded);
  modified.pages[0].name = 'Local edited draft';
  check('saved local draft remains protected even when locally clean', () => assert.equal(canReloadSavedPage(modified, false, false), false));
  check('dirty and uncertain saves block automatic reload', () => {
    assert.equal(canReloadSavedPage(reloaded, true, false), false);
    assert.equal(canReloadSavedPage(reloaded, false, true), false);
  });
  check('removed or hidden child falls back to visible child', () => {
    const hidden = structuredClone(reloaded);
    hidden.pages[0].tabs[0].children[1].visible = false;
    assert.equal(resolvePageLocation(hidden, location).childId, hidden.pages[0].tabs[0].children[0].id);
  });
  const data = new Map();
  global.localStorage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  check('location preference persists and is workspace-specific', () => {
    rememberPageLocation('fresh-a', location);
    assert.deepEqual(readPageLocation('fresh-a'), location);
    assert.equal(readPageLocation('fresh-b'), null);
  });
  check('corrupt storage is ignored', () => {
    data.set('smartoffice-designer-location-v1:fresh-b', '{bad');
    assert.equal(readPageLocation('fresh-b'), null);
  });
  check('empty design does not invent selection', () => assert.deepEqual(resolvePageLocation(createDoc(tables), location), {pageId: null, tabId: null, childId: null}));
  console.log(`${checks} fresh navigation and layout checks passed (simulated SQL response; no live database).`);
} finally { fs.rmSync(out, { recursive: true, force: true }); }
