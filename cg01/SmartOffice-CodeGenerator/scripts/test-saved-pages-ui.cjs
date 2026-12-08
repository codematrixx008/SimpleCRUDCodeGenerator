// Fresh component and request-order checks. A deterministic React/API double, not a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function harness() {
  let cursor = 0;
  const state = [];
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
      return [state[i], (value) => { state[i] = typeof value === 'function' ? value(state[i]) : value; }];
    },
    useRef(initial) { const i = cursor++; if (!(i in state)) state[i] = {current: initial}; return state[i]; },
    useEffect(fn, deps) {
      const i = cursor++;
      const previous = state[i];
      if (!previous || !deps || deps.some((value, index) => !Object.is(value, previous.deps?.[index]))) {
        previous?.cleanup?.();
        state[i] = {deps, cleanup: fn()};
      }
    },
    useMemo(fn) { return fn(); },
    useCallback(fn) { const i = cursor++; if (!(i in state)) state[i] = fn; return state[i]; },
  };
  return { react, render: (fn) => { cursor = 0; return fn(); } };
}
function load(file, imports) {
  const compiled = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  assert.equal(compiled.diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error).length, 0);
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled.outputText)((name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error(`Unexpected import: ${name}`);
  }, module, module.exports);
  return module.exports;
}
const jsx = (type, props) => ({ type, props });
const nodes = (node) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
const text = (node) => typeof node === 'string' ? node : Array.isArray(node) ? node.map(text).join('') : node?.props ? text(node.props.children) : '';
const row = (view, label) => nodes(view).find((item) => item.type === 'button' && (text(item) === label || (item.props?.className?.includes('design-entry') && text(item.props.children[0]) === label)));
const TreeView = () => null;
const fixture = [ { PageID: 901, PageName: 'Fresh Department', PageTitle: 'Department detail' }, { PageID: 902, PageName: 'Fresh Country', PageTitle: 'Country detail' } ];
const h = harness();
const explorer = load('src/model/designExplorer.ts', {'./sectionComponentIdentity':{defaultSectionComponentName:s=>s.replaceAll(' ','')+'Section'}});
const Panel = load('src/components/tools/SavedPagesPanel.tsx', {react: h.react, 'react/jsx-runtime': {jsx, jsxs: jsx}, '../ui/icons': {Icon: () => null}, '../ui/TreeView': {default: TreeView, __esModule: true}, '../../model/designExplorer': explorer, '../../lib/dnd': {startDrag:()=>{}}, '../ui/ContextMenu': {default:()=>null,__esModule:true}}).default;
const events = [];
const props = {pages: fixture, selectedId: 901, loading: false, error: '', busy: false,
  onOpen: (id) => events.push(['open', id]), onRefresh: () => events.push(['refresh']), onNewPage: () => events.push(['new'])};
const render = (patch = {}) => h.render(() => Panel({...props, ...patch}));
let view = render();
const treeProps = view => nodes(view).find(item => item.type === TreeView).props;
const descendants=items=>items.flatMap(item=>[item,...descendants(item.children??[])]);
const leaf = (view,label) => descendants(treeProps(view).items).find(item => item.label===label && item.onSelect);
assert.equal(leaf(view,'Fresh Department').selected,true);
leaf(view,'Fresh Country').onSelect();
row(view, 'Refresh').props.onClick();
nodes(view).find((item) => item.props?.['aria-label'] === 'New design').props.onClick();
assert.deepEqual(events, [['open', 902], ['refresh'], ['new']]);
nodes(view).find((item) => item.type === 'input').props.onChange({target: {value: 'department'}});
view = render(); assert.equal(treeProps(view).query,'department'); // filtering belongs to shared TreeView; browser test verifies rendered filtering
view = render({busy: true}); assert(leaf(view,'Fresh Department').disabled);
view = render({error: 'Database unavailable'}); assert(nodes(view).some((item) => item.props?.role === 'alert' && text(item) === 'Database unavailable'));
console.log('PASS saved-design tree adapter selected page, open, refresh, new, query, busy and error states.');
// Exercise both sidebar dock groups with fresh page/section data.
const sidebar = harness();
const ToolsPanel = load('src/components/tools/ToolsPanel.tsx', {
  react: sidebar.react, 'react/jsx-runtime': {jsx, jsxs: jsx},
  './SavedPagesPanel': {default: Panel, __esModule: true},
  '../../model/relatedDesignPlan': {designChoices:()=>[]},
  '../../model/designerRootRules': {isRootKind: value => ['Page','Popup','Component','Drawer'].includes(value)},
  '../../lib/dnd': {startDrag: () => {}}, '../inspector/shared': {SearchBox: () => null},
  '../ui/icons': {Icon: () => null}, '../ui/TreeView': {default: TreeView, __esModule: true},
  '../layout/DockPinButton': {default: () => null, __esModule: true},
}).default;
const doc = {pages: [], schemas: {tables: {tables: []}}};
const sidebarProps = {doc, savedPages: props, can: {tabControl: true, pageList: true, section: true, control: true},
  selectedSectionId: null, selectedSectionName: null, sectionsBlocked: false, selectedDbColumn: null,
  onTool: () => {}, onOpenSchemas: () => {}, onSelectDbColumn: () => {}, onAddDbColumn: () => {}, onAddAllDbColumns: () => {}};
