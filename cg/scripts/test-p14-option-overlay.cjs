// Called by the source assembly verifier using a disposable directory.
const ts = require('typescript');
const fs = require('fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const dir = process.argv[2];
assert(dir, 'A disposable overlay directory is required.');
for (const name of ['contracts', 'schemaBinding']) {
  const source = fs.readFileSync(path.join(dir, name + '.ts'), 'utf8');
  const result = ts.transpileModule(source, {
    fileName: name + '.ts',
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
  });
  assert(!result.diagnostics.some(d => d.category === ts.DiagnosticCategory.Error));
  fs.writeFileSync(path.join(dir, name + '.js'), result.outputText);
}
const { readOptionBinding } = require(path.join(dir, 'schemaBinding.js'));
const { isSourceOptionItem } = require(path.join(dir, 'contracts.js'));
const field = { ColumnName: 'relatedProductId', ControlType: 'DRP', SourceKey: 'fixtureProducts', OptionDependsOn: { categoryId: 'categoryId' } };
assert.equal(readOptionBinding(field, {}).ready, false);
assert.equal(readOptionBinding(field, { categoryId: '1' }).ready, false);
assert.deepEqual(readOptionBinding(field, { categoryId: 3 }).filters, { categoryId: 3 });
const query = { sourceKey: 'fixtureProducts', mode: 'list', filters: { categoryId: 3 } };
assert(isSourceOptionItem({ id: 1, value: 1, displayText: 'P', cells: { categoryId: 3 } }, query));
assert(!isSourceOptionItem({ id: 1, value: 1, displayText: 'P', cells: { categoryId: 4 } }, query));
console.log('PASS: actual fixture overlay TypeScript option binding and parent-filter runtime assertions (not HTTP).');
