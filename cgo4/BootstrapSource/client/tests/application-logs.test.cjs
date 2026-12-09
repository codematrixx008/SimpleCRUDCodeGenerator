const assert = require('node:assert/strict');
const {test} = require('node:test');
const path = require('node:path');
const {build} = require('esbuild');
const {JSDOM} = require('jsdom');
const React = require('react');
const {createRoot} = require('react-dom/client');
const {Simulate} = require('react-dom/test-utils');
(async () => {
const root = path.resolve(__dirname,'..');
// Stub only host navigation/heading/Redux ports. Grid, controls, hooks and HTTP adapter remain real.
const compiled = (await build({absWorkingDir:root,stdin:{contents:[
 "export {default as Detail} from './src/modules/applicationLogs/pages/ApplicationLogsDetail';",
 "export * from './src/modules/applicationLogs/data/applicationLog.service';",
 "export {formatLogContext} from './src/modules/applicationLogs/sections/LogExceptionSection';",
 "export {LogInformationSection} from './src/modules/applicationLogs/sections/LogInformationSection';",
 "export {RelatedApiRequestSection} from './src/modules/applicationLogs/sections/RelatedApiRequestSection';",
 "import './src/app/config/initializeFramework';",
 "export {resolveAppRoute} from './src/framework/navigation/router/resolveAppRoute';",
 "export {createAppStore} from './src/framework/state/store';",
 "export {initialAppNavigation} from './src/framework/navigation/appNavigation';",
 "export {setAccountUserId} from './src/framework/userContext/accountSession';",
].join('\n'),resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',
 external:['react','react-dom','react-dom/client','react/jsx-runtime'],loader:{'.css':'empty'},
 define:{'import.meta.env':'{}'},
 plugins:[{name:'host-ports',setup(build){
   build.onResolve({filter:/^my-bs-controls$/},()=>({path:'controls-shim',namespace:'log-test'}));
   build.onResolve({filter:/framework\/runtime\/applicationUi$/},()=>({path:'navigation',namespace:'log-test'}));
   build.onResolve({filter:/framework\/runtime\/FrameworkServicesProvider$/},()=>({path:'services',namespace:'log-test'}));
   build.onResolve({filter:/framework\/state\/hooks$/},()=>({path:'redux',namespace:'log-test'}));
   build.onLoad({filter:/.*/,namespace:'log-test'},args=>({loader:'ts',resolveDir:root,contents:
     args.path==='controls-shim' ? `export * from ${JSON.stringify(path.join(root,'packages/my-bs-controls/src/index.ts'))}; export function useBsPageHeader(){}; export function useBsPageActions(){}; export function BsModuleDetailPage({children}){return children;}; export function useBsPageContext(){return {recordId:globalThis.__logRecordId,scopeKey:'logs'};}`:
     args.path==='navigation' ? 'export function useWorkspaceCommands(){return {navigateWithinWorkspace:globalThis.__logNavigate};}':
     args.path==='services' ? 'export function useAppServices(){return {onGridStateChange(){}};}':
     "export function useAppDispatch(){throw Error('Unexpected host dispatch');} export function useAppStore(){throw Error('Unexpected host store');} export function useAppSelector(select){return select({preferences:{dateTime:{timeZone:'UTC'}}});}"
   }));
 }}],
})).outputFiles[0].text;
const bundle={exports:{}};new Function('module','exports','require',compiled)(bundle,bundle.exports,require);
const {Detail,LogInformationSection,RelatedApiRequestSection,applicationLogService,defaultLogFilters,validateLogFilters,formatLogContext,setAccountUserId,resolveAppRoute,createAppStore,initialAppNavigation}=bundle.exports;

test('query defaults and bounds reject invalid ranges and identifiers',()=>{
 const filters=defaultLogFilters();assert.equal(Date.parse(filters.toUtc)-Date.parse(filters.fromUtc),86400000);
 assert.ok(validateLogFilters(filters));assert.ok(!validateLogFilters({...filters,fromUtc:'bad'}));
 assert.ok(!validateLogFilters({...filters,fromUtc:new Date(Date.parse(filters.toUtc)-32*86400000).toISOString()}));
 assert.ok(!validateLogFilters({...filters,userId:'-1'}));assert.ok(!validateLogFilters({...filters,statusCode:'99'}));
 assert.ok(!validateLogFilters({...filters,userId:'2147483648'}));
 assert.ok(validateLogFilters({...filters,userId:'2147483647'}));
});
test('invalid saved context remains plain text; valid JSON is formatted',()=>{
 assert.equal(formatLogContext('<script>doSomething()</script>'),'<script>doSomething()</script>');
 assert.match(formatLogContext('{"name":"<literal>"}'),/\n  "name"/);assert.equal(formatLogContext(null),'—');
});

function domSetup(){
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});
 for(const name of ['window','document','HTMLElement','HTMLInputElement','Element','Node','Event','MouseEvent','KeyboardEvent','MutationObserver','localStorage','getComputedStyle']) global[name]=dom.window[name];
 global.navigator=dom.window.navigator;global.IS_REACT_ACT_ENVIRONMENT=true;
 global.requestAnimationFrame=callback=>setTimeout(callback,1);global.cancelAnimationFrame=clearTimeout;
 window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
 Element.prototype.scrollIntoView=function(){};
 Element.prototype.scrollTo=function(){};
 global.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
 window.ResizeObserver=global.ResizeObserver;
 return dom;
}
const wait=()=>new Promise(resolve=>setTimeout(resolve,25));
async function settle(){for(let i=0;i<5;i++)await React.act(wait);}
function response(value,status=200){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});}

