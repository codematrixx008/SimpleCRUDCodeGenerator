const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { JSDOM } = require('jsdom');
const React = require('react');
const { act } = React;

// Initialize ReactDOM input-event support before the esbuild bundle loads ReactDOM.
const eventDetectionDom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'http://localhost', pretendToBeVisual: true });
global.window = eventDetectionDom.window;
global.document = eventDetectionDom.window.document;
const { createRoot } = require('react-dom/client');

const client = path.resolve(__dirname, '..');
const compiled = buildSync({
  absWorkingDir: client,
  stdin: {
    contents: [
      "export { BsToastProvider } from './packages/my-bs-controls/src/components/controls/basecontrol/BsToast';",
      "export { GridExportDialog } from './src/framework/export/GridExportDialog';",
      "export { exportRequest, initialExportDates } from './src/framework/export/exportRequest';",
      "export { BsGridToolbar } from './packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/toolbar/BsGridToolbar';",
      "export { mapListSearchScope } from './src/framework/search/topNav/adapters/buildSearchScope';",
    ].join('\n'),
    resolveDir: client, loader: 'ts',
  },
  alias: { 'my-bs-controls': './packages/my-bs-controls/src' },
  loader: { '.css': 'empty' },
  define: { 'import.meta.env': '{}' },
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  jsx: 'automatic',
  bundle: true, platform: 'node', format: 'cjs', write: false,
}).outputFiles[0].text;
const bundle = { exports: {} };
new Function('module', 'exports', 'require', compiled)(bundle, bundle.exports, require);
const { BsToastProvider, GridExportDialog, BsGridToolbar, exportRequest, initialExportDates, mapListSearchScope } = bundle.exports;


const baseQuery = {
  page: 2, pageSize: 25, search: 'Priya',
  sort: [{ columnId: '83703', direction: 'desc' }],
  filters: { columns: { '83708': { selectedValues: ['1'] } }, advanced: { id: 'grid', combinator: 'and', rules: [] } },
};
const query = mapListSearchScope(baseQuery, {
  text: 'Employees', criteria: {
    id: 'navbar', combinator: 'or', rules: [
      { id: 'name', columnId: '83702', operator: 'contains', value: 'Priya' },
    ],
  },
}, 'gridId');
const grid = { gridId: 1010, contextIds: {}, query, selectedIds: ['2', '1'], dateRangeLabel: 'Last updated' };

test('date preset and wrapped request preserve the effective GridId query', () => {
  const dates = initialExportDates('Asia/Kolkata', new Date('2026-11-18T20:00:00Z'));
  assert.deepEqual(dates, { FromDate: '2026-11-13', ToDate: '2026-11-19' });

  const result = exportRequest(grid, 'Asia/Kolkata', 'xlsx', true, dates);
  assert.deepEqual(result.SelectedRowIds, ['2', '1']);
  assert.equal(result.Scope, 'selected');
  assert.deepEqual(result.DateRange, dates);
  assert.deepEqual(result.GridQuery.Sort, [{ ColumnId: 83703, Direction: 'desc' }]);
  assert.deepEqual(result.GridQuery.Filters.Columns['83708'].SelectedValues, ['1']);
  assert.equal(result.GridQuery.Search, '');
  assert.equal(result.GridQuery.Criteria.Advanced.Rules[0].ColumnId, 83702);
  assert.equal(result.GridQuery.PageNumber, 3);
  assert.equal(result.GridQuery.TimeZone, 'Asia/Kolkata');
  assert.ok(!Object.hasOwn(result.GridQuery, 'ColumnIds'));

  const all = exportRequest(grid, 'UTC', 'pdf', false);
  assert.equal(all.Scope, 'allMatching');
  assert.ok(!Object.hasOwn(all, 'SelectedRowIds') && !Object.hasOwn(all, 'DateRange'));
});

