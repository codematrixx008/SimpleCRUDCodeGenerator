const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { buildSync } = require('esbuild');

const clientRoot = path.resolve(__dirname, '..');
const compiled = buildSync({
  absWorkingDir: clientRoot,
  stdin: {
    contents: [
      "export { bsValidateModel } from 'my-bs-controls'; export { bsNullableNumericOptionAdapter } from 'my-bs-controls/forms';",
      ...[
        ['departments/department', 'DEPARTMENT_FORM_FIELDS'],
        ['skills/skill', 'SKILL_FORM_FIELDS'],
        ['countries/country', 'COUNTRY_FORM_FIELDS'],
        ['states/state', 'STATE_FORM_FIELDS'],
        ['cities/city', 'CITY_FORM_FIELDS'],
        ['phoneNumbers/phone', 'PHONE_FORM_FIELDS'],
        ['addresses/address', 'ADDRESS_FORM_FIELDS'],
        ['appChoicesGroups/appChoiceGroup', 'APP_CHOICE_GROUP_FORM_FIELDS'],
        ['appChoices/appChoice', 'APP_CHOICE_FORM_FIELDS, APP_CHOICE_NAME_FIELD, CHOICE_TRANSLATION_FIELDS'],
        ['documents/document', 'DOCUMENT_FORM_FIELDS, DOCUMENT_METADATA_FIELDS'],
        ['notes/note', 'NOTE_FORM_FIELDS'],
      ].map(([source, names]) => {
        const [module, config] = source.split('/');
        return 'export { ' + names + ' } from "./src/modules/' + module + '/config/' + config + '.schema";';
      }),
    ].join('\n'),
    resolveDir: clientRoot, loader: 'ts',
  },
  alias: { 'my-bs-controls': './packages/my-bs-controls/src' },
  loader: { '.css': 'empty' },
  bundle: true, platform: 'node', format: 'cjs', write: false,
}).outputFiles[0].text;
const schemaModule = { exports: {} };
new Function('module', 'exports', 'require', compiled)(schemaModule, schemaModule.exports, require);
const exportsByName = schemaModule.exports;
const { bsValidateModel, bsNullableNumericOptionAdapter } = exportsByName;
const check = (fields, values) => bsValidateModel(values, { fields });

test('master field schemas validate the canonical values and optional numeric selectors', () => {
  const common = { code: 'DEMO', name: 'Demo', isActive: false };
  for (const [schema, extra] of [
    ['DEPARTMENT_FORM_FIELDS', { cityName: null }],
    ['SKILL_FORM_FIELDS', {}],
    ['COUNTRY_FORM_FIELDS', { isoCode: 'in' }],
    ['STATE_FORM_FIELDS', { countryId: 1 }],
    ['CITY_FORM_FIELDS', { stateId: 1 }],
  ]) {
    const fields = exportsByName[schema];
    assert.equal(check(fields, { ...common, ...extra }).isValid, true, schema);
    assert.equal(check(fields, { ...common, ...extra, name: ' ' }).errorList[0]?.rule, 'required', schema);
  }
  assert.equal(check(exportsByName.COUNTRY_FORM_FIELDS, { name: 'Demo', isActive: true, isoCode: '1A' })
    .errorList[0]?.rule, 'pattern');
  assert.equal(bsNullableNumericOptionAdapter.fromControl('19'), 19);
  assert.equal(bsNullableNumericOptionAdapter.fromControl(''), null);
  assert.equal(bsNullableNumericOptionAdapter.fromControl('2147483648'), null);
});

test('related forms share owner, optional value and legacy phone constraints', () => {
  const phone = { employeeId: '1', phoneType: 'Work', fullPhone: '00001011', dial: false, remarks: '' };
  assert.equal(check(exportsByName.PHONE_FORM_FIELDS, phone).isValid, true);
  assert.equal(check(exportsByName.PHONE_FORM_FIELDS, { ...phone, fullPhone: '' }).errorList[0]?.rule, 'required');
  assert.equal(check(exportsByName.PHONE_FORM_FIELDS, { ...phone, employeeId: '9999999999' }).errorList[0]?.rule, 'max');
  const address = { entityTypeId: '1', entityId: '1', addressType: 'Mailing', completeAddress: 'Street', map: false };
  assert.equal(check(exportsByName.ADDRESS_FORM_FIELDS, address).isValid, true);
  assert.equal(check(exportsByName.ADDRESS_FORM_FIELDS, { ...address, addressType: 'Invalid' }).errorList[0]?.rule, 'pattern');
});

test('App Choice name rule and file/HTML rules apply to the appropriate modes', () => {
  assert.equal(exportsByName.APP_CHOICE_NAME_FIELD.maxLength, 200);
  assert.equal(check([exportsByName.APP_CHOICE_NAME_FIELD], { choiceName: 'X'.repeat(201) }).errorList[0]?.rule, 'maxLength');
  assert.equal(check(exportsByName.APP_CHOICE_GROUP_FORM_FIELDS, { groupName: 'Demo', groupKey: 'bad key', notes: '', isActive: true })
    .errorList[0]?.rule, 'pattern');
  assert.equal(check(exportsByName.CHOICE_TRANSLATION_FIELDS, { language: 'hi', displayLabel: 'नया नाम' }).isValid, true);
  const document = { title: 'Example', documentTypeChoiceId: '', file: null };
  assert.equal(check(exportsByName.DOCUMENT_METADATA_FIELDS, document).isValid, true);
  assert.equal(check(exportsByName.DOCUMENT_FORM_FIELDS, document).errorList[0]?.field, 'file');
  assert.equal(check(exportsByName.DOCUMENT_FORM_FIELDS, { ...document, file: new File(['%PDF-'], 'a.pdf', { type: 'application/pdf' }) }).isValid, true);
  assert.equal(check(exportsByName.DOCUMENT_FORM_FIELDS, { ...document, file: new File(['a'], 'a.txt', { type: 'text/plain' }) })
    .errorList[0]?.rule, 'fileType');
  assert.equal(check(exportsByName.NOTE_FORM_FIELDS, { subject: 'Subject', noteHtml: '<p><br></p>' }).errorList[0]?.rule, 'required');
  assert.equal(check(exportsByName.NOTE_FORM_FIELDS, { subject: 'Subject', noteHtml: '<p>' + 'x'.repeat(100_001) + '</p>' })
    .errorList[0]?.rule, 'maxLength');
});
