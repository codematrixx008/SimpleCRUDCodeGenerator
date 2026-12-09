const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const jsx=(type,props)=>({type,props});
const stub=()=>null;
let state=[], effects=[], pending=[], cursor=0, timers=new Map(), timerId=0;
const react={
 useState(initial){const i=cursor++;if(!(i in state)) state[i]=typeof initial==='function'?initial():initial;return [state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}];},
 useRef(initial){const i=cursor++;return state[i]??={current:initial};},
 useMemo(fn,deps){const i=cursor++;if(!state[i]||deps.some((v,j)=>v!==state[i].deps[j]))state[i]={deps,value:fn()};return state[i].value;},
 useEffect(fn,deps){const i=cursor++;if(!effects[i]||deps.some((v,j)=>v!==effects[i].deps[j]))pending.push(()=>{effects[i]?.cleanup?.();effects[i]={deps,cleanup:fn()};});}
};
global.window={setTimeout(fn){timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);}};
const calls=[];
const base='SmartOffice-BaseProject-v1';
let active={workspaceId:'w',name:'Demo',rootPath:'D:\\Projects\\Demo',revision:7,mode:'New',targetContract:base};
const plan={planId:'p',workspaceId:'w',workspaceRevision:7,fingerprint:'reviewed',baseProjectVersion:'AR03',sourceRevision:'source',targetPath:active.rootPath,sourceRoot:'D:\\BootstrapSource\\AR03',fileCount:1870,totalBytes:8206864,targetExists:false,expiresUtc:'2099-01-01T00:00:00Z'};
const file={fileId:0,relativePath:'client/package.json',sha256:'hash',sizeBytes:10,contentKind:'Text'};
const binary={fileId:1,relativePath:'client/logo.png',sha256:'hash2',sizeBytes:12,contentKind:'Binary'};
const initial={operationId:'op',workspaceId:'w',state:'Copying',running:true,canCancel:true,totalFiles:1874,completedFiles:100,totalBytes:1,completedBytes:0,elapsedMs:100,copyMs:null,verifyMs:null,error:null,progressKnown:true};
let operation=null, ambiguous=false, refreshes=0, missingSource=false;
const api={active:async()=>{calls.push(['active']);return operation;},prepare:async()=>{calls.push(['prepare']);if(missingSource)throw Error('Configure Workspaces:BootstrapSourceRoot');return plan;},start:async(p,id)=>{calls.push(['start',p,id]);operation=initial;if(ambiguous)throw Error('connection lost');return operation;},status:async()=>{calls.push(['status']);return operation;},recover:async()=>{calls.push(['recover']);operation=initial;return operation;},cancel:async()=>{calls.push(['cancel']);operation={...initial,state:'Cancelled',running:false,canCancel:false};return operation;},files:async()=>{calls.push(['files']);return [file,binary];},content:async(p,i)=>{calls.push(['content',i]);return i===0?{file,content:'hello'}:{file:binary,content:null};},download:async()=>{calls.push(['zip']);return new Blob();},downloadFile:async(p,i)=>{calls.push(['file-download',i]);return new Blob();}};
const imports={'../api/bootstrapApi':{bootstrapApi:api},'../api/workspaceApi':{workspaceApi:{recover:async()=>{calls.push(['rollback-recover']);operation={...initial,state:'RolledBack',running:false};}}},'../models/generation/Workspace':{BASE_PROJECT_CONTRACT:base},'../util/httpClient':{getApiFailure:e=>({message:e.message})},'../lib/download':{downloadBlob:()=>{}},'./WorkspaceSession':{useWorkspaceSession:()=>({active,configure:()=>{},refresh:async()=>{refreshes++;}})},'./WorkspaceShell':{default:stub},'./LegacyWorkspaceBootstrapPage':{default:stub},'../components/fileReview/FileExplorer':{default:stub},'../components/fileReview/FileReviewWorkspace':{default:stub},'../components/fileReview/SourceViewer':{default:stub},'../components/ui/Modal':{default:stub}};
const source=fs.readFileSync('src/workspace/WorkspaceBootstrapPage.tsx','utf8');
const compiled=ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
const m={exports:{}};new Function('require','module','exports',compiled.outputText)(n=>n==='react'?react:n==='react/jsx-runtime'?{jsx,jsxs:jsx}:n.endsWith('.css')?{}:imports[n]??(()=>{throw Error(n);})(),m,m.exports);
const root=m.exports.default;
const render=(C,props)=>{cursor=0;const view=C(props);const work=pending;pending=[];work.forEach(f=>f());return view;};
const reset=()=>{effects.forEach(e=>e?.cleanup?.());state=[];effects=[];pending=[];cursor=0;timers.clear();};
const nodes=n=>!n||typeof n!=='object'?[]:Array.isArray(n)?n.flatMap(nodes):[n,...nodes(n.props?.children)];
const text=n=>typeof n==='string'||typeof n==='number'?String(n):Array.isArray(n)?n.map(text).join(''):n?.props?text(n.props.children):'';
const button=(v,t)=>nodes(v).find(n=>n.type==='button'&&text(n)===t);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const tick=async()=>{const f=[...timers.values()][0];assert(f);timers.clear();await f();await flush();};
(async()=>{
 const route=root();assert.equal(route.type.name,'CurrentBootstrap');const C=route.type;const props=route.props;
 let v=render(C,props);assert(button(v,'Initialize Project').props.disabled);await flush();v=render(C,props);assert.equal(button(v,'Initialize Project').props.disabled,false);assert.deepEqual(calls.slice(0,2),[['active'],['prepare']]);assert(text(v).includes(plan.sourceRoot));
 assert(!nodes(v).some(n=>n.type==='input'&&n.props.type==='checkbox'));
 button(v,'View Files').props.onClick();v=render(C,props);const review=nodes(v).find(n=>n.type?.name==='BootstrapFileReview');assert(review);assert.equal(calls.filter(c=>c[0]==='content').length,0);
 // Exercise child independently, then restore parent from fresh preparation.
 reset();let rv=render(review.type,review.props);await flush();rv=render(review.type,review.props);assert.equal(calls.filter(c=>c[0]==='files').length,1);
 let explorer=nodes(rv).find(n=>n.props?.explorer)?.props.explorer;assert.equal(explorer.props.files.length,2);explorer.props.onSelect(file.relativePath);rv=render(review.type,review.props);await flush();rv=render(review.type,review.props);assert.equal(calls.filter(c=>c[0]==='content').length,1);assert(nodes(rv).some(n=>n.props?.content==='hello'));
 explorer=nodes(rv).find(n=>n.props?.explorer)?.props.explorer;explorer.props.onSelect(binary.relativePath);rv=render(review.type,review.props);await flush();rv=render(review.type,review.props);assert(text(rv).includes('Binary file'));button(rv,'Download file').props.onClick();await flush();assert(calls.some(c=>c[0]==='file-download'&&c[1]===1));
 reset();render(C,props);await flush();v=render(C,props);button(v,'Initialize Project').props.onClick();await flush();v=render(C,props);assert(calls.some(c=>c[0]==='start'&&c[1]===plan&&/^[a-f0-9]{32}$/.test(c[2])));assert(button(v,'Cancel'));assert.equal(nodes(v).find(n=>n.type==='progress').props.value,100/1874*100);
 operation={...initial,state:'Committed',running:false,canCancel:false,completedFiles:1874};await tick();v=render(C,props);await flush();assert.equal(refreshes,1);assert(button(v,'Open Workspace'));
 reset();operation={...initial,state:'RecoveryRequired',running:false,canCancel:false};render(C,props);await flush();v=render(C,props);assert(button(v,'Recover'));assert(!button(v,'Initialize Project'));button(v,'Recover').props.onClick();await flush();v=render(C,props);assert(button(v,'Cancel'));button(v,'Cancel').props.onClick();await flush();v=render(C,props);assert(button(v,'Recover'));
 reset();operation=null;ambiguous=true;render(C,props);await flush();v=render(C,props);button(v,'Initialize Project').props.onClick();await flush();v=render(C,props);assert(button(v,'Cancel'));assert(!button(v,'Initialize Project'));assert(text(v).includes('connection lost'));assert.equal(calls.filter(c=>c[0]==='start').length,2);
 reset();operation=null;missingSource=true;ambiguous=false;render(C,props);await flush();v=render(C,props);assert(button(v,'Initialize Project').props.disabled);assert(text(v).includes('Configure Workspaces:BootstrapSourceRoot'));missingSource=false;button(v,'Refresh plan').props.onClick();render(C,props);await flush();v=render(C,props);assert.equal(button(v,'Initialize Project').props.disabled,false);assert(text(v).includes(plan.sourceRoot));
 reset();active={...active,targetContract:'legacy'};assert.equal(root().type,stub);
 console.log('PASS Bootstrap UI: active-before-prepare, whole-plan approval, lazy text/binary inspection and download, progress, commit refresh, recovery/cancel, ambiguous Start reconnect, legacy route. Hook/API doubles, not browser.');
})().catch(e=>{console.error(e);process.exitCode=1;});
