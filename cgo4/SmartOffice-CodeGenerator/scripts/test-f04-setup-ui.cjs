// Fresh component behavior test, with a deterministic hook and API double (not a browser test).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const states = [];
const effects = [];
let cursor = 0;
let pending = [];
const react = {
  useState(initial) {
    const i = cursor++;
    if (!(i in states)) states[i] = initial;
    return [states[i], (next) => { states[i] = typeof next === 'function' ? next(states[i]) : next; }];
  },
  useEffect(effect, dependencies) {
    const i = cursor++;
    if (!effects[i] || dependencies.some((value, j) => value !== effects[i].dependencies[j])) {
      pending.push(() => {
        effects[i]?.cleanup?.();
        effects[i] = { dependencies, cleanup: effect() };
      });
    }
  },
};
const jsx = (type, props) => ({ type, props });
const calls = [];
const saved = { workspaceId: 'fresh-test-id', name: 'SmartOffice', rootPath: 'D:\\Repo\\SmartOffice', mode: 'Existing' };
const workspaceApi = {
  localStatus: async () => ({ generatorLocation: 'E:\\Generator', defaultProjectRoot: 'E:\\Workspaces\\Projects', defaultOutputRoot: 'E:\\Workspaces\\GeneratedOutput', activeWorkspace: null, registered: [saved], restoreError: null }),
  validateLocal: async (request) => { calls.push(['validate', { ...request }]); return { canonicalRoot: request.rootPath, notice: 'Validated' }; },
  saveLocal: async (request) => { calls.push(['save', { ...request }]); return saved; },
  selectLocal: async (id) => { calls.push(['select', id]); return saved; },
};
const source = fs.readFileSync(path.join(root, 'src/workspace/WorkspaceConfigurationPage.tsx'), 'utf8');
const compiled = ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
} });
assert.equal(compiled.diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error).length, 0);
const moduleDouble = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputText)((name) => {
  if (name === 'react') return react;
  if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
  if (name === '../api/workspaceApi') return { workspaceApi };
  if (name === '../util/httpClient') return { getApiFailure: (error) => ({ message: error.message }) };
  throw Error(`Unexpected import: ${name}`);
}, moduleDouble, moduleDouble.exports);
const Component = moduleDouble.exports.default;
let selected;
const render = () => {
  cursor = 0;
  const view = Component({ onSelect: (workspace) => { selected = workspace; } });
  const work = pending;
  pending = [];
  work.forEach((effect) => effect());
  return view;
};
const nodes = (node) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
const text = (node) => typeof node === 'string' ? node : Array.isArray(node) ? node.map(text).join('') : node?.props ? text(node.props.children) : '';
const button = (view, label) => nodes(view).find((node) => node.type === 'button' && text(node) === label);
const field = (view, label) => nodes(nodes(view).find((node) => node.type === 'label' && text(node).startsWith(label))).find((node) => ['input', 'select'].includes(node.type));
const flush = () => new Promise((resolve) => setImmediate(resolve));
(async () => {
  render(); await flush();
  let view = render();
  assert.equal(field(view, 'Code Generator').props.value, 'E:\\Generator');
  assert.equal(field(view, 'Code Generator').props.readOnly, true);
  assert.equal(button(view, 'Test Configuration').props.disabled, true);
  assert.equal(button(view, 'Save & Continue').props.disabled, true);
  assert.ok(!text(view).includes('Target contract') && !text(view).includes('Metadata scope'));
  field(view, 'Project location').props.onChange({ target: { value: saved.rootPath } });
  view = render();
  assert.equal(button(view, 'Test Configuration').props.disabled, false);
  button(view, 'Test Configuration').props.onClick(); await flush(); view = render();
  assert.equal(button(view, 'Save & Continue').props.disabled, false);
  assert.deepEqual(Object.keys(calls[0][1]).sort(), ['mode', 'name', 'rootPath']);
  field(view, 'Project name').props.onChange({ target: { value: 'Renamed' } }); view = render();
  assert.equal(button(view, 'Save & Continue').props.disabled, true);
  button(view, 'Test Configuration').props.onClick(); await flush(); view = render();
  button(view, 'Save & Continue').props.onClick(); await flush();
  assert.equal(selected, saved);
  assert.deepEqual(calls[2], ['save', { name: 'Renamed', rootPath: saved.rootPath, mode: 'Existing' }]);
  view = render();
  const registered = nodes(view).find((node) => node.type === 'button' && node.props.className.includes('local-setup-project'));
  registered.props.onClick(); await flush();
  assert.deepEqual(calls[3], ['select', saved.workspaceId]);
  // WDS: actual host suggestions are editable, name-aware, and mode-specific.
  view = render();
  field(view, 'Project mode').props.onChange({ target: { value: 'New' } }); view = render();
  assert.equal(field(view, 'Project location').props.value, 'E:\\Workspaces\\Projects\\Renamed');
  assert.equal(button(view, 'Test Configuration').props.disabled, false);
  field(view, 'Project name').props.onChange({ target: { value: 'Alpha' } }); view = render();
  assert.equal(field(view, 'Project location').props.value, 'E:\\Workspaces\\Projects\\Alpha');
  field(view, 'Project location').props.onChange({ target: { value: 'D:\\Custom' } }); view = render();
  field(view, 'Project name').props.onChange({ target: { value: 'Beta' } }); view = render();
  assert.equal(field(view, 'Project location').props.value, 'D:\\Custom');
  button(view, 'Use default location').props.onClick(); view = render();
  assert.equal(field(view, 'Project location').props.value, 'E:\\Workspaces\\Projects\\Beta');
  field(view, 'Project mode').props.onChange({ target: { value: 'GenerationOnly' } }); view = render();
  assert.equal(field(view, 'Output location').props.value, 'E:\\Workspaces\\GeneratedOutput\\Beta');
  button(view, 'Test Configuration').props.onClick(); await flush(); view = render();
  assert.equal(calls.at(-1)[1].rootPath, 'E:\\Workspaces\\GeneratedOutput\\Beta');
  field(view, 'Output storage').props.onChange({ target: { value: 'Managed' } }); view = render();
  assert.equal(button(view, 'Save & Continue').props.disabled, true);
  button(view, 'Test Configuration').props.onClick(); await flush(); view = render();
  assert.equal(calls.at(-1)[1].rootPath, '');
  field(view, 'Output storage').props.onChange({ target: { value: 'LocalFolder' } }); view = render();
  field(view, 'Workspace name').props.onChange({ target: { value: 'CON' } }); view = render();
  assert.equal(field(view, 'Output location').props.value, 'E:\\Workspaces\\GeneratedOutput\\_CON');
  field(view, 'Project mode').props.onChange({ target: { value: 'Existing' } }); view = render();
  assert.equal(field(view, 'Project location').props.value, '');
  assert.equal(button(view, 'Test Configuration').props.disabled, true);
  console.log('PASS WDS: default suggestion, manual override, reset, managed empty request and Existing isolation. Mock API.');
  console.log('PASS: fresh setup component behavior — readonly detection, required input, three-field request, validate/save gating, edit invalidation, switch. Mock API; no DOM/browser.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
