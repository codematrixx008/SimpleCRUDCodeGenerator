const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const read=p=>readFileSync(resolve(__dirname,'../..',p),'utf8');
test('AC01: numeric AppColumns foreign key, metadata export, and fresh seed',()=>{
 const ddl=read('database/Tables/020_AppColumns.sql');
 assert.match(ddl,/ChoiceGroupId\s+INT\s+NULL REFERENCES dbo.AppChoicesGroups\(Id\)/);
 assert.doesNotMatch(ddl,/\bChoiceGroup\s+NVARCHAR/i);
 const seed=read('database/SeedData/027_AppColumnMetadata.sql');
 for(const [column,id] of [[83730,1],[83731,2],[83732,3],[83733,4],[84303,5]]) assert.match(seed,new RegExp(`\\(\\d+,${column},[^\\n]*,${id},N'id',N'manage.appChoices'`));
 assert.match(read('database/StoredProcedures/USP_AppColumnMetadata_Get.sql'),/m.ChoiceGroupId/);
});
test('AC01: group lookup, usage and mutation API use integer group identity',()=>{
 const repo=read('server/ptsOffice.Api/Modules/AppChoices/Data/AppChoiceRepository.cs');
 assert.match(repo,/ListAsync\(int\? groupId/);assert.match(repo,/UsageAsync\(int\? groupId/);
 assert.match(repo,/WHERE c.GroupId = @GroupId/);assert.doesNotMatch(repo,/g.GroupKey = @/);
 assert.match(read('server/ptsOffice.Api/Modules/AppChoices/Models/Requests/AppChoiceOptionsRequest.cs'),/int GroupId/);
 assert.match(read('database/StoredProcedures/USP_AppChoice_IsUsed.sql'),/@GroupId INT/);
});
test('AC01: stable group identity constants agree in C#, TS and fresh seeds',()=>{
 const cs=read('server/ptsOffice.Api/Modules/AppChoices/Models/AppChoiceGroupIds.cs');
 const ts=read('client/src/framework/dropdowns/choices/appChoiceGroupIds.ts');
 const seed=read('database/SeedData/002_AppChoices.sql')+read('database/SeedData/006_DocumentsNotesMetadata.sql');
 for(const [name,key,id] of [['EmployeeGender','employee-gender',1],['EmployeeStatus','employee-status',2],['EmployeeEmploymentType','employee-employment-type',3],['EmployeeSource','employee-source',4],['DocumentType','document-type',5]]) {
 assert.ok(cs.includes(`${name} = ${id};`));assert.ok(ts.includes(`${name[0].toLowerCase()+name.slice(1)}: ${id},`));assert.ok(seed.includes(`(${id},N'${key}'`)); }
});
test('AC01: numeric schema and popup contract; metadata referenced groups cannot be deleted',()=>{
 assert.match(read('client/packages/my-bs-controls/src/forms/SchemaFormDef.ts'),/ChoiceGroupId\?: number/);
 assert.match(read('client/src/framework/dropdowns/actions/OptionActionSession.ts'),/groupId: number/);
 assert.match(read('client/src/framework/dropdowns/choices/data/groupRefresh.ts'),/groupId: number/);
 assert.match(read('server/ptsOffice.Api/Modules/AppChoicesGroups/Data/AppChoiceGroupRepository.cs'),/AppColumns WHERE ChoiceGroupId = @Id/);
});
