const assert = require('node:assert/strict');
const path = require('node:path');
const { test, after } = require('node:test');
const { buildSync } = require('esbuild');
const { JSDOM } = require('jsdom');
const { act, createElement: h } = require('react');

// ReactDOM detects native input events when it loads.
const eventDetectionDom = new JSDOM('<div id="root"></div>', {
  url: 'http://localhost', pretendToBeVisual: true,
});
global.window = eventDetectionDom.window;
global.document = eventDetectionDom.window.document;
global.HTMLElement = eventDetectionDom.window.HTMLElement;
global.Element = eventDetectionDom.window.Element;
global.Node = eventDetectionDom.window.Node;
global.getComputedStyle = eventDetectionDom.window.getComputedStyle.bind(eventDetectionDom.window);
global.MutationObserver = eventDetectionDom.window.MutationObserver;
const { createRoot } = require('react-dom/client');
// Floating UI selects its browser lifecycle hooks when the bundle initializes.
after(() => eventDetectionDom.window.close());

const { renderToStaticMarkup } = require('react-dom/server');

const client = path.resolve(__dirname, '..');
const compiled = buildSync({
  absWorkingDir: client,
  stdin: {
    contents: [
      "export { BsInputControl, BsCheckboxControl, BsRadioButtonControl, BsFieldScope, BsExactNumberInputControl, BsImageUploadControl, BsEntityLookupControl, BsEntityLookupProvider, getBsNativeInputType, schemaToFieldDefinitions, bsValidateModel } from 'my-bs-controls';",
      "export { BsControlProvider, BsMessagesProvider, BsComboboxControl, BsDropdownControl, BsAccordion, BsSplitPane, BsRecordPreviewRelatedList } from 'my-bs-controls';",
      "export { BsDateInputControl, BsTimeInputControl, BsDateTimeInputControl, BsSelectControl, BsDateRangeControl, getBsDateRangeError, BsFilePreviewControl, BsAvatar, BsStatusIndicator, BsTextAreaControl, BsFileUploadControl, BsNumberInputControl } from 'my-bs-controls';",
      "export { resolveSchemaControlProps } from './packages/my-bs-controls/src/components/controls/basecontrol/BsCommon/BsFormBinding';",
      "export { normalizeSchemaFormField } from './packages/my-bs-controls/src/forms/normalizeSchemaFormField';",
    ].join('\n'),
    resolveDir: client,
    loader: 'ts',
  },
  loader: { '.css': 'empty' },
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  jsx: 'automatic',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
}).outputFiles[0].text;
const bundle = { exports: {} };
new Function('module', 'exports', 'require', compiled)(bundle, bundle.exports, require);
const {
  BsInputControl, BsCheckboxControl, BsRadioButtonControl, BsFieldScope,
  BsExactNumberInputControl, BsImageUploadControl, BsEntityLookupControl, BsEntityLookupProvider,
  getBsNativeInputType, schemaToFieldDefinitions, bsValidateModel,
  resolveSchemaControlProps, normalizeSchemaFormField,
  BsControlProvider, BsMessagesProvider, BsComboboxControl, BsDropdownControl, BsAccordion, BsSplitPane, BsRecordPreviewRelatedList,
  BsDateInputControl, BsTimeInputControl, BsDateTimeInputControl, BsSelectControl, BsDateRangeControl, getBsDateRangeError, BsFilePreviewControl, BsAvatar, BsStatusIndicator,
  BsTextAreaControl, BsFileUploadControl, BsNumberInputControl,
} = bundle.exports;

function markup(element) {
  const html = renderToStaticMarkup(element);
  const dom = new JSDOM(html);
  assert.doesNotMatch(html, /\bcontroltype=/i, 'controlType must be consumed before DOM rendering');
  return dom.window.document;
}

