// Dependency-light checks. These are pure function, hook-double and source contracts, not React browser tests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { test } = require('node:test');
const root = path.resolve(__dirname, '../src');
const base = path.join(root, 'components/controls/basecontrol');
const shared = path.join(root, 'components/controls/shared');
const cache = new Map();
function load(file, mocks = {}) {
    const absolute = path.resolve(file);
    if (cache.has(absolute)) return cache.get(absolute).exports;
    const compiled = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), {
        fileName: absolute, reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    });
    assert.equal((compiled.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, absolute);
    const module = { exports: {} };
    cache.set(absolute, module);
    const localRequire = id => {
        if (Object.hasOwn(mocks, id)) return mocks[id];
        if (!id.startsWith('.')) return require(id);
        const stem = path.resolve(path.dirname(absolute), id);
        const resolved = [stem, stem + '.ts', stem + '.tsx', path.join(stem, 'index.ts')].find(f => fs.existsSync(f) && fs.statSync(f).isFile());
        if (!resolved) throw new Error(`Unresolved ${id} in ${absolute}`);
        return load(resolved, mocks);
    };
    new Function('module', 'exports', 'require', compiled.outputText)(module, module.exports, localRequire);
    return module.exports;
}
const read = name => fs.readFileSync(path.join(base, name), 'utf8');
const dropdown = read('BsDropdownControl/BsDropdownControl.tsx');
const combo = read('BsComboboxControl/BsComboboxControl.tsx');
const lookup = read('BsEntityLookupControl/BsEntityLookupControl.tsx');
const { nextComboboxIndex } = load(path.join(base, 'BsComboboxControl/comboboxUtils.ts'));
test('searchable focus followed by trigger click uses idempotent open; arrow click owns toggle', () => {
    assert.match(dropdown, /if \(isSearchable && !customContent\) \{ if \(!effectiveOpen\) openPopup\(\); \}/);
    const arrow = dropdown.slice(dropdown.indexOf('className="bs-dropdown-arrow-btn"'), dropdown.indexOf('<IoIosArrowDown fontSize'));
    assert.doesNotMatch(arrow.split('onClick=')[0], /setIsOpen|close\(\)/);
    assert.match(arrow, /if \(effectiveOpen\) close\(\)/);
    assert.match(dropdown, /target\.closest\('button, \.bs-dropdown-add-input, \.bs-combobox-trailing'\)\) return/);
});
test('disabled, hidden and read-only close all modes; keyboard skips disabled rows', () => {
    assert.match(dropdown, /if \(disabled \|\| props\.readOnly \|\| !visible \|\| fieldHidden\) close\(\)/);
    assert.match(dropdown, /nextComboboxIndex\(keyboardRows, -1, direction\)/);
    assert.match(dropdown, /nextComboboxIndex\(keyboardRows, focusedIndex, e\.key === \'ArrowDown\' \? 1 : -1\)/);
    assert.match(dropdown, /eligibleOption\(keyboardRows, focusedValue, loading\)/);
    const options = [{ disabled: true }, {}, { disabled: true }, {}];
    assert.equal(nextComboboxIndex(options, -1, 1), 1);
    assert.equal(nextComboboxIndex(options, -1, -1), 3);
    assert.equal(nextComboboxIndex(options, 99, 1), 1);
    assert.equal(nextComboboxIndex(options, 99, -1), 3);
    assert.equal(nextComboboxIndex([{ disabled: true }], 99, -1), -1);
});
test('notification hook emits initial and transition values, not rerender or callback identity changes', () => {
    const slots = [];
    let cursor = 0;
    const mock = {
        useRef(initial) { const index = cursor++; return slots[index] ?? (slots[index] = { current: initial }); },
        useEffect(effect, dependencies) {
            const index = cursor++; const old = slots[index];
            if (!old || dependencies.some((dep, i) => !Object.is(dep, old[i]))) { slots[index] = dependencies; effect(); }
        },
    };
    const { useBsOpenNotification } = load(path.join(base, 'BsCommon/useBsOpenNotification.ts'), { react: mock });
    const calls = [];
    function render(open, label) { cursor = 0; useBsOpenNotification(open, v => calls.push([label, v])); }
    render(false, 'initial'); render(false, 'new callback'); render(true, 'opened'); render(true, 'new callback 2'); render(false, 'closed');
    assert.deepEqual(calls, [['initial', false], ['opened', true], ['closed', false]]);
    assert.match(combo, /useBsOpenNotification\(popupOpen, props\.onOpenChange\)/);
    assert.match(combo, /if \(searchActive\.current\)/);
});
test('lookup stale completions and old form owners are guarded', () => {
    assert.match(lookup, /scope\.current\.generation === generation/);
    assert.match(lookup, /request !== externalPickerRequest\.current/);
    assert.match(lookup, /saved === null \|\| !isCurrent\(\)/);
    assert.match(lookup, /await refresh\(\);\s*if \(!isCurrent\(\)\) return;/);
    assert.match(lookup, /busy\.current = true/);
    assert.match(read('BsCommon/BsFormBinding.tsx'), /context\.instance !== current\.context\.instance/);
});
test('phone text keeps grouping and exact numbers preserve precision and limits', () => {
    const phone = load(path.join(shared, 'phoneFormatting.ts'));
    assert.equal(phone.normalizePhoneText(' +91 12345 67890 '), '+91 12345 67890');
    assert.equal(phone.isPhoneText('+91 12345 67890'), true);
    assert.equal(phone.isPhoneText('123abc'), false);
    const exact = load(path.join(shared, 'exactNumericFormatting.ts'));
    assert.equal(exact.isSignedBigInt64('9223372036854775807'), true);
    assert.equal(exact.isSignedBigInt64('9223372036854775808'), false);
    assert.equal(exact.isExactDecimal('123456789012345678.99', 2), true);
    assert.equal(exact.isExactDecimal('1.234', 2), false);
});
test('date, time, date range and local/instant formatting retain civil-date rules', () => {
    const { parseTemporalText } = load(path.join(shared, 'temporalFormatting.ts'));
    const f = { date: 'iso', time: '24h', timeZone: 'Asia/Kolkata' };
    assert.equal(parseTemporalText('date', '2024-02-29', f).value, '2024-02-29');
    assert.ok(parseTemporalText('date', '2026-02-29', f).error);
    assert.ok(parseTemporalText('time', '25:00', f).error);
    assert.equal(parseTemporalText('datetime', '2026-12-01 10:00', f).value, '2026-12-01T04:30:00.000Z');
    const { getBsDateRangeError } = load(path.join(shared, 'dateRange.ts'));
    assert.equal(getBsDateRangeError({ from: '2026-12-02', to: '2026-12-01' }), 'order');
    assert.equal(getBsDateRangeError({ from: '2026-12-01', to: '2026-12-02' }), undefined);
});
test('multi-file path enforces candidate validation and honors unlimited-size configuration', () => {
    const upload = read('BsFileUploadControl/BsFileUploadControl.tsx');
    const multiple = upload.slice(upload.indexOf('for(const file of list)'), upload.indexOf('function handleDrop'));
    assert.match(multiple, /__bsValidateCandidate\?\.\(file\)/);
    assert.match(multiple, /maxSizeBytes > 0 && file\.size > maxSizeBytes/);
    assert.match(multiple, /onFilesChange\?\.\(list\)/);
});
test('rich text unsafe URLs rejected, dialog and anchored popover dismissal guarded', () => {
    const { safeRichLink } = load(path.join(base, 'BsRichTextEditor/safeRichLink.ts'));
    assert.equal(safeRichLink('javascript:alert(1)'), undefined);
    assert.equal(safeRichLink('https://example.com/'), 'https://example.com/');
    assert.equal(safeRichLink('https://user:pass@example.com/'), undefined);
    const dialog = read('../customcomponent/dialogueBox/CommonDialogBox/BsDialogBox.tsx');
    const popover = read('../customcomponent/BsAnchoredPopover/BsAnchoredPopover.tsx');
    assert.match(dialog, /!event\.defaultPrevented && !event\.isComposing && isTopDialog\(\)/);
    assert.match(dialog, /manualCloseHandled\.current = true/);
    assert.match(popover, /if \(closeRequested\.current\) return/);
});
