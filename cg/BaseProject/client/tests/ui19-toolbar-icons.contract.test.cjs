const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { settingsTestLoader } = require('./settings-test-loader.cjs');
const client = path.resolve(__dirname, '..');
const lib = 'packages/my-bs-controls/src/';
const catalogPath = path.join(client, lib, 'page-framework/toolbar/BsStandardActionCatalog.ts');
const toolbar = fs.readFileSync(path.join(client, lib, 'components/controls/customcomponent/BsEnterpriseDataGrid/toolbar/BsGridToolbar.tsx'), 'utf8');
// Explicit stub: verifies the real catalog mappings, not installed Lucide exports/rendering.
const iconNames = 'ArrowLeft ArrowRight ArrowUpDown Columns3 Download FileDown FileJson FileSpreadsheet FileText Filter FilterX Pencil Plus Printer RefreshCw Save Search Settings SlidersHorizontal Trash2 X'.split(' ');
const icons = Object.fromEntries(iconNames.map(name => [name, Object.freeze({ name })]));
const { ActionId, BS_STANDARD_ACTIONS, BS_GRID_FILTER_ICONS, bsStandardAction } = settingsTestLoader({ 'lucide-react': icons })(catalogPath);
test('standard action icons match approved semantics including distinct exports', () => {
  for (const [id, name] of Object.entries({ Add:'Plus', Edit:'Pencil', Delete:'Trash2', Search:'Search', Filter:'FilterX', Sort:'ArrowUpDown', ChooseColumns:'Columns3', Settings:'Settings', ExportCsv:'FileDown', ExportXls:'FileSpreadsheet', ExportXlsx:'FileSpreadsheet', ExportPdf:'FileText', ExportJson:'FileJson', ExportOptions:'Download', AdvancedFilter:'SlidersHorizontal', Print:'Printer', Refresh:'RefreshCw' })) {
    assert.equal(BS_STANDARD_ACTIONS[ActionId[id]].icon, icons[name], id);
  }
  assert.equal(new Set(['ExportCsv','ExportXlsx','ExportPdf','ExportOptions'].map(id => BS_STANDARD_ACTIONS[ActionId[id]].icon)).size, 4);
});
test('filter summary versus clear selects semantic icon without changing handler', () => {
  assert.equal(BS_GRID_FILTER_ICONS.summary, icons.Filter);
  assert.equal(BS_GRID_FILTER_ICONS.clear, icons.FilterX);
  assert.match(toolbar, /icon: opensFilterSummary \? BS_GRID_FILTER_ICONS\.summary : BS_GRID_FILTER_ICONS\.clear/);
  assert.match(toolbar, /onClick: opensFilterSummary \? \(\) => togglePanel\('filters'\) : clearAllGridFilters/);
  assert.match(toolbar, /disabled: !opensFilterSummary && \(!filterCount \|\| clearing\)/);
});
test('section and read-only toolbar keep catalog presentation and export behavior', () => {
  assert.doesNotMatch(toolbar, /SECTION_UTILITY_ICONS|icon:\s*Download|icon:\s*RefreshCw/);
  assert.match(toolbar, /action\.quickOrder \?\? SECTION_UTILITY_QUICK_ORDER\[id\]/);
  assert.match(toolbar, /action\.id === ActionId\.ExportCsv\s*\? \{ quickOrder: 6 \}/);
  assert.match(toolbar, /onDownloadExport\('csv'\)/);
  assert.match(toolbar, /onDownloadExport\('xlsx'\)/);
  assert.match(toolbar, /onDownloadExport\('pdf'\)/);
  assert.match(toolbar, /onClick: \(\) => onDownloadExport\(\)/);
  assert.match(toolbar, /bsActionMenuItems\(enabledGridActions\)/);
  assert.match(toolbar, /bsQuickAccessActions\(enabledGridActions\)/);
});
test('numeric action identities, callbacks and state stay independent of icon', () => {
  assert.equal(ActionId.Filter,14); assert.equal(ActionId.Sort,15); assert.equal(ActionId.ExportCsv,16); assert.equal(ActionId.Settings,102); assert.equal(ActionId.ExportOptions,110);
  const fn = () => 'unchanged';
  const action = bsStandardAction(ActionId.ExportCsv,{onClick:fn,disabled:true,quickOrder:7});
  assert.equal(action.icon,icons.FileDown); assert.equal(action.onClick,fn); assert.equal(action.disabled,true); assert.equal(action.quickOrder,7); assert.equal(action.labelKey,'actions.16');
});
test('changed filter tooltip and export labels have English and Hindi translations', () => {
  for (const locale of ['en','hi']) {
    const messages = JSON.parse(fs.readFileSync(path.join(client,'src/app/i18n/locales',locale,'common.json'),'utf8'));
    for (const key of ['ToolbarViewAppliedFilters','ToolbarClearAppliedFilters','ToolbarNoFiltersApplied','AppliedGridFilters','ClearFilters','Sorting','GridSettings','ChooseGridColumns','actions.16','actions.108','actions.109','actions.110']) assert.ok(messages[key],`${locale}: ${key}`);
    assert.match(messages.ToolbarClearAppliedFilters,/\{\{count\}\}/);
  }
});