const columns=[{ColumnId:84501,ColumnHeader:'ID',DataType:'integer',ColumnOrder:0,IsHidden:true},
 {ColumnId:84506,ColumnHeader:'Message',DataType:'text',ColumnOrder:1,isLink:true,openTab:2002},
 {ColumnId:84504,ColumnHeader:'Event',DataType:'text',ColumnOrder:2,rendererKey:'logEvent'},
 {ColumnId:84505,ColumnHeader:'Level',DataType:'text',ColumnOrder:3,rendererKey:'logLevel'}];
const log={id:'9007199254740994',eventId:'fake-guid',createdUtc:'2026-11-21T10:00:00Z',application:'BTS Office Employee',eventKind:'Exception',logType:'Error',severity:'High',source:'Fixture.Save',module:'Fixture',requestId:'request-1',userId:1,message:'<img src=x onerror=alert(1)> literal message',exception:'FixtureException: stored stack',otherInfo:'{"value":"<script>"}',exceptionTruncated:false,contextTruncated:false,statusCode:null,outcome:null,durationMs:null,httpMethod:null,route:null};
function mockApi(){
 const calls=[];let generation=0;let rejected=false;
 global.fetch=async(input,init={})=>{
  const url=new URL(String(input),'http://localhost');calls.push({path:url.pathname,query:url.search,body:init.body?JSON.parse(init.body):undefined});
  if(url.pathname.endsWith('antiforgery'))return response({token:'csrf'});
  if(url.pathname==='/api/application-logs/context'){
   if(rejected)return response({error:'Access denied.',traceId:'ref-denied'},403);
   return response({token:'snapshot-'+(++generation),fromUtc:log.createdUtc,toUtc:new Date().toISOString(),expiresUtc:new Date(Date.now()+3600000).toISOString(),highWatermark:log.id});
  }
  if(url.pathname==='/api/application-logs/summary')return response({failedRequests:1,exceptionEvents:1,warnings:0,affectedUsers:1,uncorrelatedErrors:0});
  if(url.pathname.endsWith('/reference'))return response({id:log.id});
  if(url.pathname.startsWith('/api/application-logs/'))return response({log,relatedApiRequest:{...log,id:'12',eventKind:'ApiRequest',statusCode:500,httpMethod:'PATCH',route:'/api/employees/{id}',durationMs:3,outcome:'Failed'},relatedRequestCount:1,timelineToken:'timeline-1',partialTimeline:true,frontendReport:false});
  if(url.pathname==='/api/grids/chooser-metadata')return response({GridId:calls.at(-1).body.GridId,SchemaVersion:2,RowIdColumnId:84501,DefaultVisibleColumnIds:[84506,84504,84505],Tables:[{TableId:8450,TableName:'ApplicationLogs',TableLabel:'Logs',Columns:columns.map(c=>({...c,IsRowId:c.ColumnId===84501,Selectable:c.ColumnId!==84501,DefaultVisible:c.ColumnId!==84501}))}]});
  if(url.pathname.endsWith('/preferences'))return response({GridId:Number(url.pathname.split('/')[3]),UserId:1,Source:'default',SchemaVersion:2,Reconciled:false,OverrideVersion:null,Preference:{VisibleColumnIds:[84506,84504,84505],Widths:{}}});
  if(url.pathname==='/api/grids/query'){
   const b=JSON.parse(init.body),timeline=b.GridId===1022;
   return response({GridId:b.GridId,SchemaVersion:2,...(b.IncludeSchema?{Schema:{RowIdColumnId:84501,Columns:columns}}:{}),Data:{PageNumber:b.PageNumber,PageSize:b.PageSize,TotalCount:timeline?2:1,TotalPages:1,Rows:[{'84501':log.id,'84506':log.message,'84504':timeline?'ApiRequest':'Exception','84505':'Error'}]}});
  }
  throw Error('Unexpected mock request '+url.pathname);
 };
 return {calls,deny(){rejected=true;}};
}

