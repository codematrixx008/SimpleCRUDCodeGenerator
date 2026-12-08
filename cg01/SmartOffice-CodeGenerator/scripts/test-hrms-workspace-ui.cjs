// Exercise the actual bootstrap and workspace panel source with hook/API doubles.
// This is a component test, not a browser or .NET integration test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const contract = 'SmartOffice-HRMS-20261201-PendingCutover';
const jsx = (type, props) => ({ type, props });
let states = [], effects = [], cursor = 0, pending = [];
const react = {
  useState(initial) {
    const i = cursor++;
    if (!(i in states)) states[i] = initial;
    return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }];
  },
  useRef(initial) {
    const i = cursor++;
    return states[i] ??= { current: initial };
  },
  useEffect(fn, deps) {
    const i = cursor++;
    if (!effects[i] || deps.some((v, j) => v !== effects[i].deps[j]))
      pending.push(() => { effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; });
  },
};
let workspace = { workspaceId: 'test', revision: 1, mode: 'New', targetContract: contract, name: 'HRMS', rootPath: 'D:\\HRMS', metadataScope: 'DefaultConnection' };
const session = { useWorkspaceSession: () => ({ active: workspace, configure() {}, refresh: async () => {} }) };
const apiCalls = [];
const preview = { changes: [], diagnostics: [], expiresUtc: new Date().toISOString() };
const rollbackCalls=[];const fileA='client/src/modules/departments/data/department.api.ts',fileB='server/ptsOffice.Api/Program.cs';
global.window={confirm:()=>true};
const api = { preview: async (...args) => { apiCalls.push(args); return preview; }, history:async()=>[{transactionId:'dept1',state:'Committed',scope:'Department',startedUtc:new Date().toISOString()}],rollbackPreview:async()=>({transactionId:'dept1',fingerprint:'rollback-hashes',paths:[fileA,fileB],conflicts:[fileB],supportsSelection:true}),rollback:async(...args)=>{rollbackCalls.push(args);return {state:'Committed'};} };
const panelStub = () => null;
function load(file, imports) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const compiled = ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
  assert.equal(compiled.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled.outputText)(name => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name in imports) return imports[name];
    throw Error(`Unexpected import: ${name}`);
  }, module, module.exports);
  return module.exports.default;
}
function render(component, props) {
  cursor = 0;
  const view = component(props);
  const work = pending; pending = []; work.forEach(fn => fn());
  return view;
}
function reset() { states = []; effects = []; cursor = 0; pending = []; }
const nodes = node => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
const text = node => typeof node === 'string' ? node : Array.isArray(node) ? node.map(text).join('') : node?.props ? text(node.props.children) : '';
const button = (view, label) => nodes(view).find(n => n.type === 'button' && text(n) === label);
const flush = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  let metadataCalls = 0;
  const Boot = load('src/workspace/LegacyWorkspaceBootstrapPage.tsx', {
    '../api/referenceModuleApi': { loadReferenceModules: async () => { metadataCalls++; return []; }, referenceModules: [] },
    '../components/changeManagement/WorkspaceSyncPanel': { default: panelStub },
    '../util/httpClient': { getApiFailure: e => ({ message: e.message }) }, './WorkspaceSession': session,
    '../models/generation/Workspace': { HRMS_BASE_CONTRACT: contract, AC01_CONTRACT: 'SmartOffice-HRMS-AC01-20261202', BASE_PROJECT_CONTRACT: 'SmartOffice-BaseProject-v1', isHrmsBaseContract: value => [contract, 'SmartOffice-HRMS-AC01-20261202', 'SmartOffice-BaseProject-v1'].includes(value) },
  });
  let view = render(Boot);
  assert.ok(text(view).includes('HRMS Base — December 1'));
  assert.ok(!nodes(view).some(n => n.type === 'input'));
  let generation = nodes(view).find(n => n.type === panelStub).props.generation;
  assert.deepEqual(generation, { modules: [], artifactTypes: [], outputMode: 'GeneratedFilesOnly', scope: 'SkeletonOnly' });
  assert.equal(metadataCalls, 0);
  console.log('PASS: New HRMS UI requests SkeletonOnly and never requests legacy module metadata');
  const Panel = load('src/components/changeManagement/WorkspaceSyncPanel.tsx', {
    '../../lib/download': { downloadBlob() {} }, '../../api/workspaceApi': { workspaceApi: api },
    '../../util/httpClient': { getApiFailure: e => ({ message: e.message }) }, '../../workspace/WorkspaceSession': session,
    '../../models/generation/Workspace': { HRMS_BASE_CONTRACT: contract, AC01_CONTRACT: 'SmartOffice-HRMS-AC01-20261202', BASE_PROJECT_CONTRACT: 'SmartOffice-BaseProject-v1', isHrmsBaseContract: value => [contract, 'SmartOffice-HRMS-AC01-20261202', 'SmartOffice-BaseProject-v1'].includes(value) }, './WorkspaceConflictReview': { default: () => null }, '../fileReview/FileExplorer': {default: () => null}, '../fileReview/FileReviewWorkspace': {default: () => null},
  });
  reset(); view = render(Panel, { generation });
  assert.equal(button(view, 'Compare Workspace').props.disabled, false);
  button(view, 'Compare Workspace').props.onClick(); await flush();
  assert.equal(apiCalls.length, 1);
  assert.equal(apiCalls[0][1].scope, 'SkeletonOnly');
  workspace = { ...workspace, mode: 'Existing' };
  reset(); view = render(Panel, { generation: { ...generation, scope: 'SelectedArtifacts' } });
  assert.equal(button(view, 'Compare Workspace').props.disabled, true);
  assert.ok(text(view).includes('Initialize a New workspace with Base first.')); // Current UI copy; disabled Compare assertion above remains.
  console.log('PASS: existing HRMS workspace prevents legacy module synchronization');
  button(view,'History').props.onClick();await flush();view=render(Panel,{generation:{...generation,scope:'SelectedArtifacts'}});
  button(view,'Preview Rollback').props.onClick();await flush();view=render(Panel,{generation:{...generation,scope:'SelectedArtifacts'}});
  assert.equal(button(view,'Apply Reviewed Rollback').props.disabled,true);
  const folder=nodes(view).find(n=>n.type==='select'&&nodes(n).some(o=>o.type==='option'&&o.props.value==='client/src/modules/departments/data'));
  assert.ok(folder);folder.props.onChange({target:{value:'client/src/modules/departments/data'}});view=render(Panel,{generation:{...generation,scope:'SelectedArtifacts'}});
  assert.equal(button(view,'Apply Reviewed Rollback').props.disabled,false);button(view,'Apply Reviewed Rollback').props.onClick();await flush();
  assert.deepEqual(rollbackCalls[0][3],[fileA]);assert.equal(rollbackCalls[0][1].fingerprint,'rollback-hashes');
  console.log('PASS: Department folder selection excludes conflicted file and sends exact rollback paths');
  workspace = { ...workspace, mode: 'New', targetContract: 'SmartOffice-Employee-20261130-BSYNC-V1' };
  reset(); view = render(Boot);
  assert.ok(nodes(view).some(n => n.type === 'input' && n.props.type === 'checkbox'));
  console.log('PASS: legacy workspace retains its existing combined initialization UI');
})().catch(e => { console.error(e); process.exitCode = 1; });
