const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-document-'));
try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020',
    '--module', 'commonjs', '--outDir', out,
    'src/model/designerDocumentSerializer.ts', 'src/model/designerDocumentDeserializer.ts', 'src/model/designerPendingState.ts', 'src/model/designerGridJson.ts', 'src/model/databaseMetadata.ts'], { stdio: 'inherit' });
  const { serializeDesignerDocument } = require(path.join(out, 'model/designerDocumentSerializer.js'));
  const { deserializeDesignerDocument } = require(path.join(out, 'model/designerDocumentDeserializer.js'));
  const { createDoc, initializeTabControl, makePage, makeTabFromSchema, makeChild, makeControl, makeSection } = require(path.join(out, 'model/factory.js'));
  const tables = { tables: [8400, 8380].map((id) => ({
    id, name: id === 8400 ? 'Country' : 'Department', key: String(id),
    metadata: { tableId: id, primaryKeyColumnId: id * 10 + 1 },
    columns: ['Id', 'Name', 'Code'].map((name, i) => ({ id: id * 10 + i + 1, key: String(id * 10 + i + 1), name,
      label: name, type: 'text', metadata: { tableId: id, columnId: id * 10 + i + 1, fieldName: name, controlType: 'TXT', includedInForm: i !== 0 } })),
  })) };
  const doc = createDoc(tables);
  const country = initializeTabControl(makePage('CountryDesign'), tables, 8400);
  const department = initializeTabControl(makePage('DepartmentDesign'), tables, 8380);
  const additional = makeTabFromSchema({ name: 'Additional' }, 1);
  additional.children.push(makeChild(additional.id, { name: 'Summary' }, 0, 'Detail'));
  country.tabs.push(additional);
  const empty = makeTabFromSchema({ name: 'Empty' }, 2);
  country.tabs.push(empty);
  const detail = country.tabs[0].children[1];
  detail.sections[0].controls[0].label = 'Custom label';
  const customSection = makeSection({ name: 'Comments' }, 1, 'Detail');
  customSection.col = 4;
  customSection.controls.push(makeControl({ name: 'Comment' }, '', 0));
  detail.sections.push(customSection);
  country.layoutUnits = 12;
  department.tabs[0].children[0].pageList = { tableId: 8380, order: ['83803', '83802', '83801'], hidden: ['83801'] };
  doc.pages.push(country, department);
  const payload = serializeDesignerDocument(doc);
  assert.equal(payload.AppPages.length, 2);
  assert.equal(payload.AppTabs.Tabs.length, 4);
  assert.equal(payload.AppTabs.ChildTabs.length, 5);
  assert.equal(payload.AppGrids.length, 2);
  assert.equal(payload.AppLayoutMappings.filter((row) => row.LayoutType === 'CustomControl').length, 1);
  // Test a deterministic server identity allocation. This is a fixture, not SQL execution.
  const allocate = (value) => typeof value === 'number' && value < 0 ? 200000 - value : value;
  function remap(value, key = '') {
    if (Array.isArray(value)) return value.map((item) => remap(item));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v, k)]));
    return /^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId)$/.test(key) ? allocate(value) : value;
  }
  const saved = remap(JSON.parse(JSON.stringify(payload)));
  saved.Revisions = Object.fromEntries(saved.AppPages.map((page) => [page.PageID, 'fixture-revision']));
  const readback = deserializeDesignerDocument(saved, tables);
  assert.equal(readback.pages.length, 2);
  assert.deepEqual(readback.pages[0].tabs.map((tab) => tab.name), country.tabs.map((tab) => tab.name));
  assert.deepEqual(readback.pages[0].tabs[1].children.map((child) => child.name), ['Summary']);
  assert.equal(readback.pages[0].tabs[2].children.length, 0);
  assert.equal(readback.pages[0].layoutUnits, 12);
  assert.equal(readback.pages[0].tabs[0].children[1].sections[0].controls[0].label, 'Custom label');
  assert.equal(readback.pages[0].tabs[0].children[1].sections[1].controls[0].columnId, undefined);
  assert.deepEqual(readback.pages[1].tabs[0].children[0].pageList.hidden, ['83801']);
  const again = serializeDesignerDocument(readback);
  assert(again.AppLayoutMappings.every((row) => row.LayoutID > 0));
  assert.deepEqual(again.AppLayoutMappings, saved.AppLayoutMappings);
  assert.deepEqual(again.AppPages, saved.AppPages);
  assert.deepEqual(again.AppGridColumns, saved.AppGridColumns);
  assert.deepEqual(again.Revisions, saved.Revisions);
  // Parent visibility is presentation only; both identity and child placements survive readback.
  const hidden = structuredClone(readback);
  hidden.pages[1].tabs[0].visible = false;
  const hiddenPayload = serializeDesignerDocument(hidden);
  const departmentParentId = saved.AppTabs.Tabs.find(t => t.TabName === department.tabs[0].name).TabID;
  assert.equal(hiddenPayload.AppTabs.Tabs.find(t => t.TabID === departmentParentId).IsVisible, false);
  assert.deepEqual(hiddenPayload.AppLayoutMappings, saved.AppLayoutMappings);
  const hiddenReopened = deserializeDesignerDocument(hiddenPayload, tables);
  assert.equal(hiddenReopened.pages[1].tabs[0].visible, false);
  assert.deepEqual(serializeDesignerDocument(hiddenReopened).AppLayoutMappings, saved.AppLayoutMappings);
  const noParent = structuredClone(readback);
  noParent.pages[1].tabs = [];
  assert.throws(() => serializeDesignerDocument(noParent), /requires at least one Parent Tab/);
  console.log('PASS mandatory Parent Tab: hidden visibility roundtrip and stable identities; empty Page serialization rejected.');
  console.log('PASS: two-page layout roundtrip, explicit parent/child hierarchy, empty and custom tabs, custom controls, 12-column geometry, GridID column order and stable IDs.');
  // CGI-006: independent physical/UI identity and non-default PK through the
  // same serializer and simulated committed readback used by the Designer.
  const { toDesignerSchema } = require(path.join(out, 'model/databaseMetadata.js'));
  const independentTable = { tableId: 193, tableName: 'FixtureAsset', primaryKeyColumnId: 917,
    tableLabel: 'Fixture assets', softDeleteColumnName: null };
  const independentColumns = [
    { tableId: 193, columnId: 917, columnName: 'AssetKey', dataType: 'integer',
      fieldName: null, controlType: null, includedInForm: false },
    { tableId: 193, columnId: 412, columnName: 'AssetDisplayName', dataType: 'text',
      fieldName: 'displayName', columnHeader: 'Display name', controlType: 'TXT', includedInForm: true },
  ];
  const independentTables = toDesignerSchema(independentTable, independentColumns);
  const independentDoc = createDoc(independentTables);
  independentDoc.pages.push(initializeTabControl(makePage('Asset fixture'), independentTables, 193));
  const independentPayload = serializeDesignerDocument(independentDoc);
  assert.equal(independentPayload.AppGrids[0].RowIdColumnId, 917);
  assert.deepEqual(independentPayload.AppLayoutMappings.filter(r => r.LayoutType === 'Control').map(r => r.ColumnID), [412]);
  const independentSaved = remap(JSON.parse(JSON.stringify(independentPayload)));
  independentSaved.Revisions = Object.fromEntries(independentSaved.AppPages.map(p => [p.PageID, 'independent-revision']));
  const independentReopened = deserializeDesignerDocument(independentSaved, independentTables);
  assert.deepEqual(serializeDesignerDocument(independentReopened).AppLayoutMappings, independentSaved.AppLayoutMappings);
  const reopenedColumn = independentReopened.schemas.tables.tables[0].columns.find(c => c.id === 412);
  assert.equal(reopenedColumn.metadata.columnName, 'AssetDisplayName');
  assert.equal(reopenedColumn.metadata.fieldName, 'displayName');
  assert.equal(reopenedColumn.metadata.dataType, 'text');
  console.log('PASS CGI-006: independent key and physical/UI identities preserved in simulated committed layout readback.');
  // A legacy flat page is reconstructed under a proposed parent, never merged with the page.
  const legacy = structuredClone(saved);
  const page = legacy.AppPages[0];
  const root = legacy.AppLayoutMappings.find((row) => row.PageID === page.PageID);
  const parents = legacy.AppLayoutMappings.filter((row) => row.ParentLayoutID === root.LayoutID);
  const descendants = new Set([root.LayoutID]);
  const parent = parents[0];
  for (const row of legacy.AppLayoutMappings.filter((row) => row.ParentLayoutID === parent.LayoutID)) {
    row.ParentLayoutID = root.LayoutID;
    descendants.add(row.LayoutID);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const row of legacy.AppLayoutMappings) if (row.ParentLayoutID !== root.LayoutID && descendants.has(row.ParentLayoutID) && !descendants.has(row.LayoutID)) {
      descendants.add(row.LayoutID); changed = true;
    }
  }
  legacy.AppPages = [page];
  legacy.AppLayoutMappings = legacy.AppLayoutMappings.filter((row) => descendants.has(row.LayoutID));
  legacy.AppLayoutProperties = legacy.AppLayoutProperties.filter((row) => descendants.has(row.LayoutID));
  legacy.AppTabs.Tabs = [];
  const legacyDoc = deserializeDesignerDocument(legacy, tables);
  assert.equal(legacyDoc.pages[0].legacyConversion, true);
  assert.equal(legacyDoc.pages[0].tabs.length, 1);
  assert.equal(legacyDoc.pages[0].tabs[0].children.length, 2);
  const normalized = serializeDesignerDocument(legacyDoc);
  const newParent = normalized.AppLayoutMappings.find((row) => row.ClientKey.startsWith('legacy-parent-'));
  assert(newParent.LayoutID < 0);
  assert(normalized.AppLayoutMappings.filter((row) => row.ParentLayoutID === newParent.LayoutID).every((row) => row.LayoutID > 0));
  console.log('PASS: legacy direct tabs receive an explicit proposed parent without changing existing child IDs.');
  const { newGridSettings, settingsFromCatalog, addGridRelation, removeGridRelation } = require(path.join(out, 'model/designerGridSettings.js'));
  const { hasPendingDesignerChanges } = require(path.join(out, 'model/designerPendingState.js'));
  const { sectionMenuButtons } = require(path.join(out, 'model/menuActions.js'));
  assert.equal(hasPendingDesignerChanges(readback), false);
  const editedName = structuredClone(readback);
  editedName.pages[0].name = 'Edited Country';
  assert.equal(hasPendingDesignerChanges(editedName), true);
  assert.equal(hasPendingDesignerChanges(doc), true);
  const edited = structuredClone(readback);
  const list = edited.pages[0].tabs[0].children[0];
  list.gridSettings.columns[1].ColumnHeader = 'Display name';
  list.gridSettings.columns[1].ColumnWidth = 180;
  list.gridSettings.columns[1].IsHidden = true;
  const section = edited.pages[0].tabs[0].children[1].sections[0];
  section.menuButtons = sectionMenuButtons(section).map((button) => ({ ...button, visible: button.actionId === 9 }));
  const updated = serializeDesignerDocument(edited);
  const grid = updated.AppGrids.find((item) => item.GridID === list.gridSettings.gridId);
  const changedColumn = updated.AppGridColumns.find((item) => item.GridID === grid.GridID && item.ColumnHeader === 'Display name');
  assert.equal(changedColumn.ColumnWidth, 180);
  assert.equal(changedColumn.IsHidden, true);
  assert(updated.ToolbarActions.some((row) => row.SectionId && row.ActionId === 9));
  const updatedReadback = deserializeDesignerDocument(updated, tables);
  assert.equal(updatedReadback.pages[0].tabs[0].children[0].gridSettings.columns[1].ColumnHeader, 'Display name');
  assert(updatedReadback.pages[0].tabs[0].children[1].sections[0].menuButtons.some((button) => button.actionId === 9 && button.visible));
  assert.equal(hasPendingDesignerChanges(updatedReadback), false);
  console.log('PASS: advanced grid column properties, scoped section toolbar, committed versus pending state.');

  // Real baseline shape: a Row at each half of the 12-column canvas with sections underneath.
  const rowLegacy = structuredClone(legacy);
  const detailLayout = rowLegacy.AppLayoutMappings.find((item) => item.TabID === saved.AppTabs.ChildTabs[1].TabID);
  const rowSections = rowLegacy.AppLayoutMappings.filter((item) => item.ParentLayoutID === detailLayout.LayoutID && item.LayoutType === 'Section');
  assert.equal(rowSections.length, 2);
  rowSections.forEach((item, index) => {
    const layoutId = 900000 + index;
    rowLegacy.AppLayoutMappings.push({ ClientKey: `legacy-row-${index}`, LayoutID: layoutId, LayoutType: 'Row',
      ParentLayoutID: detailLayout.LayoutID, PageID: null, TabID: null, SectionID: null, ColumnID: null,
      PositionIndex: index, RowNo: 1, ColumnNo: index === 0 ? 1 : 7, RowSpan: 1, ColSpan: 6 });
    item.ParentLayoutID = layoutId;
    item.RowNo = null; item.ColumnNo = null; item.RowSpan = null; item.ColSpan = null;
  });
  const rowDoc = deserializeDesignerDocument(rowLegacy, tables);
  assert.equal(rowDoc.pages[0].legacyConversion, true);
  const rowResult = rowDoc.pages[0].tabs[0].children[1].sections;
  assert.deepEqual(rowResult.map((item) => [item.row, item.col, item.colSpan]), [[0, 0, 6], [0, 6, 6]]);
  const rowPayload = serializeDesignerDocument(rowDoc);
  assert(!rowPayload.AppLayoutMappings.some((item) => item.LayoutType === 'Row'));
  assert(rowSections.every((item) => rowPayload.AppLayoutMappings.some((row) => row.LayoutID === item.LayoutID)));
  console.log('PASS: 12-column legacy Row container conversion preserves section IDs and outer placement.');

  // External registered grid references carry their original definition and sources without rewriting IDs.
  const catalogEntry = { Grid: { GridID: 1013, TableID: 8400, RowIdColumnId: 84001, OpenTabId: 1702, SchemaVersion: 7 },
    Columns: newGridSettings(tables.tables[0]).columns.map((column) => ({ ...column, GridID: 1013 })),
    Sources: [{ SourceID: 1013, GridID: 1013, TableID: 8400, ParentSourceId: null, RelationId: null }] };
  const fresh = createDoc(tables);
  fresh.pages.push(initializeTabControl(makePage('ReferenceDesign'), tables, 8400));
  fresh.pages[0].tabs[0].children[0].gridSettings = settingsFromCatalog(catalogEntry);
  const reference = serializeDesignerDocument(fresh);
  assert.deepEqual(reference.AppGrids[0], catalogEntry.Grid);
  assert.deepEqual(reference.AppGridSources, catalogEntry.Sources);
  assert.equal(reference.AppLayoutProperties.find((item) => item.Settings.ChildTabType === 'List').Settings.GridReferenceOnly, true);
  console.log('PASS: registered GridID reference, existing navigation target, source identity and revision preserved.');

  const draftGrid = newGridSettings(tables.tables[0]);
  const joined = addGridRelation(draftGrid, draftGrid.sources[0].SourceID, { ParentTableID: 8400, TableID: 8380, RelationId: 71 });
  assert.equal(joined.sources.length, 2);
  assert.equal(joined.sources[1].ParentSourceId, joined.sources[0].SourceID);
  const joinedWithColumn = { ...joined, columns: [...joined.columns, { ...joined.columns[0], ColumnID: 83802, ColumnOrder: 99 }] };
  assert.throws(() => removeGridRelation(joinedWithColumn, joined.sources[1].SourceID, [83802]));
  assert.equal(removeGridRelation(joined, joined.sources[1].SourceID, [83802]).sources.length, 1);
  const joinDoc = createDoc(tables);
  joinDoc.pages.push(initializeTabControl(makePage('JoinFixture'), tables, 8400));
  joinDoc.pages[0].tabs[0].children[0].gridSettings = joinedWithColumn;
  const joinPayload = serializeDesignerDocument(joinDoc);
  assert.equal(joinPayload.AppGridSources.length, 2);
  assert.equal(joinPayload.AppGridSources[1].ParentSourceId, joinPayload.AppGridSources[0].SourceID);
  assert(joinPayload.AppGridColumns.some((row) => row.ColumnID === 83802));
  console.log('PASS: registered relation fixture, source-parent mapping, dependency-aware removal, and joined column references.');


  // Extended metadata retains target-specific fields, including unknown future properties.
  const { patchGridFormat, readGridFormat, readGridOptions, writeGridOptions, isGridOption } = require(path.join(out, 'model/designerGridJson.js'));
  const formatJson = patchGridFormat('{"future":{"x":1},"fractionDigits":2}', 'fractionDigits', 4);
  assert.deepEqual(readGridFormat(formatJson), { future: { x: 1 }, fractionDigits: 4 });
  assert.equal(patchGridFormat('{"date":"iso"}', 'date', undefined), null);
  assert.throws(() => patchGridFormat('[]', 'date', 'iso'));
  const displayOptions = [{ value: 1, label: 'Active', future: { color: 'green' } }, { value: 'P', label: 'Pending' }];
  assert(displayOptions.every(isGridOption));
  assert.deepEqual(readGridOptions(writeGridOptions(displayOptions)), displayOptions);
  assert.equal(readGridOptions('{}'), null);
  const extras = structuredClone(updatedReadback);
  const customButton = { id: 'custom-print-section', label: 'Print section summary', icon: 'plus', custom: true, visible: true };
  const extrasSection = extras.pages[0].tabs[0].children[1].sections[0];
  extrasSection.menuButtons.push(customButton);
  extrasSection.visible = false;
  extrasSection.isCollapsible = false;
  extrasSection.defaultExpanded = false;
  extras.pages[0].pageTitle = 'Country title';
  extras.pages[0].showInMenu = false;
  extras.pages[0].tabs[0].children[0].gridSettings.columns[1].FormatJson = formatJson;
  extras.pages[0].tabs[0].children[0].gridSettings.columns[1].OptionsJson = writeGridOptions(displayOptions);
  const extrasPayload = serializeDesignerDocument(extras);
  const extrasReload = deserializeDesignerDocument(extrasPayload, tables);
  assert.equal(extrasReload.pages[0].pageTitle, 'Country title');
  assert.equal(extrasReload.pages[0].showInMenu, false);
  assert.equal(extrasReload.pages[0].tabs[0].children[1].sections[0].visible, false);
  assert.equal(extrasReload.pages[0].tabs[0].children[1].sections[0].isCollapsible, false);
  assert.equal(extrasReload.pages[0].tabs[0].children[1].sections[0].defaultExpanded, false);
  assert(extrasReload.pages[0].tabs[0].children[1].sections[0].menuButtons.some(button => JSON.stringify(button) === JSON.stringify(customButton)));
  assert.equal(extrasReload.pages[0].tabs[0].children[0].gridSettings.columns[1].FormatJson, formatJson);
  assert.deepEqual(readGridOptions(extrasReload.pages[0].tabs[0].children[0].gridSettings.columns[1].OptionsJson), displayOptions);
  console.log('PASS: target Grid format/options and custom section button round-trip; unknown members retained.');

  const { legacySectionPlacements } = require(path.join(out, 'model/legacyLayoutAdapter.js'));
  const nested = new Map([
    [1, [{ LayoutID: 2, LayoutType: 'Row', RowNo: 2, ColumnNo: 3, ColSpan: 6 }]],
    [2, [{ LayoutID: 3, LayoutType: 'Section', RowNo: 2, ColumnNo: 2, RowSpan: 2, ColSpan: 4 }]],
  ]);
  const visitedRows = [];
  const placements = legacySectionPlacements([{ LayoutID: 1, LayoutType: 'Row', RowNo: 2, ColumnNo: 2, ColSpan: 10 }], id => nested.get(id) || [], row => visitedRows.push(row.LayoutID), 12);
  assert.deepEqual(visitedRows, [1, 2]);
  assert.deepEqual(placements.map(row => [row.RowNo, row.ColumnNo, row.RowSpan, row.ColSpan]), [[4, 5, 2, 4]]);
  assert.throws(() => legacySectionPlacements([{ LayoutID: 1, LayoutType: 'Row', ColSpan: 3 }], id => nested.get(id) || [], () => {}, 12));
  console.log('PASS: nested legacy row offsets and bounds validation.');

  // Regression: copy/duplicate never rewrites the grid owned by the original page.
  const { cloneNodeDeep, restoreDoc } = require(path.join(out, 'model/factory.js'));
  const { cloneGridSettings, defaultGridColumn } = require(path.join(out, 'model/designerGridSettings.js'));
  const copied = cloneNodeDeep(readback.pages[0]);
  copied.name = 'CountryCopy';
  const cloneDoc = structuredClone(readback);
  cloneDoc.pages.push(copied);
  const copyPayload = serializeDesignerDocument(cloneDoc);
  const originalList = readback.pages[0].tabs[0].children[0];
  const copyList = copied.tabs[0].children[0];
  assert(originalList.gridSettings.gridId > 0);
  assert.equal(copyList.gridSettings.gridId, undefined);
  assert.equal(copyList.pageList.gridId, undefined);
  assert(copyList.gridSettings.sources.every(source => source.SourceID < 0));
  assert.equal(new Set(copyPayload.AppGridSources.map(source => source.SourceID)).size, copyPayload.AppGridSources.length);
  assert.equal(copyPayload.AppGrids.filter(grid => grid.GridID < 0).length, 1);
  assert(copyPayload.AppGrids.some(grid => grid.GridID === originalList.gridSettings.gridId));
  assert.deepEqual(cloneGridSettings(settingsFromCatalog(catalogEntry)), settingsFromCatalog(catalogEntry));
  assert.notEqual(cloneGridSettings(settingsFromCatalog(catalogEntry)).columns[0], catalogEntry.Columns[0]);
  console.log('PASS: independent copy allocates new grid/source IDs; explicit catalog references remain read-only.');

  // A deleted detail tab must not leave an owned grid pointing to a removed TabID.
  const deletedDetail = structuredClone(readback);
  const owner = deletedDetail.pages[0].tabs[0];
  const gridId = owner.children[0].gridSettings.gridId;
  assert(owner.children[0].gridSettings.openTabId > 0);
  owner.children = owner.children.filter(child => child.childTabType !== 'Detail');
  assert.equal(serializeDesignerDocument(deletedDetail).AppGrids.find(grid => grid.GridID === gridId).OpenTabId, null);
  console.log('PASS: removed owned detail tab clears the grid navigation reference in the save snapshot.');

  // Relational toolbar actions are authoritative even if external tools changed them.
  const staleToolbar = structuredClone(extrasPayload);
  const sectionRow = staleToolbar.AppSections.find(row => row.SectionTitle === extrasSection.name);
  const sectionPlacement = staleToolbar.AppLayoutMappings.find(row => row.SectionID === sectionRow.SectionID);
  const childPlacement = staleToolbar.AppLayoutMappings.find(row => row.LayoutID === sectionPlacement.ParentLayoutID);
  staleToolbar.ToolbarActions = staleToolbar.ToolbarActions.filter(action => !(action.ChildTabId === childPlacement.TabID && action.SectionId === sectionRow.SectionName));
  staleToolbar.ToolbarActions.push({ ChildTabId: childPlacement.TabID, SectionId: sectionRow.SectionName, ActionId: 9, ActionOrder: 0 });
  const reloadedToolbar = deserializeDesignerDocument(staleToolbar, tables);
  const toolbarSection = reloadedToolbar.pages[0].tabs[0].children[1].sections[0];
  assert(toolbarSection.menuButtons.some(button => button.custom && button.id === customButton.id));
  assert.deepEqual(toolbarSection.menuButtons.filter(button => button.visible && button.actionId != null).map(button => button.actionId), [9]);
  console.log('PASS: database toolbar actions override stale standard settings while custom buttons remain intact.');
  const hiddenToolbar = structuredClone(staleToolbar);
  hiddenToolbar.ToolbarActions.find(action => action.ChildTabId === childPlacement.TabID && action.SectionId === sectionRow.SectionName && action.ActionId === 9).IsVisible = false;
  const hiddenDoc = deserializeDesignerDocument(hiddenToolbar, tables);
  const hiddenSection = hiddenDoc.pages[0].tabs[0].children[1].sections[0];
  assert(!hiddenSection.menuButtons.some(button => button.visible && button.actionId === 9));
  const otherAction = hiddenSection.menuButtons.find(button => button.actionId != null && button.actionId !== 9);
  assert(otherAction); otherAction.visible = true;
  const retainedHidden = serializeDesignerDocument(hiddenDoc).ToolbarActions.filter(action => action.ChildTabId === childPlacement.TabID && action.SectionId === sectionRow.SectionName);
  assert(retainedHidden.some(action => action.ActionId === 9 && action.IsVisible === false));
  assert.equal(new Set(retainedHidden.map(action => action.ActionOrder)).size, retainedHidden.length, 'hidden overrides cannot collide with visible action orders');
  hiddenSection.menuButtons.find(button => button.actionId === 9).visible = true;
  const madeVisible = serializeDesignerDocument(hiddenDoc).ToolbarActions.find(action => action.ChildTabId === childPlacement.TabID && action.SectionId === sectionRow.SectionName && action.ActionId === 9);
  assert.notEqual(madeVisible.IsVisible, false, 'explicit visibility change supersedes the retained false override');
  console.log('PASS: hidden toolbar overrides survive save, unique ordering and explicit visibility changes.');

  const malformed = structuredClone(saved);
  malformed.AppLayoutMappings[1].ClientKey = malformed.AppLayoutMappings[0].ClientKey;
  assert.throws(() => deserializeDesignerDocument(malformed, tables), /Duplicate Designer client key/);
  const missingGrid = structuredClone(saved);
  missingGrid.AppGrids = missingGrid.AppGrids.filter(grid => grid.GridID !== originalList.gridSettings.gridId);
  assert.throws(() => deserializeDesignerDocument(missingGrid, tables), /Missing registered grid/);
  const duplicatePage = structuredClone(readback);
  duplicatePage.pages[1].name = duplicatePage.pages[0].name;
  assert.throws(() => serializeDesignerDocument(duplicatePage), /unique/);
  const settingsCleared = structuredClone(readback);
  const firstSection = settingsCleared.pages[0].tabs[0].children[1].sections[0];
  firstSection.autoHeight = undefined;
  const sectionId = settingsCleared.persistence.identities[firstSection.id].layoutId;
  const previousSettings = settingsCleared.persistence.committed.AppLayoutProperties.find(row => row.LayoutID === sectionId);
  previousSettings.Settings.AutoHeight = true;
  previousSettings.Settings.FutureProperty = { retained: true };
  const newSettings = serializeDesignerDocument(settingsCleared).AppLayoutProperties.find(row => row.LayoutID === sectionId).Settings;
  assert.equal(newSettings.AutoHeight, undefined);
  assert.deepEqual(newSettings.FutureProperty, { retained: true });
  assert.equal(defaultGridColumn({ ...tables.tables[0].columns[0], type: 'integer', metadata: undefined }, 0, false).DisplayType, 'integer');
  console.log('PASS: malformed readback rejected; duplicate names blocked; known setting clear and unknown setting preservation; typed grid defaults.');

  const restoredDraft = restoreDoc(JSON.parse(JSON.stringify(readback)), tables);
  assert.equal(hasPendingDesignerChanges(restoredDraft), false);
  restoredDraft.pages[0].pageTitle = 'Changed title';
  assert.equal(hasPendingDesignerChanges(restoredDraft), true);
  const { canonicalJson } = require(path.join(out, 'model/designerCanonicalJson.js'));
  assert.equal(canonicalJson({ z: 1, a: [2, 3] }), canonicalJson({ a: [2, 3], z: 1 }));
  assert.notEqual(canonicalJson({ a: [2, 3] }), canonicalJson({ a: [3, 2] }));
  console.log('PASS: committed draft reload remains clean; semantic edits and array ordering remain detectable.');

} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
