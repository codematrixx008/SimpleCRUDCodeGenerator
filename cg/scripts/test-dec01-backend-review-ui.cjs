// Actual UI and API client source with hook and HTTP doubles; no browser/backend claim.
const fs=require('node:fs');const assert=require('node:assert/strict');const ts=require('typescript');
let state=[],cursor=0,effects=[],pending=[];const jsx=(type,props)=>({type,props});
const react={useState(v){const i=cursor++;if(!(i in state))state[i]=v;return[state[i],next=>state[i]=typeof next==='function'?next(state[i]):next];},useRef(v){const i=cursor++;return state[i]??={current:v};},useEffect(fn){const i=cursor++;if(!effects[i]){effects[i]=true;pending.push(fn);}}};
function load(file,imports){const c=ts.transpileModule(fs.readFileSync(file,'utf8'),{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});assert.equal(c.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);const m={exports:{}};new Function('require','module','exports',c.outputText)(key=>{assert(Object.hasOwn(imports,key),key);return imports[key];},m,m.exports);return m.exports;}
const calls=[],downloads=[],artifact={artifactType:'Module',relativePath:'client/src/modules/departments/module.ts',content:'generated',originalContent:'original',diagnostics:[]};let shouldFail=false; const backend={...artifact,artifactType:'CSharpModelsDepartmentModels',relativePath:'server/ptsOffice.Api/Modules/Departments/Models/DepartmentModels.cs',content:'generated backend'}; const table={...artifact,artifactType:'SqlTable',relativePath:'database/Review/Fresh/Tables/011_Department.sql',content:'CREATE TABLE dbo.Department (Id INT);'};
const metadata={...artifact,artifactType:'SqlMetadataUpgrade',relativePath:'database/Review/Modules/departments/Upgrade/Department_Metadata.sql',content:"DECLARE @ApproveMetadataUpdate bit = 0;"};
const api=load('src/api/generationApi.ts',{'../util/httpClient':{default:{post:async(...args)=>{calls.push(args);if(shouldFail)throw Error('STALE_REVISION');return{data:args[0].endsWith('integration/download')?new Blob(['zip test']):args[0].endsWith('integration/preview')?{fingerprint:'review-fingerprint',artifacts:[artifact,backend]}:args[0].includes('department-table')?table:args[0].includes('department-metadata')?metadata:args[0].includes('department-backend')?[backend]:[artifact]};}}}}).generationApi;
const panel=()=>null, diff=()=>null;
const Dialog=load('src/components/generation/ProjectGenerationDialog.tsx',{'../../api/workspaceApi':{workspaceApi:{}},'../../workspace/WorkspaceSession':{useWorkspaceSession:()=>({active:null})},'../changeManagement/WorkspaceSyncPanel':{default:panel},react,'react/jsx-runtime':{jsx,jsxs:jsx},'../../api/referenceModuleApi':{referenceModules:[{moduleId:'departments',label:'Department'}],loadStandardModuleCandidates:async()=>[],loadReferenceModules:async()=>[{moduleId:'departments',pageId:1100,expectedRevision:'committed'}]},'../../api/generationApi':{generationApi:api},'../../lib/download':{downloadBlob:(...args)=>downloads.push(args)},'../../util/httpClient':{getApiFailure:e=>({message:e.message})},'../ui/Modal':{default:()=>null},'../changeManagement/GeneratedCodeDiff':{default:diff}}).default;
const nodes=x=>!x||typeof x!=='object'?[]:Array.isArray(x)?x.flatMap(nodes):[x,...nodes(x.props?.children)];
const text=x=>typeof x==='string'||typeof x==='number'?String(x):Array.isArray(x)?x.map(text).join(''):x?.props?text(x.props.children):'';
const button=(v,label)=>nodes(v).find(x=>x.type==='button'&&text(x)===label);
function render(){cursor=0;const v=Dialog({onClose(){}});const e=pending;pending=[];e.forEach(f=>f());return v;}
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
  render();await flush();let v=render();
  const expected={pageId:1100,childTabId:1102,expectedRevision:'committed'};
  for (const [label,route,layer,filename,content] of [
    ['Preview Department .NET (Dec01)','/generation/dec01-department-backend/preview','.NET','DepartmentModels.cs',backend.content],
    ['Preview Department SQL Table (Dec01)','/generation/dec01-department-table/preview','SQL table','011_Department.sql',table.content],
    ['Preview Department SQL Metadata (Dec01)','/generation/dec01-department-metadata/preview','SQL metadata','Department_Metadata.sql',metadata.content],
    ['Preview Department React (Dec01)','/generation/dec01-department-react/preview','React','module.ts',artifact.content]]) {
    button(v,label).props.onClick();await flush();v=render();
    assert.equal(calls.at(-1)[0],route);assert.deepEqual(calls.at(-1)[1],expected);
    assert(text(v).includes(`Dec01 Department ${layer} review only`));
    if(layer==='SQL metadata')assert(text(v).includes('Shared database: Final Save is sufficient'));
    if(layer==='SQL table')assert(text(v).includes('Do not execute on an existing database'));
    assert(!nodes(v).some(x=>x.type===panel));assert(button(v,'Download ZIP').props.disabled);assert(button(v,'Refresh Registry').props.disabled);
    button(v,'compare').props.onClick();v=render();assert.deepEqual(nodes(v).find(x=>x.type===diff).props,{original:'original',generated:content});
    button(v,'Download File').props.onClick();assert.equal(downloads.at(-1)[0],filename);assert.equal(await downloads.at(-1)[1].text(),content);
  }
  button(v,'Preview Department Integration (Dec01)').props.onClick();await flush();v=render();
  assert.equal(calls.at(-1)[0],'/generation/dec01-department-integration/preview');
  assert.deepEqual(calls.at(-1)[1],expected);
  assert(text(v).includes('Fresh source export only'));
  assert(!nodes(v).some(x=>x.type===panel));assert(button(v,'Download ZIP').props.disabled);
  button(v,'Download Fresh HRMS Review ZIP').props.onClick();await flush();v=render();
  assert.equal(calls.at(-1)[0],'/generation/dec01-department-integration/download');
  assert.deepEqual(calls.at(-1)[1],{...expected,expectedFingerprint:'review-fingerprint'});
  assert.equal(downloads.at(-1)[0],'SmartOffice-HRMS-Department-Review.zip');
  shouldFail=true;button(v,'Download Fresh HRMS Review ZIP').props.onClick();await flush();v=render();
  assert(text(v).includes('STALE_REVISION'));assert(!button(v,'Download Fresh HRMS Review ZIP'));
  shouldFail=false;
  shouldFail=true;button(v,'Preview Department .NET (Dec01)').props.onClick();await flush();v=render();assert(text(v).includes('STALE_REVISION'));assert(button(v,'Download File').props.disabled);assert(button(v,'Download ZIP').props.disabled);
  console.log('PASS actual dialog/API client: .NET, SQL table, SQL metadata and React review switches, committed revision, compare/download, no Apply, stale-error cleanup. Mock HTTP/hooks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
