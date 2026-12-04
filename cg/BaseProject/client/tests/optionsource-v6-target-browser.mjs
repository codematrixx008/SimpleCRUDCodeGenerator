// Requires authenticated storage state and seeded disposable records. No production test flags.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const url=process.env.V6_BROWSER_EMPLOYEE_URL;
const state=process.env.V6_BROWSER_STORAGE_STATE;
if(!url||!state||process.env.V6_DISPOSABLE_API_CONFIRM!=='YES') throw Error('Test URL, storage state and explicit disposable confirmation required');
const browser=await chromium.launch({headless:true});
try {
 const context=await browser.newContext({storageState:state});const page=await context.newPage();
 page.on('dialog',async dialog=>{ if(dialog.type()==='beforeunload') await dialog.accept(); else await dialog.dismiss(); });
 const requests=[];const grids=[];page.on('request',r=>{if(r.url().includes('/api/dropdown-options/query'))requests.push(r.postDataJSON());if(r.url().includes('/grid') && r.method()==='POST')grids.push(r.url());});
 // Actual business-form paths. Fixture supplies seeded labels and existing navigation actions,
 // never synthetic API results or test-only business fields. Nothing is saved by this suite.
 const manifest=process.env.V6_BROWSER_FIXTURES;
 assert.ok(manifest,'BLOCKED: V6_BROWSER_FIXTURES is required for real consumer verification');
 const fixtures=JSON.parse(readFileSync(manifest,'utf8'));
 async function navigate(name) {
   const fixture=fixtures[name]; assert.ok(fixture?.url,`Missing ${name} fixture URL`);
   const target=new URL(fixture.url,url);assert.equal(target.origin,new URL(url).origin,'Fixture must use disposable app origin');
   await page.goto(target.href);
   for(const step of fixture.setup??[]) await page.getByRole(step.role,{name:step.name,exact:true}).click();
   return fixture;
 }
 const visibleField=name=>page.locator(`input[name="${name}"]:visible`);
 async function chooseLookup(field,label,expected,gridId) {
   assert.ok(expected,`Seeded ${field} display label required`);
   const input=visibleField(field);await input.waitFor();
   const browseButton=page.getByRole('button',{name:`Browse ${label}`,exact:true});
   const gridRequest=page.waitForRequest(r=>r.method()==='POST'&&r.url().includes('/grids/query')&&r.postDataJSON().GridId===gridId);
   await browseButton.click();await gridRequest;
   const dialog=page.getByRole('dialog').filter({has:page.getByRole('button',{name:'Select',exact:true})});
   await dialog.waitFor();
   await dialog.locator('tbody tr[data-grid-index]').filter({has:page.getByText(expected,{exact:true})}).first().click();
   await dialog.getByRole('button',{name:'Select',exact:true}).click();await dialog.waitFor({state:'hidden'});
   assert.equal(await input.inputValue(),expected,`${field}: selected metadata not reflected immediately`);
   await browseButton.click();await dialog.waitFor();await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   assert.equal(await input.inputValue(),expected,`${field}: Escape changed caller`);
   console.log('PASS actual lookup:',field,'GridId',gridId);
 }
 async function chooseCombo(field,expected,source,searchText) {
   assert.ok(expected,`Seeded ${field} display label required`);
   const input=visibleField(field);await input.waitFor();
   const start=requests.length;
   await input.click();
   if(searchText) await input.fill(searchText);
   const option=page.getByRole('option').filter({hasText:expected}).first();
   await option.waitFor();await option.click();assert.equal(await input.inputValue(),expected,`${field}: selected label mismatch`);
   if(searchText) assert.ok(requests.slice(start).some(b=>b.sources.some(s=>s.sourceKey===source&&s.mode==='search')),`${field}: no central search`);
   console.log('PASS actual combobox:',field);
 }
 async function chooseMaster(id,expected) {
   assert.ok(expected,`Seeded ${id} display label required`);
   const trigger=page.locator(`[id^="${id}-"].bs-dropdown-trigger:visible`);await trigger.click();
   await page.getByRole('option',{name:expected,exact:true}).click();assert.ok((await trigger.innerText()).includes(expected));
   console.log('PASS actual master dropdown:',id);
 }
 async function chooseChoice(field,expected,groupId) {
   assert.ok(expected&&Number.isInteger(groupId)&&groupId>0,`Seeded choice and groupId required: ${field}`);
   const input=visibleField(field);await input.waitFor();
   const button=input.locator('..').getByRole('button',{name:'Manage choices',exact:true});
   const gridRequest=page.waitForRequest(r=>r.method()==='POST'&&r.url().includes('/grids/query')&&r.postDataJSON().GridId===1007&&r.postDataJSON().ContextIds?.group===groupId);
   await button.click();await gridRequest;
   const dialog=page.getByRole('dialog',{name:/^Manage /});await dialog.waitFor();
   await dialog.locator('tbody tr').filter({has:page.getByText(expected,{exact:true})}).getByRole('button',{name:/^(Select|Selected)$/}).click();
   await dialog.waitFor({state:'hidden'});assert.equal(await input.inputValue(),expected);
   await button.click();await dialog.waitFor();await dialog.getByRole('button',{name:'Close',exact:true}).click();await dialog.waitFor({state:'hidden'});assert.equal(await input.inputValue(),expected);
   console.log('PASS actual AppChoices selection and close:',field,'group',groupId);
 }
 const searchFixture=await navigate('employeeSearch2');
 await chooseLookup('departmentId','Department',searchFixture.department,1011);
 const emp=await navigate('employee');
 await chooseLookup('departmentId','Department',emp.department,1011);
 await chooseLookup('managerEmployeeId','Manager',emp.manager,1016);
 await chooseLookup('countryId','Country',emp.country,1013);
 await chooseLookup('stateId','State',emp.state,1017);
 await chooseLookup('cityId','City',emp.city,1018);
 await chooseCombo('salaryCurrencyId',emp.currency,'Currency');
 await chooseCombo('meetingTimeZoneId',emp.timezone,'TimeZone');
 for(const field of ['genderChoiceId','statusChoiceId','employmentTypeChoiceId','sourceChoiceId']) {
   const choice=emp.choices?.[field];assert.ok(choice,`Missing Employee ${field} fixture`);await chooseChoice(field,choice.label,choice.groupId);
 }
 async function verifyManage(label, gridId) {
   const button=page.getByRole('button',{name:`Manage ${label}`,exact:true});
   const request=page.waitForRequest(r=>r.method()==='POST'&&r.url().includes('/grids/query')&&r.postDataJSON().GridId===gridId);
   await button.click();await request;
   const dialog=page.getByRole('dialog',{name:label,exact:true});await dialog.waitFor();
   await dialog.getByRole('button',{name:'Add',exact:true}).waitFor();
   await dialog.getByRole('button',{name:'Edit',exact:true}).waitFor();
   await dialog.getByRole('button',{name:'Delete',exact:true}).waitFor();
   await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await dialog.waitFor({state:'hidden'});
 }
 const stateFixture=await navigate('state');await chooseMaster('state-detail-countryId',stateFixture.country);await verifyManage('Country',1013);
 const cityFixture=await navigate('city');await chooseMaster('city-detail-stateId',cityFixture.state);await verifyManage('State',1014);
 const schemaStart=requests.length;
 const schemaFixture=await navigate('schema');
 await page.getByTestId('dropdown-options-schema-fixture').waitFor();
 await page.waitForFunction(() => document.querySelector('[data-testid="dropdown-options-schema-fixture"] output') !== null);
 await verifyManage('Department DRP',1011);
 await verifyManage('City',1015);
 await verifyManage('Role',1025);
 const custom=visibleField('override');await custom.waitFor();
 await page.getByRole('button',{name:'Browse Custom provider override',exact:true}).click();
 assert.equal(await custom.inputValue(),'Custom picker fixture');
 assert.ok(requests.slice(schemaStart).some(batch => {
   const keys=new Set(batch.sources.filter(source=>source.mode==='list').map(source=>source.sourceKey));
   return keys.has('Department') && keys.has('Role');
 }), 'Cold fixture did not batch its eligible Department and Role eager lists');
 const phoneFixture=await navigate('phone');assert.ok(phoneFixture.search?.trim().length>=2,'Phone fixture requires search text');await chooseCombo('employeeId',phoneFixture.employee,'PhoneOwner',phoneFixture.search);
 const userFixture=await navigate('user');await chooseLookup('roleId','Role',userFixture.role,1025);
 const documentFixture=await navigate('document');await chooseChoice('documentTypeChoiceId',documentFixture.choice,documentFixture.groupId);
 console.log('PASS actual read-only draft selection across authored standard entity and AppChoices forms. Mutating, fault, performance and security scenarios remain separate.');
}finally{await browser.close();}
