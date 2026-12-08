// Regression guard for the approved configurable browser autocomplete contract.
// Run from client: node packages/my-bs-controls/scripts/test-browser-autofill-policy.cjs
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const client = path.resolve(__dirname, '../../../');
const library = path.join(client, 'packages/my-bs-controls/src');
const common = path.join(library, 'components/controls/basecontrol/BsCommon');
function load(file, mocks = {}) {
    const result = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        fileName: file, reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    });
    assert.equal((result.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
    const module = { exports: {} };
    new Function('module', 'exports', 'require', result.outputText)(module, module.exports, id => {
        if (Object.hasOwn(mocks, id)) return mocks[id];
        throw Error(`Unexpected dependency ${id}`);
    });
    return module.exports;
}
const policy = load(path.join(common, 'BsAutoComplete.ts'));
const keyboard = load(path.join(common, 'BsKeyboard.ts'));
const { resolveBsAutoComplete: resolve, BS_DEFAULT_AUTO_COMPLETE, BS_INTERNAL_AUTO_COMPLETE } = policy;
for (const [control, schema, provider, expected] of [
    [undefined, undefined, undefined, 'off'], [undefined, undefined, 'on', 'on'],
    [undefined, 'email', 'off', 'email'], ['off', 'email', 'on', 'off'],
    ['tel', undefined, 'off', 'tel'], ['section-home shipping address-line1', 'on', 'off', 'section-home shipping address-line1'],
    ['current-password', 'off', 'on', 'current-password'], ['on', 'off', 'off', 'on'],
    [undefined, 'off', 'on', 'off'], [undefined, undefined, 'new-password', 'new-password'],
]) assert.equal(resolve(control, schema, provider), expected);
assert.equal(BS_DEFAULT_AUTO_COMPLETE, 'off');
assert.equal(BS_INTERNAL_AUTO_COMPLETE, 'off');
// Exercise actual provider merge and dependency tracking with a small hook double (not React runtime).
let parent, memoDeps, memoValue;
const react = { createContext(value) { parent = value; return { Provider: 'provider' }; },
    useContext() { return parent; }, useMemo(fn, deps) {
        if (!memoDeps || deps.some((value, index) => !Object.is(value, memoDeps[index]))) { memoDeps = deps; memoValue = fn(); }
        return memoValue;
    } };
const config = load(path.join(common, 'BsControlConfig.tsx'), {
    react, 'react/jsx-runtime': { jsx: (_tag, props) => props }, './BsAutoComplete': policy, './BsKeyboard': keyboard,
});
assert.equal(config.BsControlProvider({ defaults: {}, children: null }).value.autoComplete, 'off');
assert.equal(config.BsControlProvider({ defaults: { autoComplete: 'on' }, children: null }).value.autoComplete, 'on');
parent = config.BsControlProvider({ defaults: { autoComplete: 'email' }, children: null }).value;
assert.equal(config.BsControlProvider({ defaults: { autoComplete: undefined }, children: null }).value.autoComplete, 'email');
assert.equal(config.BsControlProvider({ defaults: { autoComplete: 'off' }, children: null }).value.autoComplete, 'off');
assert.equal(config.BsControlProvider({ defaults: { autoComplete: 'tel' }, children: null }).value.autoComplete, 'tel');
// Invoke the actual schema resolver with unrelated form/validation dependencies stubbed.
const { resolveSchemaControlProps } = load(path.join(common, 'BsFormBinding.tsx'), {
    react, './BsAutoComplete': policy, './BsControlConfig': config,
    '../../../../forms/SchemaFormContext': {}, '../../../../forms/schemaSelection': {},
    '../../../../localization/BsMessagesProvider': {}, '../../shared/BsControlType': {},
    '../../../../validation/context/BsFormProvider': {}, '../../../../forms/BsFormContext': {},
    '../../../../validation/adapters/useBsValidatedControl': {}, '../../../../validation/core/validation.types': {},
});
const schema = { ColumnName: 'email', ColumnHeader: 'Email', ComponentType: 'Textbox', AutoComplete: 'email' };
const source = Object.freeze({ fieldName: 'email' });
assert.equal(resolveSchemaControlProps(source, 'text', schema).autoComplete, 'email');
assert.equal(source.autoComplete, undefined);
assert.equal(resolveSchemaControlProps({ ...source, autoComplete: 'off' }, 'text', schema).autoComplete, 'off');
assert.equal(resolveSchemaControlProps({ ...source, validationRegistration: 'presentation' }, 'text', schema).autoComplete, undefined);
assert.equal(resolveSchemaControlProps(source, 'checkbox', schema).autoComplete, undefined);
for (const kind of ['number', 'date', 'time', 'datetime', 'dateRange', 'selection', 'dropdown', 'combobox', 'lookup']) {
    assert.equal(resolveSchemaControlProps(source, kind, schema).autoComplete, 'email');
}
// Every native text-like control must have a reviewed policy expression; forms may omit
// the attribute when their BS controls resolve their own policy. No blanket literal off.
const files = [];
function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (file.endsWith('.tsx')) files.push(file);
    }
}
walk(path.join(client, 'src')); walk(library);
let checked = 0, forms = 0;
const violations = [];
for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const relative = path.relative(client, file).replace(/\\/g, '/');
    for (const diagnostic of ast.parseDiagnostics) violations.push(`${relative}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`);
    const visit = node => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
            const tag = node.tagName.getText(ast);
            const attrs = node.attributes.properties;
            const attr = key => attrs.find(item => ts.isJsxAttribute(item) && item.name.getText(ast) === key);
            const literal = item => item?.initializer && ts.isStringLiteral(item.initializer) ? item.initializer.text : undefined;
            const autocomplete = attr('autoComplete');
            const expression = autocomplete?.initializer && ts.isJsxExpression(autocomplete.initializer) ? autocomplete.initializer.expression?.getText(ast) : undefined;
            if (literal(autocomplete) === 'off') violations.push(`${relative}: hardcoded off`);
            if (tag === 'form') forms++;
            if (['input', 'textarea', 'select'].includes(tag) && !(tag === 'input' && ['checkbox', 'radio', 'hidden', 'file'].includes(literal(attr('type'))))) {
                checked++;
                const approved = ['autoComplete', 'BS_INTERNAL_AUTO_COMPLETE', 'resolveBsAutoComplete(field.autoComplete, undefined, defaults.autoComplete)'];
                if (!approved.includes(expression)) violations.push(`${relative}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}: <${tag}> requires an approved policy expression`);
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(ast);
}
const auth = fs.readFileSync(path.join(client, 'src/app/auth/AuthPages.tsx'), 'utf8');
for (const [value, count] of [['username', 2], ['current-password', 1], ['new-password', 2]])
    assert.equal(auth.match(new RegExp(`autoComplete="${value}"`, 'g'))?.length, count);
assert.deepEqual(violations, [], violations.join('\n'));
console.log(`Autocomplete policy PASS: 10 resolution cases, 5 provider hook-double checks, 14 schema-resolution assertions, ${checked} native value elements, ${forms} forms and ${files.length} TSX files; authentication hints preserved.`);
