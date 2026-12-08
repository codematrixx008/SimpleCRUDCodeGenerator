// Actual UI and API client source with hook and HTTP doubles; no browser/backend claim.
const fs=require('node:fs');const assert=require('node:assert/strict');const ts=require('typescript');
let state=[],cursor=0,effects=[],pending=[];const jsx=(type,props)=>({type,props});
const react={useState(v){const i=cursor++;if(!(i in state))state[i]=v;return[state[i],next=>state[i]=typeof next==='function'?next(state[i]):next];},useRef(v){const i=cursor++;return state[i]??={current:v};},useEffect(fn){const i=cursor++;if(!effects[i]){effects[i]=true;pending.push(fn);}}};
function load(file,imports){const c=ts.transpileModule(fs.readFileSync(file,'utf8'),{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});assert.equal(c.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);const m={exports:{}};new Function('require','module','exports',c.outputText)(key=>{assert(Object.hasOwn(imports,key),key);return imports[key];},m,m.exports);return m.exports;}
const calls=[],downloads=[],artifact={artifactType:'Module',relativePath:'client/src/modules/departments/module.ts',content:'generated',originalContent:'original',diagnostics:[]};let shouldFail=false; const backend={...artifact,artifactType:'CSharpModelsDepartmentModels',relativePath:'server/ptsOffice.Api/Modules/Departments/Models/DepartmentModels.cs',content:'generated backend'}; const table={...artifact,artifactType:'SqlTable',relativePath:'database/Review/Fresh/Tables/011_Department.sql',content:'CREATE TABLE dbo.Department (Id INT);'};
const api=load('src/api/generationApi.ts',{'../util/httpClient':{default:{post:async(...args)=>{calls.push(args);if(shouldFail)throw Error('STALE_REVISION');return{data:args[0].endsWith('integration/download')?new Blob(['zip test']):args[0].endsWith('integration/preview')?{fingerprint:'review-fingerprint',artifacts:[artifact,backend]}:args[0].includes('department-table')?table:args[0].includes('department-backend')?[backend]:[artifact]};}}}}).generationApi;
let active={workspaceId:'ws1',revision:7,mode:'Existing',targetContract:'SmartOffice-HRMS-20261201-PendingCutover'};
let failReview=false, eligible=false;
global.window={confirm:()=>true};
const workspaceApi=load('src/api/workspaceApi.ts',{'../util/httpClient':{default:{post:async(...args)=>{
  calls.push(args);if(failReview)throw Error('STALE_PLAN');
  if(args[0].endsWith('department-apply')) return {data:{transactionId:args[1].transactionId,state:'Committed',created:1,updated:0}};
  const {workspaceId,workspaceRevision,expectedFingerprint}=args[1];
  return {data:{workspaceId,workspaceRevision,integrationFingerprint:expectedFingerprint,workspaceFingerprint:'workspace-hashes',requiresCompleteInstall:eligible,entries:eligible?[{relativePath:artifact.relativePath,ownership:'GeneratedCandidate',status:'GeneratedMissing',canApply:true}]:[{relativePath:'server/ptsOffice.Api/Program.cs',ownership:'SharedRegistration',status:'SharedModified'},{relativePath:artifact.relativePath,ownership:'GeneratedCandidate',status:'UntrackedDifferent'}]}};
}}}}).workspaceApi;
const panel=()=>null, diff=()=>null;
const Dialog=load('src/components/generation/ProjectGenerationDialog.tsx',{'../../api/workspaceApi':{workspaceApi},'../../workspace/WorkspaceSession':{useWorkspaceSession:()=>({active})},'../changeManagement/WorkspaceSyncPanel':{default:panel},react,'react/jsx-runtime':{jsx,jsxs:jsx},'../../api/referenceModuleApi':{referenceModules:[{moduleId:'departments',label:'Department'}],loadStandardModuleCandidates:async()=>[],loadReferenceModules:async()=>[{moduleId:'departments',pageId:1100,expectedRevision:'committed'}]},'../../api/generationApi':{generationApi:api},'../../lib/download':{downloadBlob:(...args)=>downloads.push(args)},'../../util/httpClient':{getApiFailure:e=>({message:e.message})},'../ui/Modal':{default:()=>null},'../changeManagement/GeneratedCodeDiff':{default:diff}}).default;
const nodes=x=>!x||typeof x!=='object'?[]:Array.isArray(x)?x.flatMap(nodes):[x,...nodes(x.props?.children)];
const text=x=>typeof x==='string'||typeof x==='number'?String(x):Array.isArray(x)?x.map(text).join(''):x?.props?text(x.props.children):'';
const button=(v,label)=>nodes(v).find(x=>x.type==='button'&&text(x)===label);
function render(){cursor=0;const v=Dialog({onClose(){}});const e=pending;pending=[];e.forEach(f=>f());return v;}
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
  render();await flush();let v=render();
  button(v,'Preview Department Integration (Dec01)').props.onClick();await flush();v=render();
  button(v,'Compare Existing HRMS (read only)').props.onClick();await flush();v=render();
  assert.equal(calls.at(-1)[0],'/generation/workspace/dec01-department-review');
  assert.deepEqual(calls.at(-1)[1],{workspaceId:'ws1',workspaceRevision:7,pageId:1100,childTabId:1102,expectedRevision:'committed',expectedFingerprint:'review-fingerprint'});
  assert(text(v).includes('SharedModified'));assert(text(v).includes('UntrackedDifferent'));
  assert(!nodes(v).some(x=>x.type===panel));assert(button(v,'Download ZIP').props.disabled);
  active={...active,revision:8};v=render();assert(!text(v).includes('SharedModified'));
  failReview=true;button(v,'Compare Existing HRMS (read only)').props.onClick();await flush();v=render();
  assert(text(v).includes('STALE_PLAN'));assert(!button(v,'Compare Existing HRMS (read only)'));assert(!text(v).includes('SharedModified'));
  assert(calls.every(call=>!call[0].endsWith('department-apply')));
  failReview=false;eligible=true;
  button(v,'Preview Department Integration (Dec01)').props.onClick();await flush();v=render();
  button(v,'Compare Existing HRMS (read only)').props.onClick();await flush();v=render();
  assert.equal(button(v,'Apply Department with Backup').props.disabled,false);
  button(v,'Apply Department with Backup').props.onClick();await flush();v=render();
  const applied=calls.at(-1);assert.equal(applied[0],'/generation/workspace/dec01-department-apply');
  assert.deepEqual(applied[1].review,{workspaceId:'ws1',workspaceRevision:8,pageId:1100,childTabId:1102,expectedRevision:'committed',expectedFingerprint:'review-fingerprint'});
  assert.equal(applied[1].expectedWorkspaceFingerprint,'workspace-hashes');assert.deepEqual(applied[1].selectedPaths,[artifact.relativePath]);
  assert.match(applied[1].transactionId,/^[a-f0-9]{32}$/);assert(text(v).includes('Open History below'));assert(nodes(v).some(x=>x.type===panel));
  console.log('PASS actual read-only conflict-review UI/API client; revision/fingerprint payload, modified/shared states, stale response hiding, error cleanup, conflict rejection, reviewed Apply payload and receipt. Mock HTTP/hooks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
