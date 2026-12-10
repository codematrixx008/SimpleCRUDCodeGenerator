// Execute the actual transpiled TSX with a minimal element/state recorder.
// No browser, React DOM, backend, SQL or native formatter acceptance is implied.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.resolve(path.dirname(compiler), '../lib/typescript.js'));
const base = 'src/components/';
const jsx = (type, props) => ({type, props});
const runtime = {jsx, jsxs: jsx, Fragment: 'Fragment'};
const nodes = tree => Array.isArray(tree) ? tree.flatMap(nodes) : tree && typeof tree === 'object' && tree.props ? [tree, ...nodes(tree.props.children)] : [];
const txt = tree => Array.isArray(tree) ? tree.map(txt).join('') : tree && typeof tree === 'object' && tree.props ? txt(tree.props.children) : typeof tree === 'string' || typeof tree === 'number' ? String(tree) : '';
const by = (tree, predicate) => { const item = nodes(tree).find(predicate); assert.ok(item, 'expected element missing'); return item; };
const cls = (tree, name) => by(tree, item => String(item.props.className || '').split(' ').includes(name));
const event = {preventDefault(){},stopPropagation(){}};
function load(file, deps = {}, globals = {}) {
  const transpiled = ts.transpileModule(fs.readFileSync(file,'utf8'), {fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,strict:true},reportDiagnostics:true});
  assert.equal(transpiled.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, file);
  const slots = [], effects = []; let cursor = 0;
  const react = {
    useState(init) { const i=cursor++; if (!(i in slots)) slots[i]=typeof init==='function'?init():init; return [slots[i], next => {slots[i]=typeof next==='function'?next(slots[i]):next;}]; },
    useRef(init) { const i=cursor++; if (!(i in slots)) slots[i]={current:init}; return slots[i]; },
    useMemo(fn){ return fn(); },
    useEffect(fn, keys){ const i=cursor++; const prev=slots[i]; if (!prev || !keys || keys.some((v,j)=>!Object.is(v,prev.keys[j]))) { prev?.cleanup?.(); const item={keys:keys || [],cleanup:undefined}; slots[i]=item; effects.push(()=>{item.cleanup=fn();}); } },
  };
  const mod={exports:{}};
  vm.runInNewContext(transpiled.outputText, {exports:mod.exports,require(name){if(name==='react') return react;if(name==='react/jsx-runtime') return runtime;if(name in deps) return deps[name];if(name.endsWith('.css')) return {};throw Error(name);}, ...globals},{filename:file});
  return {exports:mod.exports,render(props){cursor=0;return mod.exports.default(props);},flush(){while(effects.length)effects.shift()();},unmount(){for(const slot of slots)slot?.cleanup?.();}};
}
const model=load('src/model/generatedSourceExplorer.ts').exports;
const icon={Icon:'Icon'};
const storage = new Map();
const document={activeElement:null,addEventListener(){},removeEventListener(){}};
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
async function main(){
  // Real viewer text rendering: highlighted tokens must appear exactly once.
  const viewer=load(base+'generation/GeneratedSourceViewer.tsx',{'../ui/icons':icon,'../../model/generatedSourceExplorer':model});
  const content="import { BsInputControl } from 'my-bs-controls';\n  return <Input value={42} />;\n\n// source text";
  let view=viewer.render({file:{relativePath:'client/Form.tsx',content,language:'tsx',bytes:content.length}});
  assert.deepEqual(nodes(view).filter(n=>n.type==='code').map(txt),content.split('\n').map(line=>line||' '));
  by(view,n=>n.props.title==='Toggle word wrap').props.onClick();
  view=viewer.render({file:{relativePath:'client/Form.tsx',content,language:'tsx',bytes:content.length}});
  assert.ok(cls(view,'output-source-scroll').props.className.includes('wrap'));
  const large='a'.repeat(500001); view=viewer.render({file:{relativePath:'client/large.ts',content:large,language:'typescript',bytes:large.length}});
  assert.equal(txt(cls(view,'output-full-source')),large);
  console.log('PASS actual TSX source viewer: no duplicate tokens, blank line, wrap state, large text exact fallback');
  // Dock state, pin preferences, focus, collapsed rails, keyboard resize, attention.
  const dock=load(base+'layout/ReviewDockWorkspace.tsx',{'./DockPinButton':{default:'Pin'}},{localStorage,document,Node:class{}});
  const props={storageKey:'gux-test',explorer:'tree',children:'code',panels:[{id:'output',label:'Output',content:'log'},{id:'issues',label:'Issues (2)',content:'issues'}],defaultBottomPinned:false};
  let d=dock.render(props);dock.flush();assert.ok(!d.props.className.includes('left-unpinned'));assert.ok(d.props.className.includes('bottom-unpinned'));
  by(d,n=>n.props.label==='preview files').props.onToggle();d=dock.render(props);dock.flush();assert.ok(d.props.className.includes('left-unpinned'));assert.equal(storage.get('gux-test:leftPinned'),'2');
  by(d,n=>n.type==='button'&&txt(n)==='Files').props.onClick();d=dock.render(props);dock.flush();assert.ok(cls(d,'review-dock-left').props.className.includes('open'));
  d.props.onKeyDown({...event,key:'Escape'});d=dock.render(props);dock.flush();assert.ok(!cls(d,'review-dock-left').props.className.includes('open'));
  by(d,n=>n.type==='button'&&txt(n)==='Files').props.onDoubleClick();d=dock.render(props);dock.flush();
  by(d,n=>n.props['aria-label']==='Preview explorer width').props.onKeyDown({...event,key:'ArrowRight'});d=dock.render(props);dock.flush();assert.equal(storage.get('gux-test:width'),'24');
  d=dock.render({...props,attentionPanel:'issues',attentionRevision:1});dock.flush();d=dock.render({...props,attentionPanel:'issues',attentionRevision:1});dock.flush();assert.ok(!d.props.className.includes('bottom-unpinned'));assert.equal(txt(by(d,n=>n.props.role==='tabpanel')),'issues');
  by(d,n=>n.props['aria-label']==='Output dock height').props.onKeyDown({...event,key:'ArrowUp'});d=dock.render({...props,attentionPanel:'issues',attentionRevision:1});dock.flush();assert.equal(storage.get('gux-test:height'),'37');
  d=dock.render({...props,attentionPanel:'issues',attentionRevision:1,focusMode:true});dock.flush();assert.ok(d.props.className.includes('left-unpinned')&&d.props.className.includes('bottom-unpinned'));assert.equal(storage.get('gux-test:bottomPinned'),'1');
  d=dock.render({...props,attentionPanel:'issues',attentionRevision:1,focusMode:false});dock.flush();assert.ok(!d.props.className.includes('left-unpinned')&&!d.props.className.includes('bottom-unpinned'));
  dock.unmount();console.log('PASS actual dock TSX state: pin/unpin, flyout, Escape, keyboard splitters, persisted dimensions, attention, focus restoration');
  // Loader timer cleanup, indeterminate semantics, no fake percentages.
  let interval,cleared=false,now=1000;
  const loader=load(base+'generation/GenerationBusyOverlay.tsx',{}, {Date:{now:()=>now},window:{setInterval(fn){interval=fn;return 7;},clearInterval(id){assert.equal(id,7);cleared=true;}}});
  let l=loader.render({});loader.flush();assert.equal(by(l,n=>n.props.role==='progressbar').props['aria-valuenow'],undefined);now=62000;interval();l=loader.render({});assert.ok(txt(l).includes('1:01'));loader.unmount();assert.ok(cleared);console.log('PASS actual loader TSX: indeterminate progress, elapsed clock and interval cleanup');
  // Actual async handler state, single request and retained success on failure.
  let pendingResolve,pendingReject,requests=0,accepted=[],closed=0,validations=0;
  const run={runId:'old',revision:'r1',generatedFileCount:23,outputDirectory:'GeneratedOutput/old',artifacts:[],reviewNotes:['review note'],validationStatus:'SourceEmission'};
  const output={run,nodes:[],tabs:{paths:[],active:''},latestLoading:false,treeLoading:false,fileLoading:false,latestError:'',treeError:'',fileError:'',content:null,acceptGeneration:r=>accepted.push(r),refresh(){},open(){},close(){},retryFile(){}};
  const componentDeps=Object.fromEntries(['../ui/Modal','../layout/ReviewDockWorkspace','./GeneratedFileExplorer','./GeneratedSourceTabs','./GeneratedSourceViewer','./GenerationStatusBar','./GenerationBusyOverlay'].map(k=>[k,{default:k}]));
  const dialog=load(base+'generation/GenerateProjectDialog.tsx',{...componentDeps,'../ui/icons':icon,'../../api/generationApi':{readProjectScope:async()=>({revision:'r1',pages:1,modules:1,components:0,popups:0,designs:[{pageId:1,pageKey:'Department',status:'Candidate'}]}),generateProject:revision=>{assert.equal(revision,'r1');requests++;return new Promise((resolve,reject)=>{pendingResolve=resolve;pendingReject=reject;});}},'../../util/httpClient':{getApiFailure:e=>({message:e.message})},'../../hooks/useGeneratedOutput':{useGeneratedOutput:()=>output}},{AbortController,window:{requestAnimationFrame(fn){fn();}}});
  const dp={onClose:()=>closed++,validate:()=>validations++};
  let t=dialog.render(dp);dialog.flush();await new Promise(resolve=>setImmediate(resolve));t=dialog.render(dp);dialog.flush();
  let b=cls(t,'primary');assert.equal(b.props.disabled,false);b.props.onClick();b.props.onClick();assert.equal(requests,1);t=dialog.render(dp);dialog.flush();assert.equal(cls(t,'primary').props.disabled,true);assert.ok(nodes(t).some(n=>n.type==='./GenerationBusyOverlay'));t.props.onClose();assert.equal(closed,0);
  pendingResolve({runId:'new'});await new Promise(resolve=>setImmediate(resolve));t=dialog.render(dp);dialog.flush();assert.equal(accepted.length,1);assert.equal(cls(t,'primary').props.disabled,false);assert.ok(!nodes(t).some(n=>n.type==='./GenerationBusyOverlay'));
  cls(t,'primary').props.onClick();pendingReject(new Error('formatter failed'));await new Promise(resolve=>setImmediate(resolve));t=dialog.render(dp);dialog.flush();t=dialog.render(dp);dialog.flush();const dockNode=by(t,n=>n.type==='../layout/ReviewDockWorkspace');assert.equal(dockNode.props.attentionPanel,'issues');assert.equal(accepted.length,1);assert.ok(txt(dockNode.props.panels[0].content).includes('Previous successful output'));assert.ok(txt(dockNode.props.panels[1].content).includes('formatter failed'));assert.equal(requests,2);assert.equal(validations,2);
  assert.ok(!nodes(t).some(n=>n.type==='./GenerationBusyOverlay'));t.props.onClose();assert.equal(closed,1);
  console.log('PASS actual dialog TSX handler: busy overlay, duplicate-request guard, close guard, success, failure, previous output, issues attention');
  for(const f of ['GeneratedFileExplorer.tsx','GeneratedSourceTabs.tsx','GenerationStatusBar.tsx']) {const result=ts.transpileModule(fs.readFileSync(base+'generation/'+f,'utf8'),{fileName:f,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,strict:true},reportDiagnostics:true});assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);}
  console.log('PASS changed TSX transpilation (syntax only; full React typecheck and browser not executed)');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