async function withDom(run) {
  // Portals and React event detection share one document, as in a mounted app.
  const dom = eventDetectionDom;
  // JSDOM has no layout. Supply visible anchor geometry for the real popup
  // clipping policy; selection, keyboard and callback assertions remain real.
  dom.window.HTMLElement.prototype.getBoundingClientRect = () => ({
    x: 20, y: 20, top: 20, left: 20, right: 240, bottom: 48,
    width: 220, height: 28, toJSON() { return this; },
  });
  dom.window.HTMLElement.prototype.getClientRects = function () {
    return this.isConnected && !this.closest('[hidden], [aria-hidden="true"]')
      ? [this.getBoundingClientRect()]
      : [];
  };
  Object.defineProperties(dom.window.document.documentElement, {
    clientWidth: { value: 1024 },
    clientHeight: { value: 768 },
  });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    MutationObserver: dom.window.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = new Map();
  for (const [key, value] of Object.entries(globals)) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  }
  const root = createRoot(document.getElementById('root'));
  try {
    await run(element => act(async () => root.render(element)), dom.window);
  } finally {
    await act(async () => root.unmount());
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

test('direct JSX literals and legacy input props render without an enclosing schema', () => {
  for (const [alias, inputType] of [
    ['TXT', 'text'], ['PWD', 'password'], ['EML', 'email'],
    ['TEL', 'tel'], ['URL', 'url'], ['SRH', 'search'],
  ]) {
    assert.equal(markup(h(BsInputControl, { controlType: alias })).querySelector('input').type, inputType);
    assert.equal(getBsNativeInputType(alias), inputType);
  }
  assert.equal(getBsNativeInputType('DAT'), 'date');
  assert.equal(getBsNativeInputType('CHK'), 'checkbox');
  assert.equal(markup(h(BsInputControl, { type: 'tel' })).querySelector('input').type, 'tel');
  assert.equal(markup(h(BsInputControl, { controlType: 'ROV' })).querySelector('input').readOnly, true);
  assert.equal(markup(h(BsRadioButtonControl, { controlType: 'RAD', name: 'consent' })).querySelector('input').type, 'radio');
});

test('one alias-only schema drives rendered input and unmounted validation', () => {
  const email = { ColumnName: 'email', ColumnHeader: 'Email', ControlType: 'EML', IsRequired: true, Length: 80 };
  const schema = [email, { ColumnName: 'active', ColumnHeader: 'Active', ControlType: 'CHK' }];
  const document = markup(h(BsFieldScope, { schema }, h(BsFieldScope, null,
    h(BsInputControl, { fieldName: 'email' }),
    h(BsCheckboxControl, { fieldName: 'active', checked: true }),
  )));
  assert.equal(document.querySelector('input[type=email]').maxLength, 80);
  assert.equal(document.querySelector('input[type=checkbox]').checked, true);
  const fields = schemaToFieldDefinitions(schema);
  assert.equal(bsValidateModel({ email: 'invalid', active: false }, { fields }).errorList[0].rule, 'email');
  assert.equal(bsValidateModel({ email: 'employee@example.com', active: false }, { fields }).isValid, true);

  const legacy = { ColumnName: 'email', ColumnHeader: 'Email', ComponentType: 'Textbox',
    InputType: 'email', IsRequired: true, Length: 80 };
  assert.deepEqual(schemaToFieldDefinitions([email]), schemaToFieldDefinitions([legacy]));
  assert.equal(normalizeSchemaFormField(legacy), legacy);
});

test('incompatible aliases produce actionable diagnostics while equivalent selectors coexist', () => {
  const schema = normalizeSchemaFormField({ ColumnName: 'email', ColumnHeader: 'Email', ControlType: 'EML' });
  assert.equal(resolveSchemaControlProps({ controlType: 'EML', type: 'email' }, 'text', schema).type, 'email');
  assert.throws(() => resolveSchemaControlProps({ controlType: 'TXT' }, 'text', schema), /TXT.*EML.*email/);
  assert.throws(() => resolveSchemaControlProps({ controlType: 'FUP', fieldName: 'email' }, 'text'), /FUP.*unsupported.*email/);
  assert.throws(() => resolveSchemaControlProps({ controlType: 'EMA', fieldName: 'email' }, 'text'), /Unknown.*EMA.*email/);
  assert.throws(() => resolveSchemaControlProps({ controlType: 'EML', type: 'text', fieldName: 'email' }, 'text'), /conflicts.*text.*email/);
  assert.throws(() => normalizeSchemaFormField({ ColumnName: 'email', ControlType: 'EML', InputType: 'tel' }), /EML.*InputType.*tel/);
  assert.throws(() => normalizeSchemaFormField({ ColumnName: 'time', ControlType: 'TIM', ValueKind: 'instant' }), /TIM.*ValueKind.*instant/);

  assert.equal(resolveSchemaControlProps({ controlType: 'DDL' }, 'dropdown').type, 'simple');
  assert.equal(resolveSchemaControlProps({ controlType: 'NUM' }, 'number').valueKind, undefined);
  assert.equal(resolveSchemaControlProps({ controlType: 'CUR' }, 'number').valueKind, 'currency');
  assert.equal(resolveSchemaControlProps({ controlType: 'TEL' }, 'text').valueKind, undefined);
});

test('composed exact number, lookup and image controls keep their presentation children', async () => {
  const schema = [
    { ColumnName: 'amount', ColumnHeader: 'Amount', ControlType: 'DEC', ExactNumber: { kind: 'decimal', scale: 3 } },
    { ColumnName: 'region', ColumnHeader: 'Region', ControlType: 'CLK' },
    { ColumnName: 'photo', ColumnHeader: 'Photo', ControlType: 'IUP' },
  ];
  const definitions = { region: { load: async () => [{ id: 4, text: 'North' }] } };
  await withDom(async render => {
    await render(h(BsFieldScope, { schema }, h(BsEntityLookupProvider, { definitions },
      h(BsExactNumberInputControl, { fieldName: 'amount', value: '1.125' }),
      h(BsEntityLookupControl, { fieldName: 'region', entityKey: 'region', inputMode: 'combobox', value: 4 }),
      h(BsImageUploadControl, { fieldName: 'photo' }),
    )));
    assert.equal(document.querySelector('input[name=amount]').value, '1.125');
    assert.equal(document.querySelector('input[role=combobox]').value, 'North');
    assert.ok(document.querySelector('input[type=file]'));
    assert.equal(document.querySelector('[controltype]'), null);
  });
  const fields = schemaToFieldDefinitions(schema);
  assert.equal(bsValidateModel({ amount: '1.1234' }, { fields }).errorList[0].rule, 'exactDecimal');
});

test('switch uses the existing Boolean mode through JSX, schema and legacy callers', async () => {
  for (const props of [{ controlType: 'SWT' }, { styleType: 'switch' }]) {
    assert.ok(markup(h(BsCheckboxControl, props)).querySelector('input[role=switch]'));
  }
  const schema = [{ ColumnName: 'active', ColumnHeader: 'Active', ControlType: 'SWT' }];
  const writes = [];
  await withDom(async render => {
    await render(h(BsFieldScope, {
      schema, form: { values: { active: false }, onFieldChange: (name, value) => writes.push([name, value]) },
    }, h(BsCheckboxControl, { fieldName: 'active' })));
    const input = document.querySelector('input[role=switch]');
    assert.equal(input.checked, false);
    await act(async () => input.click());
    assert.deepEqual(writes, [['active', true]]);
  });
  assert.equal(schemaToFieldDefinitions(schema)[0].kind, 'checkbox');
  assert.throws(() => resolveSchemaControlProps({ controlType: 'SWT', styleType: 'bordered' }, 'checkbox'), /SWT.*conflicts.*styleType/);
});

test('multi-select aliases preserve array selection, popup-only search and clear behavior', async () => {
  const options = [
    { value: '10', label: 'SQL Server' },
    { value: '11', label: 'MySQL' },
    { value: '25', label: 'React' },
  ];
  const schema = [{ ColumnName: 'skills', ColumnHeader: 'Skills', ControlType: 'MCB', IsRequired: true, EmptyValue: null }];
  const fields = schemaToFieldDefinitions(schema);
  assert.equal(bsValidateModel({ skills: [] }, { fields }).errorList[0].rule, 'required');
  assert.equal(bsValidateModel({ skills: ['10'] }, { fields }).isValid, true);

  await withDom(async (render, window) => {
    const writes = [];
    const onFieldChange = (name, value) => {
      assert.equal(name, 'skills');
      writes.push(value);
    };
    const showSchema = values => render(h(BsFieldScope, {
      schema, form: { values, onFieldChange },
    }, h(BsDropdownControl, { fieldName: 'skills', options })));
    const click = selector => act(async () => document.querySelector(selector).click());
    const choose = label => act(async () => {
      [...document.querySelectorAll('[role=option]')].find(item => item.textContent.trim() === label).click();
    });
    const search = () => document.querySelector('input[aria-label="Search Skills"]');
    const setSearch = value => act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(search(), value);
      search().dispatchEvent(new window.Event('input', { bubbles: true }));
    });

    await showSchema({});
    await click('[aria-haspopup=listbox]');
    assert.ok(search().closest('[role=listbox]'));
    await setSearch('sQL');
    assert.deepEqual([...document.querySelectorAll('[role=option]')].map(item => item.textContent.trim()), ['SQL Server', 'MySQL']);
    await choose('SQL Server');
    assert.deepEqual(writes.at(-1), ['10']);
    await showSchema({ skills: writes.at(-1) });
    assert.equal(search().value, '');
    await setSearch('rea');
    await choose('React');
    assert.deepEqual(writes.at(-1), ['10', '25']);
    await showSchema({ skills: writes.at(-1) });
    await setSearch('sql');
    await setSearch('');
    assert.deepEqual(writes, [['10'], ['10', '25']]);
    await click('[aria-label="Clear Skills"]');
    assert.deepEqual(writes.at(-1), []);

    await render(h(BsDropdownControl, { controlType: 'MCB', label: 'Skills', options }));
    await click('[aria-haspopup=listbox]');
    assert.ok(search().closest('[role=listbox]'));

    for (const props of [{ controlType: 'MSL' }, { type: 'select2' }]) {
      await render(h(BsDropdownControl, {
        key: Object.keys(props)[0], label: 'Skills', options, ...props,
        onChange: value => writes.push(value),
      }));
      await click('[aria-haspopup=listbox]');
      assert.equal(search(), null);
      await choose('MySQL');
      assert.deepEqual(writes.at(-1), ['11']);
    }
  });
  assert.throws(() => resolveSchemaControlProps({ controlType: 'MCB', searchableDropdown: true }, 'dropdown'), /MCB.*conflicts.*searchableDropdown/);
});

