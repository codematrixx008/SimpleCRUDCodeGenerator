const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-column-properties-'));
try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', '--outDir', out, 'src/model/columnProperties.ts', 'src/model/validationRules.ts', 'src/model/metadataChanges.ts'], { stdio: 'inherit' });
  const model = require(path.join(out, 'model/columnProperties.js'));
  const validation = require(path.join(out, 'model/validationRules.js'));
  const { getColumnChanges } = require(path.join(out, 'model/metadataChanges.js'));
  const legacyChoice = { columnId: 91, choiceGroup: 'document-type' };
  const retained = JSON.stringify(legacyChoice);
  assert.throws(() => model.hydrateColumnProperties(legacyChoice, []), /retired string ChoiceGroup/);
  assert.equal(JSON.stringify(legacyChoice), retained, 'legacy draft input remains intact for review');
  assert.equal(model.hydrateColumnProperties({ columnId: 91, choiceGroupId: 5 }, []).choiceGroupId, 5);
  assert.equal(model.hydrateColumnProperties({ columnId: 91, choiceGroupId: null }, []).choiceGroupId, null);
  assert.equal(model.extensionKeys.length, 20);
  assert.equal(new Set(model.extensionKeys).size, 20);
  assert.equal(Object.keys(model.emptyExtendedProperties()).length, 20);
  const original = { columnId: 83713, tableId: 8370, controlType: 'CUR', valueKind: null, ...model.emptyExtendedProperties(), min: '1234567890123456789012345678.1234567890', formatJson: '{"locale":"en-IN","unknown":{"x":true}}' };
  assert.deepEqual(model.columnTabs(original), ['General', 'Control Properties', 'Formatting', 'Validation']);
  assert.deepEqual(model.columnTabs({ ...original, controlType: 'LKP' }), ['General', 'Control Properties', 'Data Source', 'Formatting', 'Validation']);
  assert.deepEqual(model.columnTabs({ ...original, controlType: 'CHK', formatJson: null }), ['General', 'Control Properties', 'Validation']);
  assert.deepEqual(model.columnTabs({ ...original, controlType: null, formatJson: null }), ['General', 'Validation']);
  const edited = { ...original, formatJson: model.patchObject(original.formatJson, 'decimalPlaces', 4), placeholder: 'Amount' };
  assert.deepEqual(JSON.parse(edited.formatJson), { locale: 'en-IN', unknown: { x: true }, decimalPlaces: 4 });
  assert.equal(edited.min, original.min);
  assert.deepEqual(JSON.parse(model.patchObject(edited.formatJson, 'locale', undefined)), { unknown: { x: true }, decimalPlaces: 4 });
  assert.equal(model.patchObject('{"x":1}', 'x', undefined), null);
  assert.throws(() => model.readObject('[]'));
  assert.throws(() => model.readArray('{}'));
  assert.deepEqual(model.readArray('["Mobile",{"Value":"email","LabelKey":"Email","Label":"Email"}]'), ['Mobile', { Value: 'email', LabelKey: 'Email', Label: 'Email' }]);
  const legacy = { columnId: 83713, tableId: 8370, controlType: 'CUR', validationSettingsJson: null };
  const restored = validation.upgradeColumnDraft({ original: [legacy], value: [{ ...legacy, controlType: 'NUM' }] }, [original]);
  assert.equal(restored.original[0].min, original.min);
  assert.equal(restored.value[0].controlType, 'NUM');
  assert.equal(restored.value[0].formatJson, original.formatJson);
  assert.equal(getColumnChanges([original], [edited]).length, 1);
  assert.equal(getColumnChanges([original], [original]).length, 0);
  // CGI-007: preserve explicit null/false/zero in a legacy draft and JSON edits.
  const explicit = { ...original, min: '0', max: null, isDisabled: false, searchable: null,
    formatJson: '{"decimalPlaces":0,"useGrouping":false,"locale":null}',
    sourceKey: 'fixtureSource', choiceGroup: null, actionKey: 'fixtureAction' };
  const hydrated = model.hydrateColumnProperties(explicit, [{ ...original, min: '7', max: '9',
    isDisabled: true, searchable: true }]);
  assert.equal(hydrated.min, '0');
  assert.equal(hydrated.max, null);
  assert.equal(hydrated.isDisabled, false);
  assert.equal(hydrated.searchable, null);
  assert.deepEqual(model.readObject(hydrated.formatJson), { decimalPlaces: 0, useGrouping: false, locale: null });
  assert.equal(hydrated.sourceKey, 'fixtureSource');
  assert.equal(hydrated.actionKey, 'fixtureAction');
  assert.equal(getColumnChanges([hydrated], [JSON.parse(JSON.stringify(hydrated))]).length, 0);
  console.log('PASS CGI-007: explicit zero, false and null retained; SourceKey and ActionKey independent.');
  console.log('PASS: 20 extension properties, dynamic tabs, JSON shape and merge, exact decimal strings, legacy draft hydration, and shared change detection.');
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
