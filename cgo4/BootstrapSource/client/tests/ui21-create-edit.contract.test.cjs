const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const helper = { exports: {} };
new Function('module', 'exports', ts.transpileModule(read('src/framework/gridById/ownerSectionAvailability.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(helper, helper.exports);
const { savedNumericOwnerId, unavailableGridColumnIds } = helper.exports;
const form = read('src/modules/employee/form/EmployeeDetailForm.tsx');
const placeholder = read('src/framework/gridById/UnavailableOwnerSectionGrid.tsx');
const files = read('src/modules/employee/sections/EmployeeFilesSection.tsx');
const versions = read('src/modules/employee/sections/EmployeeFileVersionsSection.tsx');
const lib = 'packages/my-bs-controls/src/components/controls/customcomponent/';

test('saved owner must be canonical, bounded and match a persisted record', () => {
  for (const [id, persisted] of [[undefined,undefined],['1',undefined],['0',0],['-1',-1],['01',1],['1.0',1],[' 1',1],['2',1],['2147483648',2147483648]])
    assert.equal(savedNumericOwnerId(id, persisted), undefined);
  assert.equal(savedNumericOwnerId('1', 1), '1');
  assert.equal(savedNumericOwnerId('2147483647', 2147483647), '2147483647');
});
test('preview columns respect metadata order, preference and allowed selectable IDs', () => {
  const allowed = new Set([2,3,4]);
  assert.deepEqual(unavailableGridColumnIds([3,2,1,3], undefined, allowed), [3,2]);
  assert.deepEqual(unavailableGridColumnIds([3,2], [4,1,2,4], allowed), [4,2]);
  assert.deepEqual(unavailableGridColumnIds([3,2], [99,1], allowed), [3,2]);
  assert.deepEqual(unavailableGridColumnIds([1], undefined, allowed), []);
});
test('Employee ID and all six audit values render without a record and remain presentation-only', () => {
  assert.match(form, /fieldName="employeeId"[\s\S]*?validationRegistration="presentation"[\s\S]*?value=\{record\?\.employeeId \?\? ''\}\s+readOnly/);
  assert.doesNotMatch(form, /\{record && \(/);
  assert.match(form, /\{EMPLOYEE_AUDIT_FIELDS\.map\([\s\S]*?record\?\.\[entry.field\]/);
  assert.match(form, /<span>\{record \? \(display \?\? '—'\) : '\\u00a0'\}<\/span>/);
  const schema = read('src/modules/employee/config/employee.schema.ts').split('export const EMPLOYEE_AUDIT_FIELDS')[1];
  assert.equal((schema.match(/field: '/g) || []).length, 6);
});
test('saved and unsaved sections have identical registration identities and preserve right-column order', () => {
  assert.match(form, /savedNumericOwnerId\(employeeId, record\?\.employeeId\)/);
  for (const [name, sectionId, gridId, numericId] of [['PhoneNumbersSection','employee-phone-numbers','employeePhones',100204], ['PostalAddressesSection','postal-addresses','ownerAddresses',100205]]) {
    assert.match(form, new RegExp(`\\{savedOwnerId \\? \\([\\s\\S]*?<${name}[\\s\\S]*?appSectionId=\\{${numericId}\\}[\\s\\S]*?\\) : \\([\\s\\S]*?<UnavailableOwnerSectionGrid[\\s\\S]*?appSectionId=\\{${numericId}\\}[\\s\\S]*?gridId=\\{APPLICATION_GRID_IDS\\.${gridId}\\}[\\s\\S]*?sectionId="${sectionId}"`));
  }
  const sections = [100203,100204,100205,100206,100207];
  const positions = sections.map(id => form.indexOf(`appSectionId={${id}}`));
  assert.ok(positions.every((n,i)=>n>=0 && (!i || n>positions[i-1])));
});
test('unavailable grid uses metadata only, never an owner-bound query or data source', () => {
  assert.match(placeholder, /client\.getChooserMetadata\(gridId, request\.signal\)/);
  assert.match(placeholder, /client\.loadPreferences\?\.\(gridId\)/);
  assert.match(placeholder, /<BsDataGrid mode="list"[\s\S]*?rows=\{emptyRows\}/);
  assert.doesNotMatch(placeholder, /\b(?:contextIds|dataSource|loadPage|loadDistinctValues|exportRows|onOpenRecord|useOwnerSectionGrid|client\.getSchema)\b/);
  assert.match(placeholder, /request\.abort\(\)/);
  assert.match(placeholder, /metadata\.accountScope !== accountScope/);
});
test('unavailable toolbar and grid are disabled with no actionable data or record', () => {
  assert.match(placeholder, /disabled toolbarActionIds=\{toolbarActionIds\}/);
  assert.match(placeholder, /aria-disabled="true" ref=\{node => node\?\.setAttribute\('inert', ''\)\}/);
  assert.match(placeholder, /readOnly: true[\s\S]*?keyboard: false[\s\S]*?exporting: false/);
  assert.match(placeholder, /emptyText: message/);
  const toolbar = read(lib+'BsEnterpriseDataGrid/toolbar/BsGridToolbar.tsx');
  assert.match(toolbar, /if \(disabled\) \{\s*for \(const action of enabledGridActions\) \{ action.disabled = true; action.onClick = \(\) => undefined;/);
  assert.match(toolbar, /actions=\{combinedSectionActions\}\s+disabled=\{disabled\}/);
  const responsive = read(lib+'BsActionToolbar/BsResponsiveActionToolbar.tsx');
  assert.match(responsive, /if \(disabled \|\| action.disabled\) return;/);
  assert.match(responsive, /disabled=\{disabled\} aria-haspopup="menu"/);
  assert.match(responsive, /\{!disabled && menuOpen &&/);
});
test('Profile versions use disabled metadata-only shell before save and the old DN-01 guard afterward', () => {
  assert.match(files, /<EmployeeFileVersionsSection employeeId=\{employeeId\}/);
  assert.match(versions, /if \(!employeeId\) return <UnavailableProfileVersions/);
  assert.match(versions, /gridId=\{1032\} sectionId="employee-file-versions" defaultOpen=\{false\}/);
  assert.match(versions, /useEmployeeSectionOwner\('profile'\);\s*if \(!owner\) return null;/);
  assert.match(versions, /<AttachmentLifecycleGrid\s+mode="profile"\s+owner=\{owner\}/);
  assert.match(files, /kind="photo"[\s\S]*?readOnly=\{!writable\}/);
  assert.match(files, /kind="resume"[\s\S]*?readOnly=\{!writable\}/);
});
test('Documents and Notes remain record-dependent and use the existing separate authorization scope', () => {
  const module = read('src/modules/employee/module.ts');
  for (const route of ['documents','notes']) assert.match(module, new RegExp(`routeKey: '${route}'[\\s\\S]*?requiresRecord: true`));
  const owner = read('src/modules/employee/hooks/useEmployeeSectionOwner.ts');
  assert.match(owner, /scope === 'profile' \? fetchProfileOwnerAccess : fetchOwnerAccess/);
});