test('presentation aliases use existing accordion, split pane and preview list contracts', async () => {
  await withDom(async (render, window) => {
    const items = [
      { key: 'general', title: 'General', content: 'General settings' },
      { key: 'advanced', title: 'Advanced', content: 'Advanced settings' },
    ];
    const expanded = () => [...document.querySelectorAll('[data-control-type=ACC] [role=button]')]
      .map(header => header.getAttribute('aria-expanded'));
    await render(h(BsAccordion, { controlType: 'ACC', items }));
    assert.deepEqual(expanded(), ['false', 'false']);
    await act(async () => document.querySelectorAll('[data-control-type=ACC] [role=button]')[0].click());
    assert.deepEqual(expanded(), ['true', 'false']);
    await act(async () => document.querySelectorAll('[data-control-type=ACC] [role=button]')[1].click());
    assert.deepEqual(expanded(), ['false', 'true']);
    await render(h(BsAccordion, { key: 'multiple', controlType: 'ACC', items, defaultOpenKeys: ['general'], multiple: true }));
    await act(async () => document.querySelectorAll('[data-control-type=ACC] [role=button]')[1].click());
    assert.deepEqual(expanded(), ['true', 'true']);

    await render(h(BsSplitPane, { controlType: 'SPL' }, h('span', null, 'Left'), h('span', null, 'Right')));
    const pane = document.querySelector('[data-control-type=SPL]');
    assert.equal(pane.style.gridTemplateColumns, '300px 8px 1fr');
    assert.equal(pane.children[0].textContent, 'Left');
    assert.equal(pane.children[2].textContent, 'Right');
    pane.getBoundingClientRect = () => ({ left: 0, width: 800 });
    await act(async () => {
      pane.children[1].dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, clientX: 300 }));
      pane.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true, clientX: 50 }));
    });
    assert.equal(pane.style.gridTemplateColumns, '160px 8px 1fr');

    let loadMore = 0;
    const listProps = {
      controlType: 'LST', items: [{ id: '7', label: 'Related record', status: 'Open' }],
      totalCount: 2, nextCursor: 'next', onLoadMore: () => loadMore++,
    };
    await render(h(BsRecordPreviewRelatedList, listProps));
    const list = document.querySelector('[data-control-type=LST]');
    assert.match(list.textContent, /1 of 2 items/);
    assert.equal(list.querySelector('li small').textContent, 'Open');
    await act(async () => list.querySelector('button').click());
    assert.equal(loadMore, 1);
    await render(h(BsRecordPreviewRelatedList, { ...listProps, loading: true }));
    assert.equal(list.querySelector('button').disabled, true);
    await render(h(BsRecordPreviewRelatedList, { ...listProps, items: [], totalCount: 0, nextCursor: null }));
    assert.match(list.textContent, /No related items/);
    assert.equal(list.querySelector('button'), null);
    assert.equal(document.querySelector('[controltype]'), null);
  });
});

