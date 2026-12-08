// Run only against a disposable DB made by prepare-related-owner-fixture.mjs.
// Requires demo EMP-001 and EMP-002 and explicit TEST_OWNER grants; see docs.
const assert=require('node:assert/strict');
const {client}=require('./account-test.cjs');
const {randomUUID}=require('node:crypto');
const query=o=>'?'+new URLSearchParams(o);
const headers=o=>({'X-PTS-Owner-Type':String(o.entityTypeId),'X-PTS-Owner-Id':encodeURIComponent(o.entityId)});
const write=(method,body,extra={})=>({method,body,...extra});
async function expect(c,status,path,options){const r=await c.request(path,options);assert.equal(r.status,status,`${path}: ${JSON.stringify(r.value)}`);return r.value;}
const form=(owner,title)=>{const data=new FormData();for(const [k,v] of Object.entries({...owner,title}))data.set(k,String(v));data.set('file',new Blob(['%PDF-1.7\nReusable owner fixture'],{type:'application/pdf'}),'fixture.pdf');return data;};
async function main(){
  assert.equal(process.env.PTS_RELATED_OWNER_TEST_ONLY,'1','Explicitly confirm disposable test database.');
  const editor=client(),other=client();
  assert.equal((await editor.login('EMP-001')).status,200);
  assert.equal((await other.login('EMP-002')).status,200);
  const employee={entityTypeId:102,entityId:'1'}, generic={entityTypeId:990001,entityId:'1'};
  const types=await expect(editor,200,'/entity-types');
  assert.ok(types.some(t=>t.entityTypeId===generic.entityTypeId&&t.entityTypeCode==='TEST_OWNER'),'Test fixture missing. Stop.');
  assert.equal((await expect(editor,200,'/entity-types/990001/owners')).length,3);
  await expect(editor,422,'/entity-types/990002/owners');
  const suffix=randomUUID().slice(0,8);
  const ea=await expect(editor,201,'/addresses',write('POST',{...employee,addressType:'Home',completeAddress:'EMP '+suffix,map:false},{headers:headers(employee)}));
  const ga=await expect(editor,201,'/addresses',write('POST',{...generic,addressType:'Home',completeAddress:'GEN '+suffix,map:false},{headers:headers(generic)}));
  await expect(editor,404,`/addresses/${ea.addressId}`,{headers:headers(generic)});
  await expect(editor,404,`/addresses/${ea.addressId}`,write('PATCH',{map:true},{headers:headers(generic)}));
  await expect(editor,404,`/addresses/${ga.addressId}`,{headers:headers(employee)});
  await expect(editor,400,`/addresses/${ga.addressId}`,{headers:{'X-PTS-Owner-Type':'990001'}});
  await expect(editor,404,'/addresses',write('POST',{...generic,addressType:'Home',completeAddress:'mismatch',map:false},{headers:headers(employee)}));
  await expect(editor,422,`/addresses/${ga.addressId}`,write('PATCH',{entityTypeId:102},{headers:headers(generic)}));
  await expect(editor,200,`/addresses/${ga.addressId}`,write('PATCH',{map:true},{headers:headers(generic)}));
  const addresses=await expect(editor,200,'/addresses'+query({...generic,page:0,pageSize:100}));
  assert.ok(addresses.rows.some(r=>r.addressId===ga.addressId));assert.ok(addresses.rows.every(r=>r.entityTypeId===990001&&r.entityId==='1'));
  await expect(editor,200,'/addresses/distinct'+query({...generic,columnId:'completeAddress'}));
  const csv=await expect(editor,200,'/addresses/export',write('POST',{...generic,format:'csv',selectedIds:[ea.addressId,ga.addressId]}));
  assert.ok(csv.content.includes('GEN '+suffix));assert.ok(!csv.content.includes('EMP '+suffix));
  const upper={entityTypeId:990001,entityId:'A-1'}, lower={entityTypeId:990001,entityId:'a-1'};
  const upperAddress=await expect(editor,201,'/addresses',write('POST',{...upper,addressType:'Home',completeAddress:'Case '+suffix,map:false},{headers:headers(upper)}));
  await expect(editor,404,`/addresses/${upperAddress.addressId}`,{headers:headers(lower)});
  const lowerRows=await expect(editor,200,'/addresses'+query({...lower,page:0,pageSize:100}));
  assert.ok(lowerRows.rows.every(r=>r.addressId!==upperAddress.addressId));
  const own=await expect(editor,200,'/documents/owner-access'+query(generic));assert.equal(own.canWrite,true);
  await expect(other,403,'/documents/owner-access'+query(generic));
  const nd=await expect(editor,201,'/notes',write('POST',{...generic,subject:'GEN '+suffix,noteHtml:'<p>Generic note</p>'}));
  const ed=await expect(editor,201,'/notes',write('POST',{...employee,subject:'EMP '+suffix,noteHtml:'<p>Employee note</p>'}));
  await expect(editor,404,`/notes/${ed.noteId}`+query(generic));
  await expect(other,403,`/notes/${nd.noteId}`+query(generic));
  await expect(editor,200,`/notes/${nd.noteId}`+query(generic),write('PATCH',{subject:'Updated '+suffix,rowVersion:nd.rowVersion}));
  const doc=await expect(editor,201,'/documents',write('POST',form(generic,'GEN '+suffix)));
  await expect(editor,404,`/documents/${doc.documentId}`+query(employee));
  await expect(other,403,`/documents/${doc.documentId}/content`+query(generic));
  await expect(editor,200,`/documents/${doc.documentId}/content`+query(generic));
  for(const [GridId,ColumnId] of [[1006,83304],[1019,84302],[1020,84402],[1030,85506],[1031,84302]]){
    const q={GridId,ContextIds:generic,PageSize:100,PageNumber:1,IncludeSchema:true};
    await expect(editor,200,'/grids/query',write('POST',q));
    await expect(editor,200,'/grids/distinct-values',write('POST',{...q,ColumnId}));
    if(GridId!==1030 && GridId!==1031) await expect(editor,200,'/grids/export',write('POST',{...q,Format:'csv'}));
    await expect(editor,400,'/grids/query',write('POST',{...q,ContextIds:{entityId:'1'}}));
    if(GridId!==1006) await expect(other,403,'/grids/query',write('POST',q));
  }
  const lifecycle=await expect(editor,200,`/documents/${doc.documentId}/lifecycle`+query(generic));
  const deleted=await expect(editor,200,`/documents/${doc.documentId}/lifecycle/delete`+query(generic),write('POST',{rowVersion:lifecycle.rowVersion,operationId:randomUUID()}));
  assert.equal(deleted.isDeleted,true);
  const restored=await expect(editor,200,`/documents/${doc.documentId}/lifecycle/restore`+query(generic),write('POST',{rowVersion:deleted.rowVersion,operationId:randomUUID()}));
  assert.equal(restored.isDeleted,false);
  await expect(editor,400,'/grids/query',write('POST',{GridId:1032,ContextIds:generic,PageSize:10,PageNumber:1}));
  await expect(editor,200,`/addresses/${ga.addressId}`,write('DELETE',undefined,{headers:headers(generic)}));
  console.log('PASS isolated second owner API fixture. Discard the test database after the suite.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
