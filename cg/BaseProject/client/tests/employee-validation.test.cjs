const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { buildSync } = require('esbuild');

const source = buildSync({
  absWorkingDir: path.resolve(__dirname, '..'),
  stdin: {
    contents: `
      export { bsValidateModel } from './packages/my-bs-controls/src/validation/core/validationEngine';
      export { schemaToFieldDefinitions } from './packages/my-bs-controls/src/forms/schemaToFieldDefinitions';
      export { formatExactNumber } from './packages/my-bs-controls/src/components/controls/shared/exactNumericFormatting';
      export { normalizePhoneText } from './packages/my-bs-controls/src/components/controls/shared/phoneFormatting';
      export { parseTemporalText, temporalDisplay } from './packages/my-bs-controls/src/components/controls/shared/temporalFormatting';
      export { EMPLOYEE_FORM_FIELDS, validateEmployee } from './src/modules/employee/config/employee.validation';
      export { EMPLOYEE_FORM_SCHEMA } from './src/modules/employee/config/employee.schema';
    `,
    resolveDir: path.resolve(__dirname, '..'),
    loader: 'ts',
  },
  alias: { 'my-bs-controls': './packages/my-bs-controls/src' },
  loader: { '.css': 'empty' },
  bundle: true, platform: 'node', format: 'cjs', write: false,
}).outputFiles[0].text;
const exportsObject = { exports: {} };
new Function('module', 'exports', 'require', source)(exportsObject, exportsObject.exports, require);
const { bsValidateModel, schemaToFieldDefinitions, EMPLOYEE_FORM_SCHEMA,
  EMPLOYEE_FORM_FIELDS, validateEmployee, formatExactNumber, normalizePhoneText,
  parseTemporalText, temporalDisplay } = exportsObject.exports;

const schema = { fieldName: 'email', kind: 'text', required: false, maxLength: 100 };
const control = {
  fieldName: 'email', kind: 'text', source: 'control', type: 'email', required: true, maxLength: 254,
  authoredValidationProps: ['type', 'required', 'maxLength'],
};
const address = `employee@${'a'.repeat(55)}.${'b'.repeat(55)}.example`;

test('explicit Email control props win in the existing form validator', () => {
  for (const [value, rule] of [['', 'required'], ['  ', 'required'], ['employee@local', 'email'],
    [`employee@${'a'.repeat(245)}.test`, 'maxLength'], [address, undefined]]) {
    const result = bsValidateModel({ email: value }, { fields: [schema, control] });
    assert.equal(result.errorList.find(issue => issue.field === 'email')?.rule, rule);
    assert.equal(result.isValid, rule === undefined);
  }
});

test('omitted validation props inherit the schema and explicit false remains explicit', () => {
  const { maxLength, ...fallback } = control;
  assert.equal(bsValidateModel({ email: address }, { fields: [schema,
    { ...fallback, authoredValidationProps: ['type', 'required'] }] }).errorList[0]?.rule, 'maxLength');
  assert.equal(bsValidateModel({ email: '' }, { fields: [{ ...schema, required: true },
    { ...control, required: false }] }).isValid, true);
});

test('Employee Code, Email and Age validate from the Employee schema without control props', () => {
  const fields = schemaToFieldDefinitions(EMPLOYEE_FORM_SCHEMA)
    .filter(field => ['employeeCode', 'email', 'age'].includes(field.fieldName));
  const values = { employeeCode: 'EMP-001', email: 'employee@example.test', age: 0 };
  function rule(field, value) {
    return bsValidateModel({ ...values, [field]: value }, { fields }).errorList
      .find(issue => issue.field === field)?.rule;
  }

  assert.equal(bsValidateModel(values, { fields }).isValid, true);
  assert.equal(rule('employeeCode', ''), 'required');
  assert.equal(rule('employeeCode', 'E'.repeat(31)), 'maxLength');
  assert.equal(rule('email', ''), 'required');
  assert.equal(rule('email', 'invalid'), 'email');
  assert.equal(fields.find(field => field.fieldName === 'email').maxLength, 254);
  assert.equal(rule('age', -1), 'min');
  assert.equal(rule('age', 1.5), 'integer');
  assert.equal(rule('age', null), undefined);
});

