// Source contracts and real isolated TypeScript helper execution. No database or server assumed.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const root=path.resolve(__dirname,'../..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const api='server/ptsOffice.Api/';
const ui='client/src/';
function load(name, imports={}) {
  const source=read(name);
  const js=ts.transpileModule(source,{fileName:name,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function('require','module','exports',js)(id=>{for(const [suffix,value] of Object.entries(imports))if(id.endsWith(suffix))return value;throw Error('Unexpected import '+id);},mod,mod.exports);
  return mod.exports;
}
const section=load(ui+'framework/sections/ownedSection.types.ts');
test('actual owner helper distinguishes equal IDs under different entity types',()=>{
  assert.notEqual(section.ownedSectionKey({entityTypeId:102,entityId:'1'}),section.ownedSectionKey({entityTypeId:990001,entityId:'1'}));
  assert.notEqual(section.ownedSectionKey({entityTypeId:990001,entityId:'A-1'}),section.ownedSectionKey({entityTypeId:990001,entityId:'a-1'}));
  assert.deepEqual(Object.fromEntries(new URLSearchParams(section.ownerQuery({entityTypeId:990001,entityId:'A & 1'}))),{entityTypeId:'990001',entityId:'A & 1'});
});
const calls=[];
const service=Object.fromEntries(['get','create','update','remove'].map(method=>[method,async (...args)=>{calls.push([method,...args]);return {ok:true};}]));
const address=load(ui+'modules/addresses/data/address.queries.ts',{
 'crudSaveFailure':{crudQueryError:e=>e},'application-grid-ids.mjs':{APPLICATION_GRID_IDS:{addressList:1004,ownerAddresses:1006}},
 'appApi':{appApi:{injectEndpoints:({endpoints})=>endpoints({query:x=>x,mutation:x=>x})}},'address.service':{AddressService:service}
});
test('actual Address CRUD transport preserves full owner identity and immutable field payload',async()=>{
  const owner={entityTypeId:990001,entityId:'A & 1'};
  const expected={'X-PTS-Owner-Type':'990001','X-PTS-Owner-Id':'A%20%26%201'};
  assert.deepEqual(address.addressOwnerHeaders(owner),expected);
  assert.equal(address.addressOwnerHeaders(),undefined);
  const body={...owner,addressType:'Home',completeAddress:'fixture',map:false};
  await address.addressApi.addAddress.queryFn({values:body,owner},{});
  await address.addressApi.saveAddress.queryFn({id:8,changes:{map:false},owner},{});
  await address.addressApi.deleteAddress.queryFn({id:8,owner},{});
  assert.deepEqual(calls.map(c=>c.at(-1).headers),[expected,expected,expected]);
  assert.deepEqual(calls[0][1],body);
  assert.deepEqual(calls[1][2],{map:false});
  await address.addressApi.addAddress.queryFn(body,{});
  assert.equal(calls.at(-1).at(-1).headers,undefined);
});
test('Phone remains direct and separate from polymorphic owner paths',()=>{
  const table=read('database/Tables/Phones.sql');
  assert.match(table,/FK_Phones_Employee REFERENCES dbo\.Employee\(EmployeeId\)/);
  assert.doesNotMatch(table,/entityTypeId|entityId/i);
  assert.match(read(api+'Modules/PhoneNumbers/Controllers/PhoneNumbersController.cs'),/X-PTS-Employee-Owner/);
  assert.match(read(ui+'modules/phoneNumbers/sections/PhoneNumbersSection.tsx'),/employeePhones, \{ employee: employeeId \}/);
});
test('registration is static, active and excludes unregistered types',()=>{
  const view=read('database/Views/RelatedEntityOwners.sql');
  assert.match(view,/t\.entityTypeCode=N'EMP' AND t\.isActive=1/);
  assert.match(view,/LEFT JOIN dbo\.Employee/);
  assert.match(view,/Latin1_General_100_BIN2/);
  assert.doesNotMatch(view,/TEST_OWNER|sp_executesql/);
  const access=read(api+'Infrastructure/RelatedRecords/EntityOwnerAccess.cs');
  assert.match(access,/RelatedEntityOwners/);
  assert.doesNotMatch(access,/dbo\.Employee|pts_employee_id/);
  assert.match(access,/false, grant\?\.GetValue<bool\?>\("Write"\) \?\? false/);
  assert.match(read(api+'Modules/Employees/Infrastructure/EmployeeOwnerAccessPolicy.cs'),/pts_employee_id/);
  assert.match(read(api+'Program.cs'),/AddScoped<IEntityOwnerAccessPolicy, EmployeeOwnerAccessPolicy>/);
});
test('Address header pair validation, server directory policy and filtered list/export share source',()=>{
  const controller=read(api+'Modules/Addresses/Controllers/AddressesController.cs');
  assert.match(controller,/command\.EntityTypeId != key\.EntityTypeId \|\| command\.EntityId != key\.EntityId/);
  assert.match(controller,/record\.EntityTypeId != key\.EntityTypeId \|\| record\.EntityId != key\.EntityId/);
  assert.match(controller,/legacy \|\| !hasType \|\| !hasId/);
  assert.equal((controller.match(/await RequireListOwner\(/g)||[]).length,3);
  assert.match(read(api+'Infrastructure/RelatedRecords/RelatedListRepository.cs'),/o\.EntityTypeId=t\.entityTypeId AND o\.EntityId=t\.entityId AND o\.AddressDirectory=1/);
  assert.match(read(api+'Infrastructure/RelatedRecords/RelatedRecordRepository.cs'),/Owner cannot change/);
});
test('all polymorphic keys use case-sensitive canonical SQL storage',()=>{
  for(const file of ['Addresses.sql','048_Documents.sql','Notes.sql'])
    assert.match(read('database/Tables/'+file),/entityId\s+NVARCHAR\(64\)\s+COLLATE Latin1_General_100_BIN2/i);
});
test('GridId branches, query, distinct and export retain pair restrictions',()=>{
  const sql=read('database/StoredProcedures/001_USP_Grid_ExecuteCore.sql');
  assert.match(sql,/WHERE EntityTypeId=@EntityTypeId AND EntityId=@EmployeeId AND DATALENGTH/);
  assert.match(sql,/@GridId=1005 AND NOT EXISTS\(SELECT 1 FROM dbo\.Employee/);
  assert.match(sql,/@GridId<>1032 OR EntityTypeCode=N'EMP'/);
  assert.match(sql,/WHEN 1004 THEN N'[^\n]+AddressDirectory=1/);
  assert.match(sql,/SET @EmployeeId=@NotificationOwner/);
  const grids=read(api+'Modules/Grids/Controllers/GridController.cs');
  assert.equal((grids.match(/await RequireOwner\(input, cancellationToken\)/g)||[]).length,3);
  assert.match(read(api+'Modules/Exports/Controllers/ExportsController.cs'),/await owners\.RequireGrid\(User, input\.GridQuery, cancellationToken\)/);
});
test('Document and Note owner checks remain transactional and section contracts unchanged',()=>{
  for(const [file,min] of [['DocumentRepository.cs',3],['DocumentLifecycleRepository.cs',2]])
    assert.ok((read(api+'Modules/Documents/Data/'+file).match(/EntityOwnerAccess\.VerifyOwner\(db, tx, owner, ct\)/g)||[]).length>=min);
  assert.ok((read(api+'Modules/Notes/Data/NoteRepository.cs').match(/UseTransactionAsync\(\(db, tx, commandToken\) => EntityOwnerAccess\.VerifyOwner\(db, tx, owner, commandToken\)/g)||[]).length>=2);
  assert.match(read(ui+'modules/documents/sections/DocumentsSection.tsx'),/DocumentsSection\(props: OwnedSectionPlacement\)/);
  assert.match(read(ui+'modules/notes/sections/NotesSection.tsx'),/NotesSection\(props: OwnedSectionPlacement\)/);
  assert.match(read(ui+'modules/addresses/sections/PostalAddressesSection.tsx'),/typeInfo\.code !== entityTypeCode/);
});
test('Fresh combined build includes owner view before grid procedures and no test types',()=>{
  const sql=read('database/Utilities/Combined_Setup.sql');
  assert.ok(sql.indexOf('-- Source: Views/RelatedEntityOwners.sql')>0);
  assert.ok(sql.indexOf('-- Source: Views/RelatedEntityOwners.sql')<sql.indexOf('-- Source: StoredProcedures/001_USP_Grid_ExecuteCore.sql'));
  assert.match(sql,/Missing view: RelatedEntityOwners/);
  assert.doesNotMatch(sql,/TEST_OWNER|RelatedOwnerTestFixture/);
});
