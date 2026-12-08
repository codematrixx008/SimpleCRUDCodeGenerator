const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const css=read('src/modules/employee/form/EmployeeDetailForm.css');
const formCss=read('src/app/styles/app-form.css');
test('paired full-width fields opt into shared geometry only at two-column breakpoint',()=>{
 const layout=read('packages/my-bs-controls/src/page-framework/layout/BsPageColumns.css');
 assert.match(layout,/column-gap: var\(--bs-page-columns-gap, var\(--app-form-paired-column-gap, 5px\)\)/);
 assert.match(formCss,/@container bs-nested-columns \(min-width: 460px\)[\s\S]*data-bs-paired-label="true"[\s\S]*--app-field-label-width: var\(--app-paired-wide-label-width\)/);
 assert.doesNotMatch(css,/--app-field-label-width:/);
});
test('wide label derives from actual single-column geometry and same account/default ratio',()=>{
 assert.match(formCss,/--app-paired-wide-label-width: calc\(\(100% - var\(--app-paired-column-gap\)\) \* var\(--app-user-label-ratio, var\(--app-form-profile-label-ratio\)\) \/ 2\)/);
 const tokens=read('src/app/styles/app-theme.tokens.css');
 assert.match(tokens,/--app-form-profile-label-width: calc\(100% \* var\(--app-form-profile-label-ratio\)\)/);
 for(const v of ['.37','.34','.41']) assert.ok(tokens.includes(v+';'));
 assert.match(read('src/app/layout/AppContainer.tsx'),/--app-user-label-ratio':formPreferences.labelCol\/12/);
});
test('profile defaults and explicit account preference honor opt-in override; vertical stays vertical',()=>{
 assert.match(read('src/app/styles/global.css'),/grid-template-columns: var\(--app-field-label-width, var\(--app-form-profile-label-width, 37%\)\)/);
 assert.match(formCss,/grid-template-columns: var\(--app-field-label-width, var\(--app-user-label-width\)\)/);
 assert.match(formCss,/data-app-form-layout="vertical"\] \.profile-field \{\s*grid-template-columns: minmax\(0,1fr\)/);
});