test('Employee schema validates exact decimals and signed BIGINT strings without rounding', () => {
  const values = {
    largeReferenceNo: '-9223372036854775808', quantity: '123.456',
    salaryAmount: '999999999999999.9999', growthPercent: '10.0001',
  };
  const fields = EMPLOYEE_FORM_FIELDS.filter(field => Object.hasOwn(values, field.fieldName));
  const result = (name, value) => bsValidateModel({ ...values, [name]: value }, { fields }).errorList[0]?.rule;
  assert.equal(bsValidateModel(values, { fields }).isValid, true);
  assert.equal(result('largeReferenceNo', '9223372036854775807'), undefined);
  assert.equal(result('largeReferenceNo', null), undefined);
  for (const value of ['9223372036854775808', '-9223372036854775809', '1.0', ' ']) {
    assert.equal(result('largeReferenceNo', value), 'signedBigInt64');
  }
  assert.equal(result('quantity', ''), 'required');
  assert.equal(result('quantity', '123.4567'), 'exactDecimal');
  assert.equal(result('salaryAmount', '999999999999999.99999'), 'exactDecimal');
  assert.equal(result('growthPercent', '1e2'), 'exactDecimal');
  assert.equal(formatExactNumber(values.largeReferenceNo, 0, { locale: 'en-US' }), '-9,223,372,036,854,775,808');
  assert.equal(formatExactNumber(values.salaryAmount, 4, { locale: 'en-US', currency: 'USD' }), '$999,999,999,999,999.9999');
});

test('Employee JSON uses the shared rule and retains the custom meeting validation hook', () => {
  const fields = EMPLOYEE_FORM_FIELDS.filter(field => field.fieldName === 'extraDataJson');
  const result = value => bsValidateModel({ extraDataJson: value }, { fields }).errorList[0]?.rule;
  for (const value of [null, '', '{"item":1}', '[1,2]']) assert.equal(result(value), undefined);
  for (const value of ['null', '"string"', '1', 'true', '{', ' ']) assert.equal(result(value), 'jsonObjectOrArray');
  assert.deepEqual(validateEmployee({ meetingLocalAt: null, meetingTimeZoneId: null }), {});
  assert.deepEqual(validateEmployee({ meetingLocalAt: '2026-11-19T12:00:00', meetingTimeZoneId: null }), {
    meetingTimeZoneId: 'Enter both the meeting time and timezone.',
  });
  assert.deepEqual(validateEmployee({ meetingLocalAt: '2026-11-19T12:00:00', meetingTimeZoneId: 1 }), {});
});

test('Employee phone accepts national and international strings and preserves the entered grouping', () => {
  const fields = EMPLOYEE_FORM_FIELDS.filter(field => field.fieldName === 'phone');
  const problem = phone => bsValidateModel({ phone }, { fields }).errorList[0]?.rule;
  for (const phone of [null, '', '   ', '9876543210', '+91 98765 43210', '+1 (202) 555-0123', '020 1234 5678']) {
    assert.equal(problem(phone), undefined, String(phone));
  }
  for (const phone of ['abc', '+00 98765 43210', '(1234 5678', '1234', '1234--5678', '1234567890123456', 9876543210]) {
    assert.equal(problem(phone), 'phone', String(phone));
  }
  assert.equal(problem(' '.repeat(22) + '9876543210'), 'maxLength');
  assert.equal(normalizePhoneText('  +91 98765 43210  '), '+91 98765 43210');
  assert.equal(normalizePhoneText('   '), null);
});

test('schema validates civil date/time values and shared formatting applies timezone only to instants', () => {
  const settings = { date: 'dmy', time: '12h', timeZone: 'Asia/Kolkata' };
  const utc = { ...settings, timeZone: 'UTC' };
  const wall = '2026-03-08T02:30:00.250';
  const values = { birthDate: '1992-04-22', workStartTime: '14:30:15', meetingLocalAt: wall };
  const fields = EMPLOYEE_FORM_FIELDS.filter(field => Object.hasOwn(values, field.fieldName));
  const problem = (name, value) => bsValidateModel({ ...values, [name]: value }, { fields }).errorList[0]?.rule;
  assert.equal(bsValidateModel(values, { fields }).isValid, true);
  assert.equal(problem('birthDate', '1992-02-30'), 'validDate');
  assert.equal(problem('workStartTime', '24:01:00'), 'validTime');
  assert.equal(problem('meetingLocalAt', wall + 'Z'), 'dateTime');
  assert.deepEqual(parseTemporalText('date', '23/04/1992', settings), { value: '1992-04-23' });
  assert.deepEqual(parseTemporalText('date', '04/23/1992', { ...settings, date: 'mdy' }), { value: '1992-04-23' });
  assert.deepEqual(parseTemporalText('time', '02:30:15 PM', settings), { value: '14:30:15' });
  assert.ok(parseTemporalText('time', '02:30:15.250 PM', settings).error);
  assert.equal(temporalDisplay('time', '14:30:15', settings, undefined, true), '02:30:15 PM');
  assert.equal(temporalDisplay('datetime', wall, settings, 'localDateTime'),
    temporalDisplay('datetime', wall, utc, 'localDateTime'));
  const instant = '2026-11-18T09:15:00+05:30';
  assert.equal(temporalDisplay('datetime', instant, settings), '18/11/2026 09:15 AM');
  assert.equal(temporalDisplay('datetime', instant, utc), '18/11/2026 03:45 AM');
});
