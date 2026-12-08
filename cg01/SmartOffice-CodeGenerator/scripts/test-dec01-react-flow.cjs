// Executable offline tests of the expanded module templates with explicit dependency doubles.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const path = require('node:path');
const root = 'docs/v2/evidence/p05-react/oracle/client/src/modules/departments';
function load(file, imports) {
  const source = fs.readFileSync(file,'utf8');
  const result = ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
  assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
  const module={exports:{}};
  new Function('require','module','exports',result.outputText)(name=>{assert(Object.hasOwn(imports,name),`${file}: ${name}`);return imports[name];},module,module.exports);
  return module.exports;
}
(async()=>{
  const calls=[]; const signal=new AbortController().signal;
  const record={id:42,name:'Operations',code:'OPS',cityName:null,category:null,isActive:true,rowVersion:'AQID'};
  let fail=false;
  const service=Object.fromEntries(['get','create','update','remove'].map(op=>[op,async(...args)=>{calls.push([op,...args]);if(fail)throw Error('conflict');return op==='remove'?{ok:true}:record;}]));
  const api=load(path.join(root,'data/department.api.ts'),{'../../../framework/data/api/crudApi':{createCrudApi:resource=>{assert.equal(resource,'/departments');return service;}}});
  const svc=load(path.join(root,'data/department.service.ts'),{'./department.api':api});
  assert.equal(svc.DepartmentService,service);
  let endpoints;
  const queries=load(path.join(root,'data/department.queries.ts'),{'../../../framework/data/api/crudSaveFailure':{crudQueryError:e=>({message:e.message})},'../../../../packages/grid-query-core/src/application-grid-ids.mjs':{APPLICATION_GRID_IDS:{departmentList:1011}},'../../../framework/data/api/appApi':{appApi:{injectEndpoints:config=>{endpoints=config.endpoints({query:x=>x,mutation:x=>x});return {endpoints:{getDepartment:{initiate:(...args)=>args}}};}}},'./department.service':svc});
  const changes={name:'Updated',rowVersion:'AQID'};
  assert.deepEqual(await endpoints.getDepartment.queryFn(42,{signal}),{data:record});
  assert.deepEqual(await endpoints.addDepartment.queryFn(record,{signal}),{data:record});
  assert.deepEqual(await endpoints.saveDepartment.queryFn({id:42,changes},{signal}),{data:record});
  assert.deepEqual(await endpoints.deleteDepartment.queryFn(42,{signal}),{data:{ok:true}});
  assert.deepEqual(calls,[['get',42,{signal}],['create',record,{signal}],['update',42,changes,{signal}],['remove',42,{signal}]]);
  const grid={type:'GridById',id:'1011'}, detail={type:'BusinessDetail',id:'department:42'};
  assert.deepEqual(endpoints.getDepartment.providesTags(record,null,42),[detail]);
  assert.deepEqual(endpoints.addDepartment.invalidatesTags(record),[grid]);
  assert.deepEqual(endpoints.saveDepartment.invalidatesTags(record,null,{id:42}),[grid,detail]);
  assert.deepEqual(endpoints.deleteDepartment.invalidatesTags({ok:true},null,42),[grid,detail]);
  fail=true;assert.deepEqual(await endpoints.saveDepartment.queryFn({id:42,changes},{signal}),{error:{message:'conflict'}});
  assert.deepEqual(endpoints.saveDepartment.invalidatesTags(undefined,{}, {id:42}),[]);
  let unsubscribed=0; let reject=false;
  const route=load(path.join(root,'data/department.route.ts'),{'./department.queries':queries});
  const environment={store:{dispatch:args=>{assert.deepEqual(args,[42,{subscribe:false}]);return {unwrap:async()=>{if(reject)throw Error('load failed');},unsubscribe:()=>unsubscribed++};}}};
  await route.departmentRecords.ensure(environment,'42');reject=true;await assert.rejects(()=>route.departmentRecords.ensure(environment,'42'),/load failed/);assert.equal(unsubscribed,2);
  // Pending confirmation is protected before await; reject/cancel and partial-delete cleanup.
  let resolveConfirm, confirmations=0, removed=[], selected=['1','2'], refreshes=0, notifications=[]; let failId=null;
  const list=load(path.join(root,'hooks/useDepartmentListPage.ts'),{
    '../../../framework/feedback/appConfirmation':{confirmApp:()=>{confirmations++;return new Promise(r=>resolveConfirm=r);}},
    react:{useRef:v=>({current:v}),useState:v=>[v,()=>{}]},
    'my-bs-controls':{useBsMessages:()=>((_,fallback)=>fallback),useBsPageHeader:()=>{}},
    '../../../framework/pageFramework/grid/useAppPageGrid':{useAppPageGrid:()=>({notify:s=>notifications.push(s),gridRef:{current:{getSelectedRowIds:()=>selected,setSelectedRowIds:x=>selected=x,refresh:()=>refreshes++}}})},
    '../../../framework/runtime/applicationUi':{useWorkspaceCommands:()=>({navigateWithinWorkspace:(...args)=>calls.push(args)})},
    '../ids':{DEPARTMENT_IDS:{department:1100,departmentList:1101,departmentDetail:1102}},
    '../data/department.queries':{useDeleteDepartmentMutation:()=>[id=>({unwrap:async()=>{if(id===failId)throw {error:'blocked'};removed.push(id);}})]}
  }).useDepartmentListPage();
  const first=list.deleteRows(['1']);assert.equal(await list.deleteRows(['2']),false);assert.equal(confirmations,1);resolveConfirm(false);assert.equal(await first,false);assert.deepEqual(removed,[]);
  const second=list.deleteRows(['1']);resolveConfirm(true);assert.equal(await second,true);assert.deepEqual(removed,[1]);assert.deepEqual(selected,['2']);assert.equal(refreshes,1);
  selected=['1','2'];failId=2;assert.equal(await list.deleteRows(['1','2'],true),false);assert.deepEqual(selected,['2']);assert.equal(refreshes,2);assert.deepEqual(notifications,['blocked']);
  failId=null;assert.equal(await list.deleteRows(['2'],true),true);assert.deepEqual(selected,[]);
  list.open('42');list.startAdd();assert.deepEqual(calls.slice(-2),[[1100,1102,'42'],[1100,1102,null]]);
  // Real detail hook code: original concurrency token, error conversion and retry.
  let updateCalls=[], updateFails=false, messages=[];
  const hooks=load(path.join(root,'hooks/useDepartmentDetailPage.ts'),{
    '../../../framework/data/api/apiFailure':{failureMessage:e=>e.message},'../../../framework/data/api/crudSaveFailure':{getCrudSaveFailure:(e,m)=>({ok:false,message:m})},react:{useRef:v=>({current:v}),useState:v=>[v,m=>messages.push(m)]},
    'my-bs-controls':{},'../../../framework/runtime/applicationUi':{},'../ids':{DEPARTMENT_IDS:{}},'../config/department.schema':{DEPARTMENT_FORM_FIELDS:[]},'../model/DepartmentModel':{emptyDepartment:()=>({})},
    '../data/department.queries':{useSaveDepartmentMutation:()=>[v=>({unwrap:async()=>{updateCalls.push(v);if(updateFails)throw Error('stale record');return record;}})]}
  });
  const session=hooks.useDepartmentEditSession(record);const next={...record,name:'Next',rowVersion:'NEW'};
  assert.deepEqual(await session.commit.persist(next),{ok:true,value:record});assert.equal(updateCalls[0].changes.rowVersion,'AQID');assert.equal(updateCalls[0].changes.name,'Next');assert(!('id' in updateCalls[0].changes));
  updateFails=true;assert.deepEqual(await session.commit.persist(next),{ok:false,message:'stale record'});assert.deepEqual(messages,['Saved successfully','stale record']);
  const module=load(path.join(root,'module.ts'),{'../../framework/pageFramework/toolbar/toolbarDefaults':{crudListToolbarActions:['ListActions'],crudDetailToolbarActions:['DetailActions']},'../../../packages/grid-query-core/src/application-grid-ids.mjs':{APPLICATION_GRID_IDS:{departmentList:1011}},'./ids':{DEPARTMENT_IDS:{department:1100,departmentList:1101,departmentDetail:1102}}}).departmentModule;
  assert.deepEqual(module.children.map(c=>[c.id,c.toolbarActionIds]),[[1101,['ListActions']],[1102,['DetailActions']]]);assert.equal(module.children[0].topSearch.gridId,1011);assert.deepEqual(module.children[0].topSearch.searchFields,[83802]);
  console.log('PASS: generated-template API/service, four query/mutation paths and invalidation, route unsubscribe, List concurrency/cancel/partial failure, Detail RowVersion/error conversion, module registration. Mock dependencies; no native API or React mount.');
})().catch(e=>{console.error(e);process.exitCode=1;});
