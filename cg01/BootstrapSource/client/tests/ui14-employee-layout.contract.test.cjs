const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'); const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const form=read('src/modules/employee/form/EmployeeDetailForm.tsx');
const css=read('src/modules/employee/form/EmployeeDetailForm.css');
const library='packages/my-bs-controls/src/components/controls/basecontrol/';
const section=id=>form.split(`sectionId="${id}"`)[1].split('</BsSectionForm>')[0];
const fields=id=>[...section(id).matchAll(/fieldName="([^"]+)"/g)].map(m=>m[1]).filter((v,i,a)=>a.indexOf(v)===i);
test('Employee Details DOM order follows approved rows; identity stays visible and read-only (UI-21 supersedes conditional identity)',()=>{
 assert.deepEqual(fields('employee-details'),['employeeId','employeeCode','fullName','email','phone','website','isActive','description','birthDate','age','consentStatus','workStartTime','meetingLocalAt','meetingTimeZoneId']);
 assert.match(section('employee-details'),/<BsInputControl\s+fieldName="employeeId"[\s\S]*?validationRegistration="presentation"[\s\S]*?value=\{record\?\.employeeId \?\? ''\}\s+readOnly/);
 assert.doesNotMatch(section('employee-details'),/\{record && \(/);
});
test('Employment and Numeric Values DOM order follows approved rows',()=>{
 assert.deepEqual(fields('employee-employment'),['statusChoiceId','remoteWorkAllowed','employmentTypeChoiceId','sourceChoiceId','departmentId','managerEmployeeId','genderChoiceId','customLabel','preferredContactMethods']);
 assert.deepEqual(fields('employee-numerics'),['largeReferenceNo','approximateMeasurement','salaryAmount','salaryCurrencyId','quantity','growthPercent']);
});
test('three sections use explicit TSX row bands, container responsive spans and only intended full-width fields',()=>{
 const layout=read('packages/my-bs-controls/src/page-framework/layout/BsPageColumns.css');
 for(const id of ['employee-details','employee-employment','employee-numerics'])assert.match(section(id),/<BsPageColumns layout="grid" responsive="container" pairedLabels>/);
 assert.match(layout,/@container bs-nested-columns \(min-width: 460px\)/);
 const wide=[...form.matchAll(/<BsPageColumn span=\{12\} pairedLabel[^>]*>\s*<\w+ fieldName="([^"]+)"/g)].map(x=>x[1]);
 assert.deepEqual(wide,['fullName','description','preferredContactMethods']);
 assert.doesNotMatch(css,/\[data-field=|grid-column|--app-field-label-width/);
});
test('lookup browse paths all use magnifier; independent Manage remains List',()=>{
 const lookup=read(library+'BsEntityLookupControl/BsEntityLookupControl.tsx');
 const browse=lookup.split("{pickerMode==='inline' && actionPresent")[0];
 assert.equal((browse.match(/<Search\b/g)||[]).length,4); assert.doesNotMatch(browse,/<List\b/);
 assert.match(lookup,/execute\('manage'\)[^>]*}><List\b/);
 const manage=read('src/framework/dropdowns/choices/AppChoiceManageButton.tsx'); assert.match(manage,/<List\b/);
});

test('Numeric Values stays in existing right-side column after Postal Addresses and before Employee Files',()=>{
 const columns=form.split('<BsPageColumn xl={6}>'); assert.equal(columns.length,3);
 assert.doesNotMatch(columns[1],/sectionId="employee-numerics"/);
 assert.match(columns[2],/<PostalAddressesSection[\s\S]*sectionId="employee-numerics"[\s\S]*<EmployeeFilesSection/);
 assert.match(section('employee-employment'),/<BsFieldWrapper fieldName="remoteWorkAllowed"[\s\S]*<BsCheckboxControl[\s\S]*fieldName="remoteWorkAllowed"[\s\S]*label=""/);
});
test('shared non-List padding uses actual leaf kind, preserves scroll ownership and avoids duplicate legacy inset',()=>{
 const workspace=read('src/app/layout/workspace/AppWorkspace.tsx');
 const pageCss=read('src/app/styles/app-page-layout.css');
 assert.match(workspace,/leaf\.kind === 'list' \? '' : ' app-child-content-padded'/);
 assert.match(pageCss,/\.bs-page-panel\.app-child-content-padded\s*\{[^}]*padding:\s*10px 0/);
 assert.match(pageCss,/\.app-child-content-padded :is\(\.bs-entity-master-form,\.bs-entity-related,\.employee-detail-body\) \{ padding-block:0; \}/);
 assert.match(pageCss,/data-page-layout="list"\] \.bs-page-panel \{ padding:0/);
});