test('date range validates civil dates and submits one schema-bound field', async () => {
  const schema = [{ ColumnName: 'period', ColumnHeader: 'Period', ControlType: 'DRG', IsRequired: true }];
  const fields = schemaToFieldDefinitions(schema);
  const valid = { from: '2024-02-29', to: '2024-03-01' };
  assert.equal(bsValidateModel({ period: valid }, { fields }).isValid, true);
  for (const bad of [null, { from: '', to: '2024-03-01' }, { ...valid, from: '2026-02-29' }, { ...valid, to: '2024-02-01' }]) {
    assert.equal(bsValidateModel({ period: bad }, { fields }).isValid, false);
  }
  assert.equal(getBsDateRangeError(null), undefined);
  assert.equal(getBsDateRangeError({ from: '2024-03-01', to: '2024-03-01' }), undefined);

  const writes = [];
  await withDom(async (render, window) => {
    const show = (value, settings = {}) => render(h(BsFieldScope, {
      schema: [{ ...schema[0], ...settings }],
      form: { values: { period: value }, onFieldChange: (name, next) => writes.push([name, next]) },
    }, h(BsDateRangeControl, { fieldName: 'period' })));
    await show(valid);
    const [from, to] = document.querySelectorAll('input[type=date]');
    assert.equal(from.value, valid.from);
    assert.equal(to.value, valid.to);
    assert.equal(from.required, true);
    const setDate = async (input, value) => act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    await setDate(to, '');
    assert.deepEqual(writes.pop(), ['period', { from: valid.from, to: '' }]);
    await show({ from: valid.from, to: '' });
    await setDate(from, '');
    assert.deepEqual(writes.pop(), ['period', null]);
    await show(valid, { IsReadOnly: true });
    assert.equal(from.readOnly, true);
    assert.equal(to.readOnly, true);
  });
});