const renderSidebar = (patch = {}) => {
  // Render again to observe state changes made by contextual effects.
  const render = () => sidebar.render(() => ToolsPanel({...sidebarProps, ...patch}));
  render(); return render();
};
const tabs = (view) => nodes(view).filter((item) => item.props?.role === 'tab');
const activeTabs = (view) => tabs(view).filter((item) => item.props['aria-selected']).map(text);
const panel = (view) => nodes(view).filter((item) => item.props?.role === 'tabpanel');
const clickTab = (view, label) => tabs(view).find((item) => (text(item) === label || (item.props?.className?.includes('design-entry') && text(item.props.children[0]) === label))).props.onClick();
let tools = renderSidebar();
assert.deepEqual(tabs(tools).map(text), ['Modules', 'Pages', 'UI Structure', 'DbColumn']);
assert.deepEqual(activeTabs(tools), ['Modules', 'UI Structure']);
assert.deepEqual(panel(tools).map(item=>item.props['aria-label']), ['Modules', 'UI Structure']);
assert.equal(nodes(tools).find((item) => item.type === Panel).props.pages, fixture);
tools = renderSidebar({selectedSectionId: 'fresh-section'});
assert.deepEqual(activeTabs(tools), ['Modules', 'DbColumn']);
clickTab(tools,'Pages'); tools=renderSidebar({selectedSectionId:'fresh-section'});assert.deepEqual(activeTabs(tools), ['Pages', 'DbColumn']);assert.equal(nodes(tools).find(item=>item.type===Panel).props.view,'pages');
clickTab(tools, 'UI Structure');
tools = renderSidebar({selectedSectionId: 'fresh-section'});
assert.deepEqual(activeTabs(tools), ['Pages', 'UI Structure']);
assert.deepEqual(panel(tools).map(item=>item.props['aria-label']), ['Pages', 'UI Structure']);
assert(nodes(tools).some((item) => item.type === TreeView && item.props.items.some(node => node.label === 'SectionDetail')));
clickTab(tools, 'DbColumn');
tools = renderSidebar({selectedSectionId: 'fresh-section'});
assert.deepEqual(activeTabs(tools), ['Pages', 'DbColumn']);
assert.deepEqual(panel(tools).map(item=>item.props['aria-label']), ['Pages', 'DbColumn']);
tools = renderSidebar();
assert.deepEqual(activeTabs(tools), ['Pages', 'UI Structure']);
tools = renderSidebar({selectedSectionId: 'second-section'});
assert.deepEqual(activeTabs(tools), ['Pages', 'DbColumn']);
clickTab(tools, 'Modules');
tools = renderSidebar({selectedSectionId: 'second-section'});
assert.deepEqual(activeTabs(tools), ['Modules', 'DbColumn']);
assert.equal(nodes(tools).find((item) => item.type === Panel).props.onOpen, props.onOpen);
assert.deepEqual(doc.pages, []);
console.log('PASS two independent dock tab groups, existing tool context switching, unchanged page callbacks and document.');
const c = harness();
const requests = [];
const { useSavedPageCatalog } = load('src/hooks/useSavedPageCatalog.ts', {react: c.react,
  '../api/designerApi': { designerApi: {designs: () => new Promise((resolve, reject) => requests.push({resolve, reject}))}},
  '../util/httpClient': { getApiFailure: (failure) => ({message: failure.message}) }});
(async () => {
  let catalog = c.render(useSavedPageCatalog);
  const older = catalog.refresh(); const newer = catalog.refresh();
  requests[1].resolve(fixture); await newer;
  requests[0].resolve([]); await older;
  catalog = c.render(useSavedPageCatalog);
  assert.deepEqual(catalog.pages, fixture); assert.equal(catalog.loading, false);
  const failed = catalog.refresh(); requests[2].reject(new Error('SQL unavailable')); await failed;
  catalog = c.render(useSavedPageCatalog);
  assert.deepEqual(catalog.pages, fixture); assert.equal(catalog.error, 'SQL unavailable');
  const retry = catalog.refresh(); requests[3].resolve([]); await retry;
  catalog = c.render(useSavedPageCatalog);
  assert.equal(catalog.error, ''); assert.deepEqual(catalog.pages, []);
  console.log('PASS latest request wins, API error retains previous list, retry clears error.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