test('detail renders exactly two read-only BS sections without a timeline request',async()=>{
 const dom=domSetup(),api=mockApi();setAccountUserId(1);global.__logRecordId=log.id;global.__logNavigate=()=>{};
 const reactRoot=createRoot(document.getElementById('root'));
 try{
  await React.act(async()=>reactRoot.render(React.createElement(Detail)));await settle();
  assert.deepEqual([...document.querySelectorAll('[data-section-id]')].map(x=>x.getAttribute('data-section-id')),['application-log-information','application-log-api-request']);
  assert.equal(document.querySelectorAll('[role="tab"]').length,0);
  assert.equal(document.querySelector('textarea[name="message"]').value,log.message);
  assert.equal(document.querySelector('textarea[name="exception"]').value,log.exception);
  assert.equal(document.querySelector('textarea[name="otherInfo"]').value,formatLogContext(log.otherInfo));
  assert.equal(document.querySelector('input[name="httpMethod"]').value,'PATCH');
  assert.equal(document.querySelector('input[name="route"]').value,'/api/employees/{id}');
  assert.ok([...document.querySelectorAll('input,textarea')].every(x=>x.readOnly));
  assert.equal(document.querySelectorAll('#root img,#root script').length,0);
  assert.doesNotMatch(document.body.textContent,/Database results only|See the timeline/);
  assert.ok(!api.calls.some(x=>x.body?.GridId===1022));
 }finally{await React.act(async()=>reactRoot.unmount());dom.window.close();}
});

test('missing related request displays read-only empty values without explanatory text',async()=>{
 const dom=domSetup();const reactRoot=createRoot(document.getElementById('root'));
 try {
  await React.act(async()=>reactRoot.render(React.createElement(RelatedApiRequestSection,{detail:{log,relatedApiRequest:null,relatedRequestCount:0}})));
  const fields=[...document.querySelectorAll('input')];
  assert.equal(fields.length,6);
  assert.ok(fields.every(x=>x.readOnly&&x.value==='—'));
  assert.doesNotMatch(document.body.textContent,/No matching request summary/);
 }finally{await React.act(async()=>reactRoot.unmount());dom.window.close();}
});

test('existing route resolver opens a selected log without a CRUD adapter or collection preload',async()=>{
 const dom=domSetup(),api=mockApi();setAccountUserId(1);
 try {
  const store=createAppStore();
  const result=await resolveAppRoute({kind:'tab',workspace:'application-logs',parentId:2000,childId:2002,recordId:log.id,contextIds:{}},
   {store,localData:()=>({modules:{}}),ensureCollection:async()=>{throw Error('Unexpected collection preload');},current:()=>initialAppNavigation(null)},new AbortController().signal);
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.ok(api.calls.some(x=>x.path.endsWith('/reference')));
  assert.ok(!api.calls.some(x=>x.path==='/api/application-logs/'+log.id));
 } finally {dom.window.close();}
});