test('JSON formatting writes through binding and preserves large numbers and duplicate keys', async () => {
  const schema = [{ ColumnName: 'json', ColumnHeader: 'JSON', ControlType: 'JSE', EmptyValue: null }];
  const fields = schemaToFieldDefinitions(schema);
  assert.equal(bsValidateModel({ json: '"plain string"' }, { fields }).errorList[0].rule, 'jsonObjectOrArray');
  assert.equal(bsValidateModel({ json: null }, { fields }).isValid, true);
  const writes = [];
  await withDom(async render => {
    const show = (value, readOnly = false) => render(h(BsFieldScope, {
      schema: [{ ...schema[0], IsReadOnly: readOnly }],
      form: { values: { json: value }, onFieldChange: (name, next) => writes.push([name, next]) },
    }, h(BsTextAreaControl, { fieldName: 'json' })));
    const format = () => [...document.querySelectorAll('button')].find(button => button.textContent === 'Format JSON');
    await show('{"a":9007199254740999,"a":[1e2,{}]}');
    await act(async () => format().click());
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0], ['json', '{\n  "a": 9007199254740999,\n  "a": [\n    1e2,\n    {}\n  ]\n}']);
    await show('[');
    await act(async () => format().click());
    assert.match(document.querySelector('[role=alert]').textContent, /valid JSON object or array/);
    assert.equal(writes.length, 1);
    await show('{}', true);
    assert.equal(format().disabled, true);
    assert.equal(document.querySelector('textarea').hasAttribute('jsoneditor'), false);
  });
});

test('spin buttons and keyboard both update the schema-bound number and honor limits', async () => {
  const schema = [{ ColumnName: 'age', ColumnHeader: 'Age', ControlType: 'SPN', Min: 0, Max: 10, Step: 2 }];
  const writes = [];
  await withDom(async (render, window) => {
    const show = (value, readOnly = false) => render(h(BsFieldScope, {
      schema: [{ ...schema[0], IsReadOnly: readOnly }],
      form: { values: { age: value }, onFieldChange: (name, next) => writes.push([name, next]) },
    }, h(BsNumberInputControl, { fieldName: 'age' })));
    const increase = () => document.querySelector('button[aria-label="Increase value"]');
    await show(9);
    await act(async () => increase().click());
    assert.deepEqual(writes.pop(), ['age', 10]);
    await show(10);
    assert.equal(increase().disabled, true);
    await act(async () => document.querySelector('input').dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    ));
    assert.deepEqual(writes.pop(), ['age', 8]);
    await show(8, true);
    assert.equal(increase().disabled, true);
    assert.equal(document.querySelector('button[aria-label="Decrease value"]').disabled, true);
  });
  assert.equal(markup(h(BsNumberInputControl, { showControls: true })).querySelector('.bs-number-spin-actions'), null);
});

