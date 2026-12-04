import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

// Explicit opt-in: this creates and removes temporary application metadata.
// Run only with the API connected to a disposable copy of the target database.
if (!process.argv.includes('--disposable-test-db')) {
  throw new Error('Use --disposable-test-db only after checking the API connection string.');
}
const base = new URL(process.env.DESIGNER_API_URL ?? 'http://127.0.0.1:5000/api/');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) {
  throw new Error('The acceptance test only permits a local development API.');
}
if (!base.pathname.endsWith('/')) base.pathname += '/';
const prefix = `CG07Test_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
let temporaryId = 0;
const nextId = () => --temporaryId;

async function call(path, payload, allowedStatuses = [200]) {
  const response = await fetch(new URL(`designer/${path}`, base), {
    method: payload === undefined ? 'GET' : 'POST',
    headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal: AbortSignal.timeout(120_000),
  });
  const text = await response.text();
  assert(allowedStatuses.includes(response.status), `${path}: ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

function emptyDocument() {
  return {
    SchemaVersion: 3, SaveRequestId: randomUUID(), DeletedPageIDs: [], Revisions: {},
    AppPages: [], AppTabs: { Tabs: [], ChildTabs: [] }, AppSections: [],
    AppColumns: { DbColumns: [] }, AppLayoutMappings: [], AppLayoutProperties: [],
    AppGrids: [], AppGridColumns: [], AppGridSources: [], ToolbarActions: [],
  };
}

function placement(doc, type, key, parent, reference, order, settings, geometry = {}) {
  const LayoutID = nextId();
  doc.AppLayoutMappings.push({
    ClientKey: key, LayoutID, LayoutType: type, ParentLayoutID: parent,
    PageID: null, TabID: null, SectionID: null, ColumnID: null,
    PositionIndex: order, RowNo: null, ColumnNo: null, RowSpan: null, ColSpan: null,
    ...reference, ...geometry,
  });
  doc.AppLayoutProperties.push({ LayoutID, Settings: settings });
  return LayoutID;
}

function addTab(doc, name, type, parent, order, gridId = null, tableId = 8400) {
  const TabID = nextId();
  const row = { TabID, TabName: name, TabTitle: name, TabType: type, SortOrder: order,
    FormID: null, GridID: gridId, IsVisible: true, IsActive: true };
  (type === 'Tab' ? doc.AppTabs.Tabs : doc.AppTabs.ChildTabs).push(row);
  const layoutId = placement(doc, 'Tab', `tab-${TabID}`, parent, { TabID }, order,
    type === 'Tab' ? { TableID: tableId, Locked: false } : { ChildTabType: type, GridReferenceOnly: gridId != null });
  return { TabID, layoutId };
}

function addPage(doc, suffix, gridId = null, primaryTableId = 8400) {
  const PageID = nextId();
  const name = `${prefix}_${suffix}`;
  doc.AppPages.push({ PageID, PageName: name, PageTitle: name, PageKey: name,
    PrimaryTableID: primaryTableId, ShowInMenu: false, SortOrder: 0, IsActive: true });
  const root = placement(doc, 'Page', `page-${PageID}`, null, { PageID }, doc.AppPages.length - 1,
    { LayoutUnits: 12, TabControl: true });
  const parent = addTab(doc, primaryTableId === 8380 ? 'Department' : 'Country', 'Tab', root, 0, null, primaryTableId);
  if (gridId !== null) addTab(doc, 'List', 'List', parent.layoutId, 0, gridId);
  const detail = addTab(doc, 'Detail', 'Detail', parent.layoutId, gridId == null ? 0 : 1);
  const additional = addTab(doc, 'Additional', 'Tab', root, 1, null, primaryTableId);
  addTab(doc, 'Summary', 'Detail', additional.layoutId, 0);
  const SectionID = nextId();
  const SectionName = `${name}_section`;
  doc.AppSections.push({ SectionID, SectionName, SectionTitle: 'Details', SectionType: 'Form',
    FormID: null, GridID: null, SortOrder: 0, IsCollapsible: true, DefaultExpanded: true, IsVisible: true });
  const section = placement(doc, 'Section', `section-${SectionID}`, detail.layoutId, { SectionID }, 0,
    { SectionColumns: 4, AutoHeight: true, MenuButtons: [{ id: 'custom-summary', label: 'Print summary', icon: 'plus', visible: true, custom: true }] },
    { RowNo: 1, ColumnNo: 1, RowSpan: 2, ColSpan: 6 });
  const columnId = primaryTableId === 8380 ? 83802 : 84002;
  if (!doc.AppColumns.DbColumns.some(row => row.ColumnID === columnId)) doc.AppColumns.DbColumns.push({ ColumnID: columnId, TableID: primaryTableId === 8380 ? 8380 : 8400 });
  placement(doc, 'Control', `field-${SectionID}`, section, { ColumnID: columnId }, 0, { Label: 'Name', Locked: true },
    { RowNo: 1, ColumnNo: 1, RowSpan: 1, ColSpan: 2 });
  placement(doc, 'CustomControl', `custom-${SectionID}`, section, {}, 1,
    { CustomControl: { name: 'Comment', table: '', field: '', dataType: 'text' }, Label: 'Comment' },
    { RowNo: 1, ColumnNo: 3, RowSpan: 1, ColSpan: 2 });
  doc.ToolbarActions.push({ ChildTabId: detail.TabID, SectionId: SectionName, ActionId: 9, ActionOrder: 0 });
}

