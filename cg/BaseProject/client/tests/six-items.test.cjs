const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {buildSync}=require('esbuild');
const root=path.resolve(__dirname,'..');
function compiled(entry,externals=[],mocks={}){
 const source=buildSync({absWorkingDir:root,entryPoints:[entry],bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',loader:{'.css':'empty'},external:['react','react/jsx-runtime',...externals]}).outputFiles[0].text;
 const output={exports:{}};new Function('module','exports','require',source)(output,output.exports,name=>mocks[name]??require(name));return output.exports;
}
test('session timing validates UTC projections and uses monotonic elapsed time despite wall-clock skew',()=>{
 const {parseSessionStatus,remainingSessionSeconds}=compiled('src/app/auth/sessionStatus.ts');
 const s={serverUtc:'2026-11-23T10:00:00Z',expiresUtc:'2026-11-23T10:02:00Z',absoluteExpiresUtc:'2026-11-23T10:03:00Z',warningBeforeSeconds:60,refreshAfterSeconds:30,canExtend:true};
 assert.equal(parseSessionStatus(s),s);assert.equal(remainingSessionSeconds(s,1000,31000),90);assert.equal(remainingSessionSeconds(s,1000,999999),0);assert.equal(remainingSessionSeconds(s,1000,0),120);
 for(const change of [{serverUtc:'2026-11-23T10:00:00'},{expiresUtc:'2026-11-23T11:00:00Z'},{warningBeforeSeconds:0},{refreshAfterSeconds:301},{canExtend:'yes'}])assert.throws(()=>parseSessionStatus({...s,...change}));
});
test('browser titles deduplicate localized labels, strip controls and cap length',()=>{
 const {composeBrowserTitle}=compiled('src/framework/navigation/browserTitle.ts');
 assert.equal(composeBrowserTitle('Users','Details','Asha','BTS Office Employee'),'Users · Asha · Details — BTS Office Employee');
 assert.equal(composeBrowserTitle('भूमिकाएँ','सूची',undefined,'Office'),'भूमिकाएँ · सूची — Office');
 assert.equal(composeBrowserTitle('Users','Users',undefined,'Office'),'Users — Office');assert.ok(composeBrowserTitle('x'.repeat(500),'a','b','Office').length<=180);
 assert.ok(!composeBrowserTitle('Users\nA','Details',undefined,'Office').includes('\n'));
});
test('record lifecycle keeps ancestor/workspace identities separate and calculates deterministic close fallback',()=>{
 const module={id:1000,contextKey:'employeeId',children:[{id:1001,kind:'list'},{id:1002,kind:'details',allowsCreate:true},{id:1003,kind:'custom'}]};
 const mocks={'../registry/moduleRegistry':{parentById:()=>module},'../registry/pageResources':{pageIdentityScope:n=>JSON.stringify([n.workspace,n.parentId,n.childId,n.recordId,n.contextIds])},'../registry/moduleTypes':{moduleRequiredContexts:()=>['employeeId','ownerId']}};
 const x=compiled('src/framework/navigation/openRecordLifecycle.ts',Object.keys(mocks),mocks);
 const a={workspace:'employee',parentId:1000,childId:1003,recordId:'1',contextIds:{ownerId:'7'}},b={...a,recordId:'2'};
 assert.notEqual(x.openRecordKey(a),x.openRecordKey({...a,contextIds:{ownerId:'8'}}));assert.notEqual(x.openRecordKey(a),x.openRecordKey({...a,workspace:'other'}));
 assert.equal(x.openRecordScopes(a).size,3);assert.equal(x.detailLocation(a).childId,1002);
 assert.deepEqual(x.closeFallback([a,b],new Set([x.openRecordKey(a)]),a),b);
 assert.equal(x.closeFallback([a,b],new Set([x.openRecordKey(b)]),a),null);
 assert.equal(x.closeFallback([a,b],new Set([x.openRecordKey(a),x.openRecordKey(b)]),a).recordId,null);
});
test('page registry coalesces loads, stays lazy and retries a rejected wrapper without evicting successful pages',async()=>{
 const {createBsPageRegistry}=compiled('packages/my-bs-controls/src/page-framework/registry/BsPageRegistry.ts');
 let calls=0,reject=true;const page={id:1001,label:'List',componentId:'List',kind:'list',load:async()=>{calls++;await Promise.resolve();if(reject)throw Error('offline');return {default:()=>null};}};
 const registry=createBsPageRegistry([{id:1000,label:'Employee',defaultChildId:1001,children:[page]}]);
 assert.equal(calls,0);const p=registry.preload('List'),q=registry.preload('List');await Promise.allSettled([p,q]);assert.equal(calls,1);
 reject=false;const loaded=await registry.preload('List');assert.equal(calls,2);assert.equal(await registry.preload('List'),loaded);assert.equal(calls,2);
});
test('real error boundary Retry mounts a fresh lazy wrapper and preserves surrounding content',async()=>{
 const React=require('react'),{createRoot}=require('react-dom/client'),{JSDOM}=require('jsdom');
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;global.IS_REACT_ACT_ENVIRONMENT=true;
 const {BsErrorBoundary}=compiled('packages/my-bs-controls/src/page-framework/reliability/BsErrorBoundary.tsx');
 let count=0;const load=async()=>{count++;if(count===1)throw Error('chunk failed');return {default:()=>React.createElement('p',null,'Loaded leaf')};};
 const pageRegistry=compiled('src/framework/registry/pageRegistry.ts',['my-bs-controls','./moduleRegistry'],{'my-bs-controls':{createBsPageRegistry:compiled('packages/my-bs-controls/src/page-framework/registry/BsPageRegistry.ts').createBsPageRegistry},'./moduleRegistry':{registeredModules:[{id:1000,label:'Employee',defaultChildId:1001,children:[{id:1001,label:'List',componentId:'Leaf',kind:'list',load}]}]}});
 function Host(){const [,set]=React.useState(0),Leaf=pageRegistry.getEntityPage('Leaf');return React.createElement('section',null,React.createElement('h1',null,'Workspace stays'),React.createElement(BsErrorBoundary,{scopeKey:'record1',onRetry:()=>{pageRegistry.invalidateEntityPage('Leaf');set(x=>x+1);}},React.createElement(React.Suspense,{fallback:'Loading'},React.createElement(Leaf))));}
 const mount=createRoot(document.getElementById('root')),old=console.error;console.error=()=>{};
 try{await React.act(async()=>{mount.render(React.createElement(Host));await new Promise(r=>setTimeout(r,20));});assert.match(document.body.textContent,/Retry/);
 await React.act(async()=>{document.querySelector('button').click();await new Promise(r=>setTimeout(r,20));});assert.match(document.body.textContent,/Loaded leaf/);assert.match(document.body.textContent,/Workspace stays/);assert.equal(count,2);
 }finally{await React.act(async()=>mount.unmount());console.error=old;dom.window.close();}
});
test('close preflight blocks an independent dirty child before prompting/saving/removing records',async()=>{
 const React=require('react'),{createRoot}=require('react-dom/client'),{JSDOM}=require('jsdom');const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;global.MutationObserver=dom.window.MutationObserver;global.IS_REACT_ACT_ENVIRONMENT=true;
 let api,removed=0,saves=0,ends=0;const main={isDirty:()=>false,save:async()=>{saves++;return true;}},child={isDirty:()=>true};
 const current={workspace:'employee',parentId:1000,childId:1002,recordId:'1'};
 const runtime={pendingPages:{get:()=>main,getPending:()=>[child,main]},retainedDrafts:new Map()};
 const externals=['my-bs-controls','../state/hooks','../userContext/accountSession','../registry/moduleRegistry','../registry/pageResources','./router/appRouteMapping','./openRecordLifecycle'];
 const hook=compiled('src/framework/navigation/useCloseOpenRecords.ts',externals,{'my-bs-controls':{useBsMessages:()=>((k,f)=>f),useBsPageRuntime:()=>runtime},'../state/hooks':{useAppStore:()=>({getState:()=>({dataContext:{scopeKey:'test'}})}),useAppSelector:fn=>fn({dataContext:{scopeKey:'test'}})},'../userContext/accountSession':{getAccountSessionRevision:()=>1},'../registry/moduleRegistry':{parentById:()=>({label:'Employee'})},'../registry/pageResources':{pageIdentityScope:()=> 'scope'},'./router/appRouteMapping':{buildAppUrl:()=>'/app'},'./openRecordLifecycle':{openRecordKey:x=>x.recordId,openRecordScopes:()=>new Set(['scope']),detailLocation:x=>x,closeFallback:()=>null}});
 function Host(){api=hook.useCloseOpenRecords({app:{urlNavigation:{beginClose:()=>true,endClose:()=>ends++}},validated:true,items:[current],current,remove:()=>removed++});return React.createElement('p',null,api.message);}
 const mount=createRoot(document.getElementById('root'));try{await React.act(async()=>mount.render(React.createElement(Host)));await React.act(async()=>api.requestClose(new Set(['1'])));assert.match(document.body.textContent,/section editor/);assert.equal(removed,0);assert.equal(saves,0);assert.equal(api.choices,null);assert.equal(api.busy,false);assert.equal(ends,1);child.isDirty=()=>false;main.isDirty=()=>true;let first;await React.act(async()=>{first=api.requestClose(new Set(['1']));});assert.equal(api.choices.length,1);await React.act(async()=>api.requestClose(new Set(['1'])));assert.equal(api.choices.length,1);await React.act(async()=>{api.resolve(null);await first;});assert.equal(removed,0);assert.equal(saves,0);assert.equal(ends,2);}finally{await React.act(async()=>mount.unmount());dom.window.close();}
});
test('timing hints are same-origin and cannot cross an account revision',async()=>{
 const {JSDOM}=require('jsdom'),dom=new JSDOM('',{url:'http://localhost'});const originalFetch=global.fetch,originalCustomEvent=global.CustomEvent;global.window=dom.window;global.CustomEvent=dom.window.CustomEvent;
 const session=compiled('src/framework/userContext/accountSession.ts');let observed=0;window.addEventListener(session.SESSION_TIMING_EVENT,()=>observed++);session.setAccountUserId(1);
 const reply=()=>new Response('{}',{status:200,headers:{'X-PTS-Session-Expires':'2026-11-23T10:02:00Z','X-PTS-Session-Absolute':'2026-11-23T10:03:00Z','X-PTS-Session-Server':'2026-11-23T10:00:00Z'}});
 try{global.fetch=async()=>reply();await session.accountFetch('/api/probe');assert.equal(observed,1);await session.accountFetch('http://external.invalid/api/probe');assert.equal(observed,1);let resolve;global.fetch=()=>new Promise(done=>resolve=done);const pending=session.accountFetch('/api/probe');session.setAccountUserId(2);resolve(reply());await pending;assert.equal(observed,1);}finally{global.fetch=originalFetch;global.CustomEvent=originalCustomEvent;dom.window.close();}
});