test('drop zone reuses browse restrictions in the document schema', async () => {
  const schema = [{
    ColumnName: 'attachment', ColumnHeader: 'Attachment', ControlType: 'DRZ',
    Accept: '.pdf,application/pdf', MaxSizeBytes: 20,
  }];
  const files = [], errors = [];
  await withDom(async (render, window) => {
    const show = (disabled = false) => render(h(BsFieldScope, {
      schema, form: { values: {}, onFieldChange: (_name, value) => files.push(value) },
    }, h(BsFileUploadControl, { fieldName: 'attachment', disabled, onRejected: error => errors.push(error) })));
    await show();
    const zone = document.querySelector('.bs-file-upload-drop-zone');
    const valid = new window.File(['%PDF-1.7'], 'resume.pdf', { type: 'application/pdf' });
    const invalid = new window.File(['text'], 'resume.txt', { type: 'text/plain' });
    const large = new window.File(['x'.repeat(21)], 'large.pdf', { type: 'application/pdf' });
    const drop = async (...dropped) => act(async () => {
      const event = new window.Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: { files: dropped, types: ['Files'] } });
      zone.dispatchEvent(event);
      assert.equal(event.defaultPrevented, true);
    });
    const browse = async file => act(async () => {
      const input = zone.querySelector('input[type=file]');
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    await drop(invalid);
    await browse(invalid);
    await drop(large);
    await drop(valid, valid);
    assert.deepEqual(files, []);
    assert.equal(errors[0], errors[1]);
    assert.match(errors[2], /too large/);
    assert.match(errors[3], /one file/);
    await drop(valid);
    await browse(valid);
    assert.deepEqual(files, [valid, valid]);
    await show(true);
    await drop(valid);
    assert.deepEqual(files, [valid, valid]);
  });
});

test('previews only load on open and reject unexpected content; Avatar and Status show text fallbacks', async () => {
  const requests = [];
  await withDom(async (render, window) => {
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; };
    const loadFile = signal => {
      requests.push(signal);
      return Promise.resolve(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    };
    const action = label => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === label);
    await render(h('main', null,
      h(BsFilePreviewControl, { controlType: 'FPR', fileName: 'Resume.pdf', loadFile }),
      h(BsFilePreviewControl, { controlType: 'IPR', fileName: 'Photo.jpg', loadFile: () =>
        Promise.resolve(new Blob(['sample'], { type: 'image/jpeg' })) }),
      h(BsFilePreviewControl, { controlType: 'IPR', fileName: 'Other.jpg', loadFile: () =>
        Promise.resolve(new Blob(['html'], { type: 'text/html' })) }),
      h(BsAvatar, { controlType: 'AVT', name: 'Priya Rao', src: '/photo.jpg' }),
      h(BsStatusIndicator, { controlType: 'STS', label: 'Active', tone: 'success' }),
    ));
    assert.equal(requests.length, 0);
    await act(async () => action('Preview PDF').click());
    assert.equal(document.querySelector('dialog').open, true);
    const originalUrl = document.querySelector('object[type="application/pdf"]').data;
    assert.match(originalUrl, /^blob:/);
    await act(async () => action('Close').click());
    assert.equal(requests[0].aborted, true);
    assert.equal(document.querySelector('dialog'), null);
    await act(async () => action('Preview PDF').click());
    assert.notEqual(document.querySelector('object').data, originalUrl);
    await act(async () => action('Close').click());
    const [validImage, invalidImage] = [...document.querySelectorAll('button')]
      .filter(button => button.textContent.trim() === 'Preview image');
    await act(async () => validImage.click());
    assert.match(document.querySelector('dialog img').src, /^blob:/);
    await act(async () => action('Close').click());
    await act(async () => invalidImage.click());
    assert.match(document.querySelector('dialog [role=alert]').textContent, /could not be previewed/);
    assert.equal(document.querySelector('dialog img'), null);
    await act(async () => document.querySelector('.bs-avatar img').dispatchEvent(new window.Event('error')));
    assert.equal(document.querySelector('.bs-avatar').textContent, 'PR');
    assert.equal(document.querySelector('.bs-status-indicator').textContent, 'Active');
  });
});