const sortedLayouts = doc => [...doc.AppLayoutMappings]
  .sort((a, b) => a.LayoutID - b.LayoutID).map(({ ClientKey, ...row }) => row);

try {
  const baselineGrid = await call('grids/1013');
  assert.equal(baselineGrid.Grid.TableID, 8400, 'Expected baseline Country GridID 1013');
  const departmentGrid = await call('grids/1011');
  assert.equal(departmentGrid.Grid.TableID, 8380);
  const request = emptyDocument();
  for (const definition of [baselineGrid, departmentGrid]) {
    request.AppGrids.push(definition.Grid);
    request.AppGridColumns.push(...definition.Columns);
    request.AppGridSources.push(...definition.Sources);
  }
  addPage(request, 'A', 1013);
  addPage(request, 'B', 1011, 8380);
  await call('validate', request);
  const saved = await call('final-save', request);
  assert.equal(saved.AppPages.length, 2);
  assert(saved.AppLayoutMappings.every(row => row.LayoutID > 0));
  assert.equal(saved.AppTabs.Tabs.length, 4);
  assert.equal(saved.AppTabs.ChildTabs.length, 6);
  assert.equal(saved.AppLayoutMappings.filter(row => row.LayoutType === 'CustomControl').length, 2);
  for (const page of saved.AppPages) {
    const loaded = await call(`pages/${page.PageID}`);
    const root = loaded.AppLayoutMappings.find(row => row.ParentLayoutID === null);
    const parentLayouts = loaded.AppLayoutMappings.filter(row => row.ParentLayoutID === root.LayoutID);
    assert.equal(parentLayouts.length, 2);
    assert(parentLayouts.every(row => loaded.AppTabs.Tabs.some(tab => tab.TabID === row.TabID)));
    assert(loaded.AppLayoutMappings.some(row => row.LayoutType === 'CustomControl'));
    assert(loaded.AppLayoutProperties.some(row => row.Settings.MenuButtons?.some(button => button.custom)));
  }
  console.log('PASS: actual API / SQL multi-page save, hierarchy, custom settings and reload.');

  const replay = await call('final-save', request);
  assert.deepEqual(sortedLayouts(replay), sortedLayouts(saved));
  assert.deepEqual(replay.AppPages.map(page => page.PageID), saved.AppPages.map(page => page.PageID));
  const repeat = { ...saved, SaveRequestId: randomUUID(), AppPages: saved.AppPages.map(page => ({ ...page, PageTitle: `${page.PageTitle} updated` })) };
  const updated = await call('final-save', repeat);
  assert.deepEqual(sortedLayouts(updated), sortedLayouts(saved));
  await call('final-save', { ...repeat, SaveRequestId: randomUUID() }, [409]);
  await call('final-save', request, [409]);
  assert.deepEqual(await call('grids/1013'), baselineGrid);
  assert.deepEqual(await call('grids/1011'), departmentGrid);
  console.log('PASS: exact-request replay, stable IDs, stale-revision conflict and shared grid isolation.');

  const competing = [' first', ' second'].map(suffix => ({
    ...updated,
    SaveRequestId: randomUUID(),
    AppPages: updated.AppPages.map(page => ({ ...page, PageTitle: page.PageTitle + suffix })),
  }));
  const outcomes = await Promise.all(competing.map(payload => call('final-save', payload, [200, 409])));
  assert.equal(outcomes.filter(outcome => Array.isArray(outcome.AppPages)).length, 1,
    'Concurrent requests with the same revision must have exactly one winner');
  console.log('PASS: simultaneous writes serialize and stale revision is rejected.');

  const invalid = emptyDocument();
  addPage(invalid, 'RollbackA');
  addPage(invalid, 'RollbackB', null, 2147483647);
  await call('final-save', invalid, [400]);
  const list = await call('pages');
  assert(!list.some(page => page.PageName.startsWith(`${prefix}_Rollback`)), 'Partial page survived failed transaction');
  assert.equal(list.filter(page => page.PageName.startsWith(`${prefix}_`)).length, 2);
  console.log('PASS: rejected multi-page write leaves no partial pages.');
} finally {
  const pages = (await call('pages')).filter(page => page.PageName.startsWith(`${prefix}_`));
  if (pages.length) {
    const cleanup = emptyDocument();
    for (const page of pages) {
      const loaded = await call(`pages/${page.PageID}`);
      cleanup.DeletedPageIDs.push(page.PageID);
      cleanup.Revisions[String(page.PageID)] = loaded.Revisions[String(page.PageID)];
    }
    await call('final-save', cleanup);
    assert(!(await call('pages')).some(page => page.PageName.startsWith(`${prefix}_`)));
    console.log('PASS: explicit scoped test-page cleanup.');
  }
}