test('popup confirmation, date controls, selected defaults and four toolbar actions', async () => {
  const dom = eventDetectionDom;
  // JSDOM has no layout engine. Supply visible-anchor geometry so the real
  // clipped-anchor policy does not dismiss every option popup immediately.
  dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
    return { x: 10, y: 50, left: 10, top: 50, right: 330, bottom: 76, width: 320, height: 26, toJSON() {} };
  };
  dom.window.HTMLElement.prototype.getClientRects = function () {
    return this.isConnected && !this.closest('[hidden]') ? [this.getBoundingClientRect()] : [];
  };
  Object.defineProperty(dom.window.document.documentElement, 'clientWidth', { value: 1024, configurable: true });
  Object.defineProperty(dom.window.document.documentElement, 'clientHeight', { value: 768, configurable: true });
  const restore = new Map();
  for (const [key, value] of Object.entries({
    window: dom.window, document: dom.window.document,
    HTMLElement: dom.window.HTMLElement, Element: dom.window.Element,
    Node: dom.window.Node, HTMLInputElement: dom.window.HTMLInputElement,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    MutationObserver: dom.window.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    restore.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const actualFetch = globalThis.fetch;
  const outbound = [];
  const clicks = [];
  dom.window.HTMLAnchorElement.prototype.click = function () { clicks.push(this.download); };
  globalThis.fetch = async (url, init) => {
    if (url === '/api/auth/antiforgery') return Response.json({ token: 'test-csrf' });
    assert.equal(url, '/api/exports/download');
    assert.equal(init.headers.get('X-CSRF-Token'), 'test-csrf');
    outbound.push(JSON.parse(init.body));
    return new Response('fixture', { headers: { 'Content-Disposition': 'attachment; filename=records.xlsx' } });
  };

  const root = createRoot(document.querySelector('#app'));
  const render = node => act(() => root.render(React.createElement(BsToastProvider, null, node)));
  try {
    const menu = { current: [] };
    const formats = [];
    await render(React.createElement(BsGridToolbar, {
      title: 'Employee', state: null, columns: [], gridRef: { current: null }, menuItemsRef: menu,
      onAdd: () => {}, onEdit: () => {}, onDelete: () => {},
      onDownloadExport: value => formats.push(value),
      visibleQuickActions: 11,
    }));
    for (const label of ['Export CSV', 'Export Excel', 'Export PDF', 'Export…']) {
      const action = menu.current.find(item => item.label === label);
      assert.ok(action, label);
      await act(() => action.onClick());
    }
    assert.deepEqual(formats, ['csv', 'xlsx', 'pdf', undefined]);

    let closed = 0;
    await render(React.createElement(GridExportDialog, { key: 'employee', grid, format: 'xlsx', timeZone: 'UTC', onClose: () => closed++ }));
    const dialog = document.querySelector('[role="dialog"]');
    assert.ok(dialog);
    assert.equal(dialog.getAttribute('aria-modal'), 'true');
    assert.equal(document.activeElement, dialog);
    assert.equal(document.querySelector('input[type=checkbox]').checked, true);
    assert.match(document.querySelector('fieldset').textContent, /Last 7 days/);
    assert.equal(outbound.length, 0);
    await act(() => document.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(outbound[0].Format, 'xlsx');
    assert.deepEqual(outbound[0].SelectedRowIds, ['2', '1']);
    assert.ok(outbound[0].DateRange.FromDate);
    assert.deepEqual(clicks, ['records.xlsx']);
    assert.equal(closed, 1);

    const emptyGrid = { ...grid, gridId: 1011, dateRangeLabel: undefined, selectedIds: [] };
    await render(React.createElement(GridExportDialog, { key: 'department', grid: emptyGrid, timeZone: 'UTC', onClose: () => closed++ }));
    const check = document.querySelector('input[type=checkbox]');
    assert.equal(check.checked, false);
    assert.equal(check.disabled, true);
    assert.equal(document.querySelector('fieldset'), null);
    await act(() => document.querySelector('button[type=button]').click());
    assert.equal(outbound.length, 1);
    assert.equal(closed, 2);

    await render(React.createElement(GridExportDialog, { key: 'custom', grid, timeZone: 'UTC', onClose: () => closed++ }));
    const scope = document.querySelector('input[type=checkbox]');
    await act(() => scope.click());
    const changeDropdown = async (container, label) => {
      await act(async () => {
        container.querySelector('[aria-haspopup="listbox"]').click();
        await new Promise(resolve => setTimeout(resolve, 30));
      });
      const option = [...document.querySelectorAll('[role="option"]')]
        .find(item => item.textContent === label);
      assert.ok(option, `Dropdown option: ${label}`);
      await act(() => option.click());
    };
    await changeDropdown(document.querySelector('form'), 'PDF');
    await changeDropdown(document.querySelector('fieldset'), 'Custom range');
    assert.equal(document.querySelector('input[type=date]').disabled, false);
    const setDate = (input, value) => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, value);
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      input.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    };
    const submit = () => document.querySelector('form').dispatchEvent(
      new dom.window.Event('submit', { bubbles: true, cancelable: true }),
    );
    const [from, to] = document.querySelectorAll('input[type=date]');
    await act(() => setDate(from, '2024-03-02'));
    await act(() => setDate(to, '2024-03-01'));
    await act(submit);
    assert.equal(outbound.length, 1);
    assert.match(document.querySelector('[role=alert]').textContent, /dates in order/);
    await act(() => setDate(from, '2024-02-29'));
    await act(submit);
    assert.deepEqual(outbound[1].DateRange, { FromDate: '2024-02-29', ToDate: '2024-03-01' });
    await changeDropdown(document.querySelector('fieldset'), 'All dates');
    assert.equal(document.querySelector('input[type=date]').disabled, true);
    await act(() => document.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(outbound[2].Format, 'pdf');
    assert.equal(outbound[2].Scope, 'allMatching');
    assert.ok(!Object.hasOwn(outbound[2], 'DateRange') && !Object.hasOwn(outbound[2], 'SelectedRowIds'));
  } finally {
    await act(() => root.unmount());
    globalThis.fetch = actualFetch;
    for (const [key, descriptor] of restore) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    dom.window.close();
  }
});