test('V7 standard bound selection dispatches exactly once and preserves explicit standalone options', async () => {
  const schema = [{ ColumnName: 'choice', ColumnHeader: 'Choice', ControlType: 'DRP', SourceKey: 'Department' }];
  const calls = [];
  const options = [{ value: '1', label: 'Accounts' }, { value: '2', label: 'Sales' }];
  const slots = {
    dropdown: ({controlRef, ...props}) => h(BsDropdownControl, {...props, ref: controlRef, options}),
    combobox: props => h(BsComboboxControl, {...props, options}),
    lookup: props => h(BsEntityLookupControl, {...props, entityKey: 'department'}),
  };
  assert.ok(markup(h(BsDropdownControl,{options})).querySelector('[aria-haspopup=listbox]'));
  await withDom(async render => {
    const ref = {current:null};
    await render(h(BsControlProvider,{defaults:{selectionBindings:slots}}, h(BsFieldScope,{
      schema,form:{values:{choice:'1'},onFieldChange:(name,value)=>calls.push([name,value])}
    },h(BsDropdownControl,{fieldName:'choice',ref,onChange:value=>calls.push(['callback',value])}))));
    assert.ok(ref.current);
    await act(async()=>document.querySelector('[aria-haspopup=listbox]').click());
    await act(async()=>[...document.querySelectorAll('[role=option]')].find(x=>x.textContent.trim()==='Sales').click());
    assert.deepEqual(calls,[['choice','2'],['callback','2']]);
  });
});

test('V7 schema static multi-select localizes choices without application bindings', async () => {
  const schema=[{ColumnName:'areas',ColumnHeader:'Areas',ControlType:'MCB',Options:[{Value:'web',LabelKey:'Web'},{Value:'mobile',LabelKey:'Mobile',Disabled:true}]}];
  await withDom(async render=>{
    const writes=[];
    await render(h(BsMessagesProvider,{translate:(key,fallback)=>({Web:'Localized web',Mobile:'Localized mobile'}[key]??fallback)},h(BsFieldScope,{schema,form:{values:{areas:[]},onFieldChange:(name,value)=>writes.push([name,value])}},h(BsDropdownControl,{fieldName:'areas'}))));
    await act(async()=>document.querySelector('[aria-haspopup=listbox]').click());
    const rows=[...document.querySelectorAll('[role=option]')];
    assert.ok(rows.some(row=>row.textContent.trim()==='Localized mobile'&&row.getAttribute('aria-disabled')==='true'));
    await act(async()=>rows.find(row=>row.textContent.trim()==='Localized web').click());
    assert.deepEqual(writes,[['areas',['web']]]);
  });
});

test('V7 required, read-only and numeric/text limits cannot be weakened by presentation overrides',()=>{
  const text=normalizeSchemaFormField({ColumnName:'name',ColumnHeader:'Name',ControlType:'TXT',IsRequired:true,IsReadOnly:true,Length:30});
  const effective=resolveSchemaControlProps({required:false,readOnly:false,maxLength:50},'text',text);
  assert.equal(effective.required,true);assert.equal(effective.readOnly,true);assert.equal(effective.maxLength,30);
  const number=normalizeSchemaFormField({ColumnName:'number',ColumnHeader:'Number',ControlType:'NUM',Min:0,Max:10});
  const limits=resolveSchemaControlProps({min:-1,max:20},'number',number);
  assert.equal(limits.min,0);assert.equal(limits.max,10);
});

test('Phase 3: searchable dropdown stays open after focus then click; arrow toggles once', async () => {
  await withDom(async (render, window) => {
    const transitions = [];
    const options = [{ value: '1', label: 'Department' }, { value: '2', label: 'Inactive', disabled: true }, { value: '3', label: 'Skill' }];
    const show = (extra = {}) => render(h(BsDropdownControl, { label: 'Department', searchable: true, options,
      onOpenChange: open => transitions.push(open), ...extra }));
    await show();
    const trigger = () => document.querySelector('.bs-dropdown-trigger');
    const arrow = () => document.querySelector('.bs-dropdown-arrow-btn');
    await act(async () => { trigger().focus(); });
    await act(async () => { trigger().click(); });
    assert.equal(trigger().getAttribute('aria-expanded'), 'true');
    assert.deepEqual(transitions, [false, true]);
    await show(); // new callback identity; no extra open notification
    assert.deepEqual(transitions, [false, true]);
    await act(async () => {
      arrow().dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      arrow().click();
    });
    assert.equal(trigger().getAttribute('aria-expanded'), 'false');
    await act(async () => arrow().click()); // keyboard-equivalent activation (no mousedown)
    assert.equal(trigger().getAttribute('aria-expanded'), 'true');
    await show({ disabled: true });
    assert.equal(trigger().getAttribute('aria-expanded'), 'false');
    await show();
    assert.equal(trigger().getAttribute('aria-expanded'), 'false');
  });
});

