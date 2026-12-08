const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadLocalTypeScript } = require('../packages/my-bs-controls/tests/helpers/local-typescript-loader.cjs');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const grid = 'packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/';
const { BS_DEFAULT_COLUMN_WIDTH_MODE, bsResolveVisibleColumnWidths } = loadLocalTypeScript()(path.join(__dirname, '..', grid, 'core/gridColumnWidthLayout.ts'));
const cols = [{id:'a',width:120,minWidth:80},{id:'b',width:180,minWidth:96},{id:'c',width:140,minWidth:80}];
test('shared BS width default fills last visible column, preserving earlier widths and configured data',()=>{
  assert.equal(BS_DEFAULT_COLUMN_WIDTH_MODE, 'stretch-last');
  assert.deepEqual(bsResolveVisibleColumnWidths(cols,800,36), {a:120,b:180,c:464});
  assert.deepEqual(bsResolveVisibleColumnWidths(cols,800,0), {a:120,b:180,c:500});
  assert.deepEqual(bsResolveVisibleColumnWidths(cols,350,36), {a:120,b:180,c:140});
  assert.deepEqual(bsResolveVisibleColumnWidths([cols[2],cols[0]],500,36), {c:140,a:324});
  assert.deepEqual(bsResolveVisibleColumnWidths([cols[1]],500,36), {b:464});
  assert.deepEqual(bsResolveVisibleColumnWidths([],500,36), {});
  assert.equal(cols[2].width,140);
});
test('legacy and intentionally compact library modes retain semantics',()=>{
  assert.deepEqual(bsResolveVisibleColumnWidths(cols,400,36,'fit-last'), {a:120,b:180,c:80});
  assert.deepEqual(bsResolveVisibleColumnWidths(cols,800,36,'fixed'), {a:120,b:180,c:140});
  assert.deepEqual(bsResolveVisibleColumnWidths(cols,0,36), {a:120,b:180,c:140});
});
test('GridId and local grid share the canonical BS default; application lists do not opt out',()=>{
  assert.match(read(grid+'core/BsBaseDataGrid.tsx'), /config\.columnWidthMode \?\? BS_DEFAULT_COLUMN_WIDTH_MODE/);
  assert.match(read(grid+'byId/BsGridIdAdapter.tsx'), /columnWidthMode = BS_DEFAULT_COLUMN_WIDTH_MODE/);
  for (const f of ['phoneNumbers/pages/PhoneList.tsx','addresses/pages/AddressList.tsx','employee/pages/EmployeeList.tsx','applicationLogs/pages/ApplicationLogsList.tsx']) {
    assert.doesNotMatch(read('src/modules/'+f), /columnWidthMode|stretchColumns/);
  }
  assert.doesNotMatch(read('src/framework/gridById/useOwnerSectionGrid.tsx'),/stretchColumns/);
});
test('unavailable grid has one visible prerequisite and an accessible non-inert name; search utility is in portable CSS',()=>{
  const placeholder = read('src/framework/gridById/UnavailableOwnerSectionGrid.tsx');
  assert.match(placeholder, /<div role="status" aria-label=\{message\}>\s*<div aria-disabled="true"/);
  assert.doesNotMatch(placeholder, />\s*\{message\}\s*</);
  assert.equal((placeholder.match(/emptyText: message/g) || []).length, 1);
  assert.match(read('src/framework/search/topNav/components/AppTopNavSearch.tsx'), /className="sr-only" role="status"/);
  const styles = 'packages/my-bs-controls/src/';
  assert.match(read(styles+'portable.css'), /@import "\.\/components\/controls\/css\/BsAccessibility\.css"/);
  assert.match(read(styles+'components/controls/css/BaseComponents.css'), /@import "\.\/BsAccessibility\.css"/);
  assert.match(read(styles+'components/controls/css/BsAccessibility.css'), /\.sr-only\s*\{[^}]*position:\s*absolute;[^}]*overflow:\s*hidden;[^}]*clip:\s*rect\(0, 0, 0, 0\)/s);
});
test('Geography opts into shared paired-width alignment, preserves all lookups and cascades',()=>{
  const form=read('src/modules/employee/form/EmployeeDetailForm.tsx');
  const geo=form.split('sectionId="employee-geography"')[1].split('</BsSectionForm>')[0];
  assert.match(geo,/className="app-section-compact-wide-labels"/);
  for(const field of ['countryId','stateId','cityId']) assert.match(geo,new RegExp(`fieldName="${field}"`));
  assert.match(geo,/disabled=\{!values.countryId\}/);
  assert.match(geo,/disabled=\{!values.stateId\}/);
  const css=read('src/app/styles/app-form.css');
  assert.match(css, /\.app-section-compact-wide-labels\s+\.app-section-fields > \.bs-entity-lookup > \.bs-entity-lookup-main > \.bs-entity-lookup-field > \.profile-field:not\(\.bs-profile-layout-vertical\)\s*\{\s*--app-field-label-width: var\(--app-paired-wide-label-width\)/);
  assert.doesNotMatch(css, /@container app-compact-wide-labels/);
  const lookup = read('packages/my-bs-controls/src/components/controls/basecontrol/BsEntityLookupControl/BsEntityLookupControl.tsx');
  assert.match(lookup, /return <div className=\{`bs-entity-lookup[^`]*`\}>\s*<div className="bs-entity-lookup-main">\s*<div className="bs-entity-lookup-field">/);

  assert.match(css, /--app-paired-wide-label-width: calc\(\(100% - var\(--app-paired-column-gap\)\) \* var\(--app-user-label-ratio, var\(--app-form-profile-label-ratio\)\) \/ 2\)/);
});
