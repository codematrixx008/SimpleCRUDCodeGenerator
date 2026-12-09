// Pure and source-level regression tests; real keyboard focus traversal belongs to the browser suite.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { test } = require('node:test');
const base = path.resolve(__dirname, '../src/components/controls/basecontrol');
const read = name => fs.readFileSync(path.join(base, name), 'utf8');
const compiled = ts.transpileModule(read('BsCommon/BsKeyboard.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const mod = { exports: {} };
new Function('module', 'exports', compiled.outputText)(mod, mod.exports);
const { resolveBsKeyboardOptions, eligibleOption, handleBsFieldEnter } = mod.exports;
const d = read('BsDropdownControl/BsDropdownControl.tsx');
const c = read('BsComboboxControl/BsComboboxControl.tsx');
test('keyboard defaults and nested false/undefined precedence', () => {
    assert.deepEqual(resolveBsKeyboardOptions(), { enterKeyBehavior: 'default', tabSelectsHighlightedOption: true, escapeClearsValue: false, deleteClearsSelection: true, openOnFocus: false });
    const parent = resolveBsKeyboardOptions({ enterKeyBehavior: 'nextField', openOnFocus: true, tabSelectsHighlightedOption: false });
    assert.equal(resolveBsKeyboardOptions({ openOnFocus: false }, parent).openOnFocus, false);
    assert.equal(resolveBsKeyboardOptions({ tabSelectsHighlightedOption: undefined }, parent).tabSelectsHighlightedOption, false);
    assert.equal(resolveBsKeyboardOptions({}, parent).enterKeyBehavior, 'nextField');
});
test('eligible identity is never a numeric index, disabled, missing, or loading candidate', () => {
    const rows = [{ value: 'b' }, { value: 'a' }, { value: 'c', disabled: true }];
    assert.equal(eligibleOption(rows, 'a'), rows[1]);
    assert.equal(eligibleOption(rows, 'c'), undefined);
    assert.equal(eligibleOption(rows, 'missing'), undefined);
    assert.equal(eligibleOption(rows, 'a', true), undefined);
});
test('nextField skips restricted/hidden/other-dialog fields; last field never submits', () => {
    let focused, prevented = 0, submitted = 0;
    const scope = { requestSubmit() { submitted++; }, querySelectorAll() { return [first, disabled, hidden, other, last]; } };
    const foreign = {};
    const field = (id, flags = {}) => ({ tabIndex: flags.tabIndex ?? 0, matches() { return Boolean(flags.disabled); }, closest(selector) { return selector.includes('[hidden]') ? (flags.hidden ? {} : null) : flags.foreign ? foreign : scope; }, getClientRects() { return flags.hidden ? [] : [{}]; }, ownerDocument: { defaultView: { getComputedStyle: () => ({ visibility: 'visible' }) } }, focus() { focused = id; } });
    const first = field('first'), disabled = field('disabled', { disabled: true }), hidden = field('hidden', { hidden: true }), other = field('other', { foreign: true }), last = field('last');
    const event = target => ({ key: 'Enter', currentTarget: target, nativeEvent: {}, defaultPrevented: false, preventDefault() { prevented++; } });
    handleBsFieldEnter(event(first), 'nextField'); assert.equal(focused, 'last');
    handleBsFieldEnter(event(last), 'nextField'); assert.equal(submitted, 0); assert.equal(prevented, 2);
    handleBsFieldEnter({ ...event(first), nativeEvent: { isComposing: true } }, 'nextField'); assert.equal(prevented, 2);
    handleBsFieldEnter(event(first), 'default'); assert.equal(prevented, 2);
});
test('shared affixes and native input preserve callbacks and skip redundant stop', () => {
    const input = read('BsInputControl/BsInputControl.tsx');
    assert.match(input, /autoComplete, onKeyDown, enterKeyBehavior/);
    assert.match(input, /onKeyDown\?\.\(e\);\s*if \(e.defaultPrevented \|\| e.nativeEvent.isComposing/);
    assert.match(input, /<BsClearInputButton skipTab/);
    assert.match(read('BsCommon/BsInputAffixes.tsx'), /tabIndex=\{skipTab \? -1 : undefined\}/);
});
test('dropdown uses valid selection and leaves Tab traversal native', () => {
    const tab = d.slice(d.indexOf("if (e.key === 'Tab')"), d.indexOf("if (e.key === 'Escape')", d.indexOf("if (e.key === 'Tab')")));
    assert.match(tab, /!isMultiple.*keyboard.tabSelectsHighlightedOption.*candidate.*explicitHighlight/);
    assert.match(tab, /handleSelectOption\(candidate, false\)/);
    assert.doesNotMatch(tab, /e\.preventDefault\(/);
    assert.match(d, /tabIndex=\{disabled \|\| props.readOnly \|\| searchableDropdown \? -1 : 0\}/);
    assert.match(d, /bs-dropdown-arrow-btn" tabIndex=\{-1\}/);
});
test('combobox preserves editing and does not commit an automatic suggestion on Tab', () => {
    assert.match(c, /explicitHighlight && option\) commit\(option.value, false\)/);
    assert.match(c, /if \(restoreFocus\) inputRef.current\?\.focus/);
    assert.match(c, /event.key === 'Delete' && event.altKey/);
    assert.match(c, /eligibleOption\(filtered, activeValue, loading \|\| Boolean\(searchError\)\)/);
});
test('lookup blocks loading/error and stale rows; checkbox and radio route through native change', () => {
    assert.match(read('BsEntityLookupControl/BsLookupTablePopup.tsx'), /!popupOpen \|\| loading \|\| error \|\| !rows.some/);
    for (const n of ['BsCheckboxControl/BsCheckboxControl.tsx','BsRadioButtonControl/BsRadioButtonControl.tsx']) {
        const src = read(n); assert.match(src, /onKeyDown\?\.\(e\);\s*if \(e.defaultPrevented \|\| e.nativeEvent.isComposing\)/); assert.match(src, /onChange\?\.\(e\)/);
    }
});
test('schema and provider use existing configuration, not DOM attributes or a new context', () => {
    assert.match(read('BsCommon/BsControlConfig.tsx'), /resolveBsKeyboardOptions\(defaults, parentDefaults\)/);
    assert.match(read('BsCommon/BsFormBinding.tsx'), /defaultIfMissing\(key, schema.Keyboard\?\.\[key\]\)/);
    assert.match(read('BsDateTimeInputControl/BsTemporalInput.tsx'), /event.altKey && event.key === 'ArrowDown'/);
});
