// Exercise the actual dialog and API client with isolated React/HTTP doubles.
// This is not a native renderer, browser or SQL test.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
let state = [], cursor = 0, effects = [], pending = [];
const jsx = (type, props) => ({ type, props });
const react = {
  useState(v) { const i = cursor++; if (!(i in state)) state[i] = v; return [state[i], next => state[i] = typeof next === 'function' ? next(state[i]) : next]; },
  useRef(v) { const i = cursor++; return state[i] ??= { current: v }; },
  useEffect(fn) { const i = cursor++; if (!effects[i]) { effects[i] = true; pending.push(fn); } },
};
function load(file, imports) {
  const c = ts.transpileModule(fs.readFileSync(file, 'utf8'), { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
  assert.equal(c.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
  const m = { exports: {} };
  new Function('require', 'module', 'exports', c.outputText)(key => { assert(Object.hasOwn(imports, key), key); return imports[key]; }, m, m.exports);
  return m.exports;
}
const calls = [], downloads = [];
const pages = [{ PageID: 2501, PageTitle: 'Designation', PageKey: 'designation' }, { PageID: 2502, PageTitle: 'Grade', PageKey: 'grade' }];
let currentRevision = 'r1';
const api = load('src/api/generationApi.ts', { '../util/httpClient': { default: { post: async (url, selection) => {
  calls.push({ url, selection });
  const prefix = `client/src/modules/${selection.moduleId}`;
  if (url === '/generation/standard-contract/preview') return { data: { pageId: selection.pageId, tableId: 9100, gridId: 1401, listTabId: 25012, detailTabId: 25013, visibleFormColumnIds: [1, 2], physicalColumnCount: 4, artifactPaths: [`${prefix}/model/Model.ts`], pendingCapabilities: ['STANDARD_RENDERERS_AND_SHARED_REGISTRATIONS_PENDING'] } };
  if (url === '/generation/preview' || url === '/generation/download') {
    assert.deepEqual(selection.artifactTypes, ['ReactModule', 'CSharpModule', 'SqlModule']);
    assert.equal(selection.outputMode, 'GeneratedFilesOnly');
    assert.equal(selection.includeRelocationDependencies, false);
    assert.equal(selection.modules[0].expectedRevision, currentRevision);
    if (url === '/generation/download') {
      assert.equal(selection.expectedPlanFingerprint, 'grade-plan-r2-sql');
      return { data: 'fixture-zip' };
    }
    return { data: { plan: { fingerprint: 'grade-plan-r2-sql' }, artifacts: [{ artifactType: 'Repository', relativePath: 'server/ptsOffice.Api/Modules/Grade/Data/GradeRepository.cs', content: '// grade backend fixture' }] } };
  }
  assert.equal(url, '/generation/standard-core/preview');
  if (selection.expectedRevision !== currentRevision) throw Error('STALE_REVISION');
  return { data: { artifacts: [{ artifactType: 'TypeScriptModel', relativePath: `${prefix}/model/Model.ts`, content: `// ${selection.moduleId} core fixture` }, { artifactType: 'FormTsx', relativePath: `${prefix}/form/Form.tsx`, content: '// Form fixture' }] } };
} } } }).generationApi;
const Dialog = load('src/components/generation/ProjectGenerationDialog.tsx', {
  '../../api/workspaceApi': { workspaceApi: {} }, '../../workspace/WorkspaceSession': { useWorkspaceSession: () => ({ active: null }) }, '../changeManagement/WorkspaceSyncPanel': { default: () => null }, react, 'react/jsx-runtime': { jsx, jsxs: jsx },
  '../../api/referenceModuleApi': { referenceModules: [], loadStandardModuleCandidates: async () => pages, loadReferenceModules: async () => [], loadStandardModuleSelection: async p => ({ moduleId: p.PageKey, pageId: p.PageID, expectedRevision: currentRevision }) },
  '../../api/generationApi': { generationApi: api }, '../../lib/download': { downloadBlob: (...args) => downloads.push(args) }, '../../util/httpClient': { getApiFailure: e => ({ message: e.message }) }, '../ui/Modal': { default: () => null }, '../changeManagement/GeneratedCodeDiff': { default: () => null },
}).default;
const nodes = x => !x || typeof x !== 'object' ? [] : Array.isArray(x) ? x.flatMap(nodes) : [x, ...nodes(x.props?.children)];
const text = x => typeof x === 'string' || typeof x === 'number' ? String(x) : Array.isArray(x) ? x.map(text).join('') : x?.props ? text(x.props.children) : '';
const button = (v, label) => nodes(v).find(x => x.type === 'button' && text(x) === label);
const select = (v, label) => nodes(v).find(x => x.type === 'select' && x.props['aria-label'] === label);
function render() { cursor = 0; const v = Dialog({ onClose() {} }); const e = pending; pending = []; e.forEach(f => f()); return v; }
const flush = () => new Promise(r => setImmediate(r));
(async () => {
  render(); await flush(); let v = render();
  const core = 'Preview core source (review only)';
  assert(button(v, core).props.disabled);
  select(v, 'Saved standard Page').props.onChange({ target: { value: '2501' } }); v = render();
  button(v, 'Prepare module contract').props.onClick(); await flush(); v = render();
  assert(!button(v, core).props.disabled);
  button(v, core).props.onClick(); await flush(); v = render();
  assert(text(v).includes('// designation core fixture'));
  assert(text(v).includes('No Apply.'));
  assert(button(v, 'Download ZIP').props.disabled);
  assert(button(v, 'Download File').props.disabled);
  assert.equal(downloads.length, 0);
  select(v, 'Standard core artifact').props.onChange({ target: { value: 'client/src/modules/designation/form/Form.tsx' } }); v = render();
  assert(text(v).includes('// Form fixture'));
  currentRevision = 'r2';
  button(v, core).props.onClick(); await flush(); v = render();
  assert.equal(calls.at(-1).selection.expectedRevision, 'r1', 'Preserve prepared revision; do not silently refresh');
  assert(text(v).includes('STALE_REVISION'));
  assert(!select(v, 'Standard core artifact'));
  assert(button(v, core).props.disabled);
  select(v, 'Saved standard Page').props.onChange({ target: { value: '2502' } }); v = render();
  button(v, 'Prepare module contract').props.onClick(); await flush(); v = render();
  button(v, core).props.onClick(); await flush(); v = render();
  assert(text(v).includes('// grade core fixture'));
  assert(!text(v).includes('// designation core fixture'));
  assert.equal(calls.at(-1).selection.moduleId, 'grade');
  assert(button(v, 'Download ZIP').props.disabled);
  const sql = nodes(v).find(x => x.type === 'input' && x.props.type === 'checkbox' && text(v).includes('Include fresh SQL table review'));
  // The standard SQL checkbox is the first checkbox in the isolated dialog.
  assert(sql);
  sql.props.onChange({ target: { checked: true } }); v = render();
  button(v, 'Preview full module source (review only)').props.onClick(); await flush(); v = render();
  assert(text(v).includes('// grade backend fixture'));
  assert(text(v).includes('Shared workspace registration and native acceptance remain pending. No Apply.'));
  assert.equal(calls.at(-1).selection.modules[0].moduleId, 'grade');
  assert(button(v, 'Download ZIP').props.disabled);
  const download = 'Download reviewed module source';
  assert(!button(v, download).props.disabled);
  button(v, download).props.onClick(); await flush(); v = render();
  assert.equal(calls.at(-1).url, '/generation/download');
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0][1], 'fixture-zip');
  sql.props.onChange({ target: { checked: false } }); v = render();
  assert(button(v, download).props.disabled, 'Changing requested artifacts invalidates reviewed download');
  console.log('PASS: full module request, optional SQL and staged source UI via HTTP double.');
  console.log('PASS: two independent standard core review UI selections, pinned revision, stale clearing, reviewed source download only, no Apply (mock HTTP and hooks).');
})().catch(e => { console.error(e); process.exitCode = 1; });