test('Phase 3: plain dropdown keyboard navigation skips disabled options and commits once', async () => {
  await withDom(async (render, window) => {
    const writes = [];
    await render(h(BsDropdownControl, { label: 'Skill', options: [
      { value: '1', label: 'First' }, { value: '2', label: 'Disabled', disabled: true }, { value: '3', label: 'Third' },
    ], onChange: value => writes.push(value) }));
    const trigger = document.querySelector('.bs-dropdown-trigger');
    const key = name => act(async () => trigger.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })));
    await key('ArrowDown'); await key('ArrowDown'); await key('Enter');
    assert.deepEqual(writes, ['3']);
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  });
});

// Browser hints are independent of application option searches and form values.
test('autocomplete: default, explicit, schema and nested provider precedence render on native inputs', () => {
  const schema = [{ ColumnName: 'email', ColumnHeader: 'Email', ControlType: 'EML', AutoComplete: 'email' }];
  assert.equal(markup(h(BsInputControl, {})).querySelector('input').autocomplete, 'off');
  const wrap = (props, controls) => h(BsControlProvider, { defaults: { autoComplete: 'on' } },
    h(BsFieldScope, { schema, controls }, h(BsInputControl, props)));
  assert.equal(markup(wrap({ fieldName: 'email' })).querySelector('input').autocomplete, 'email');
  assert.equal(markup(wrap({ fieldName: 'email', autoComplete: 'off' })).querySelector('input').autocomplete, 'off');
  assert.equal(markup(wrap({}, { autoComplete: 'tel' })).querySelector('input').autocomplete, 'tel');
  assert.equal(markup(wrap({}, { autoComplete: undefined })).querySelector('input').autocomplete, 'on');
  for (const Control of [BsTextAreaControl, BsNumberInputControl, BsDateInputControl, BsTimeInputControl, BsDateTimeInputControl, BsDateRangeControl, BsSelectControl, BsComboboxControl]) {
    const doc = markup(h(BsControlProvider, { defaults: { autoComplete: 'on' } }, h(Control, { ...(Control === BsSelectControl || Control === BsComboboxControl ? { options: [] } : {}), autoComplete: 'email' })));
    const fields = [...doc.querySelectorAll('input, textarea, select')];
    assert.ok(fields.length, Control.name);
    // JSDOM does not expose the reflected autocomplete property on every control.
    for (const field of fields) assert.equal(field.getAttribute('autocomplete'), field.classList.contains('bs-temporal-picker-native') ? 'off' : 'email');
  }
  const dropdown = markup(h(BsDropdownControl, { options: [], searchableDropdown: true, autoComplete: 'on' }));
  assert.equal(dropdown.querySelector('input').autocomplete, 'on');
});

test('autocomplete: composed exact number and lookup forward owner hint to presentation input', async () => {
  const schema = [
    { ColumnName: 'amount', ColumnHeader: 'Amount', ControlType: 'DEC', ExactNumber: { kind: 'decimal', scale: 3 }, AutoComplete: 'on' },
    { ColumnName: 'region', ColumnHeader: 'Region', ControlType: 'CLK', AutoComplete: 'on' },
  ];
  await withDom(async render => {
    await render(h(BsFieldScope, { schema, controls: { autoComplete: 'off' } }, h(BsEntityLookupProvider, { definitions: { region: { load: async () => [{ id: 4, text: 'North' }] } } },
      h(BsExactNumberInputControl, { fieldName: 'amount', value: '1.125' }),
      h(BsEntityLookupControl, { fieldName: 'region', entityKey: 'region', inputMode: 'combobox', value: 4 }),
    )));
    assert.equal(document.querySelector('input[name=amount]').autocomplete, 'on');
    assert.equal(document.querySelector('input[role=combobox]').autocomplete, 'on');
  });
});