test('late HTTP success from a retired account is rejected before display',async()=>{
 const dom=domSetup();setAccountUserId(1);let resolve;
 global.fetch=()=>new Promise(done=>{resolve=done});
 const pending=applicationLogService.detail('1',new AbortController().signal);
 setAccountUserId(2);resolve(response({log}));
 await assert.rejects(pending,error=>error.name==='AbortError');dom.window.close();
});

test('detail badges use neutral for unrecognized levels and non-success HTTP statuses',async()=>{
 const dom=domSetup();const reactRoot=createRoot(document.getElementById('root'));
 try {
  for(const [level,status,levelTone,httpTone] of [
    ['Debug',302,'neutral','neutral'],['FutureLevel',700,'neutral','neutral'],
    ['Information',202,'info','success'],['Warning',499,'warning','warning'],['Error',503,'danger','danger'],
  ]) {
   await React.act(async()=>reactRoot.render(React.createElement(React.Fragment,null,
    React.createElement(LogInformationSection,{log:{...log,logType:level}}),
    React.createElement(RelatedApiRequestSection,{detail:{log,relatedApiRequest:{...log,statusCode:status},relatedRequestCount:1}}))));
   const badges=[...document.querySelectorAll('.bs-status-indicator')];
   assert.ok(badges[0].classList.contains('bs-status-indicator-'+levelTone));
   assert.ok(badges[1].classList.contains('bs-status-indicator-'+httpTone));
  }
 } finally {await React.act(async()=>reactRoot.unmount());dom.window.close();}
});

test('detail failure has a visible reference and Retry recovers the actual section content',async()=>{
 const dom=domSetup();mockApi();setAccountUserId(1);global.__logRecordId=log.id;global.__logNavigate=()=>{};
 const normalFetch=global.fetch;let failed=false;
 global.fetch=async(input,init)=>{
  if(String(input).split('?')[0]==='/api/application-logs/'+log.id&&!failed){failed=true;return response({error:'Temporarily unavailable.',traceId:'fixture-503'},503);}
  return normalFetch(input,init);
 };
 const reactRoot=createRoot(document.getElementById('root'));
 try {
  await React.act(async()=>reactRoot.render(React.createElement(Detail)));await settle();
  assert.match(document.body.textContent,/fixture-503/);assert.ok(!document.body.textContent.includes('Fixture.Save'));
  await React.act(async()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='Retry').click());await settle();
  assert.match(document.body.textContent,/Related API Request/);assert.ok(!document.body.textContent.includes('fixture-503'));
 } finally {await React.act(async()=>reactRoot.unmount());dom.window.close();}
});

test('changing the selected log rejects a delayed previous detail without rendering the retired tabs',async()=>{
 const dom=domSetup();mockApi();setAccountUserId(1);global.__logRecordId='111';global.__logNavigate=()=>{};
 const normalFetch=global.fetch;let finishOld;
 global.fetch=async(input,init)=>{
  if(String(input)==='/api/application-logs/111')return new Promise(resolve=>{finishOld=()=>resolve(response({log:{...log,id:'111',message:'OLD DIAGNOSTIC'},relatedApiRequest:null,relatedRequestCount:0,timelineToken:'old-timeline'}));});
  return normalFetch(input,init);
 };
 const reactRoot=createRoot(document.getElementById('root'));
 try {
  await React.act(async()=>reactRoot.render(React.createElement(Detail)));await settle();
  global.__logRecordId=log.id;
  await React.act(async()=>reactRoot.render(React.createElement(Detail)));await settle();
  await React.act(async()=>finishOld());await settle();
  assert.match(document.querySelector('textarea[name="message"]').value,/literal message/);
  assert.doesNotMatch(document.querySelector('textarea[name="message"]').value,/OLD DIAGNOSTIC/);
  assert.ok(!document.querySelector('[data-section-id="application-log-timeline"]'));
 } finally {await React.act(async()=>reactRoot.unmount());dom.window.close();}
});

})().catch(error=>{console.error(error);process.exitCode=1;});
