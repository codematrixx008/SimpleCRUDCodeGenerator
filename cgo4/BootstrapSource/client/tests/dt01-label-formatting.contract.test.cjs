const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadLocalTypeScript } = require('../packages/my-bs-controls/tests/helpers/local-typescript-loader.cjs');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const locale = (lang, name) => JSON.parse(read(`src/app/i18n/locales/${lang}/${name}.json`));
const fmt = loadLocalTypeScript()(path.join(__dirname, '..', 'packages/my-bs-controls/src/components/controls/shared/temporalFormatting.ts'));

test('DT-01 User timestamp captions follow simple labels in Create, Detail and Security without changing instant fields', () => {
  const en = locale('en', 'common');
  for (const [key, label] of Object.entries({ CreatedUtc: 'Created At', ModifiedUtc: 'Modified At', ActivatedUtc: 'Activated At', PasswordChangedUtc: 'Password Changed At', LockedUntilUtc: 'Locked Until' })) assert.equal(en[key], label);
  assert.equal(en.Activated, 'Activated'); // Boolean state, not a timestamp.
  for (const [file, fields] of [['user.schema.ts', ['activatedUtc', 'createdUtc']], ['userSecurity.schema.ts', ['activatedUtc', 'passwordChangedUtc', 'lockedUntilUtc']]]) {
    const src = read('src/modules/users/config/' + file);
    for (const field of fields) {
      const entry = src.split(`ColumnName: '${field}'`)[1].split('},')[0];
      assert.match(entry, /ControlType: 'DTM'/);
      assert.match(entry, /ValueKind: 'instant'/);
      assert.match(entry, /IsReadOnly: true/);
      assert.doesNotMatch(entry, /ColumnHeader: '[^']*UTC/i);
    }
  }
  const create = read('src/modules/users/form/UserCreateForm.tsx');
  assert.match(create, /t\('ActivatedUtc', 'Activated At'\)/);
  assert.match(create, /t\('CreatedUtc', 'Created At'\)/);
  assert.match(create, /value="" validationRegistration="presentation" readOnly/);
});

test('DT-01 localized GridId captions distinguish timestamps from status and counter columns', () => {
  const en = locale('en','grid'), hi = locale('hi','grid');
  for (const [key, expected] of Object.entries({'1010.83721':'Created At','1010.83734':'Modified At','1011.83806':'Created At','1024.84706':'Activated At','1024.84707':'Created At','1019.84304':'Created At','1020.84404':'Modified At','1026.84907':'Revoked At','1031.84307':'Deleted At','1039.86406':'Read At','1041.86408':'Closed At','1037.86311':'Read','1038.86312':'Acknowledged','1037.86313':'Closed'})) {
    assert.equal(en[key], expected); assert.ok(hi[key]);
  }
  assert.equal(en['1010.83719'],'Meeting Local At');
  assert.equal(en['1010.83718'],'Work Start Time');
  assert.equal(en['1010.83717'],'Birth Date');
  assert.match(read('packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/byId/BsGridIdAdapter.tsx'), /headerName: translate\(gridId \+ '\.' \+ column.id/);
});

test('DT-01 preference-formatted labels are simple; true raw UTC diagnostics remain explicit', () => {
  const employee = read('src/modules/employee/form/EmployeeDetailForm.tsx');
  assert.match(employee,/label=\{label\}/);
  assert.match(employee,/formatTemporal\([\s\S]*?\{ timeZone \},\s*'instant',\s*true/);
  assert.doesNotMatch(employee,/\$\{label\} \(\$\{timeZone\}\)/);
  const log = read('src/modules/applicationLogs/sections/LogInformationSection.tsx');
  assert.match(log,/t\('LogTime', 'Created At'\)/);
  assert.match(log,/formatTemporal\('datetime', log.createdUtc, undefined, \{ timeZone: zone \}, 'instant', true\)/);
  assert.match(log,/\['createdUtc', t\('LogsUtcTime', 'UTC time'\), log.createdUtc\]/);
  const admin = read('src/modules/notificationManagement/form/NotificationManagementDetailForm.tsx');
  assert.match(admin,/Starts \(UTC\).*value=\{item.startsUtc\}/);
  assert.match(admin,/Expires \(UTC\).*value=\{item.expiresUtc/);
});

test('Existing formatter converts a UTC instant with date/time preferences and date rollover', () => {
  const value = '2026-12-03T20:30:00Z';
  assert.equal(fmt.temporalDisplay('datetime',value, {date:'dmy',time:'12h',timeZone:'Asia/Kolkata'}), '04/12/2026 02:00 AM');
  assert.equal(fmt.temporalDisplay('datetime',value, {date:'mdy',time:'24h',timeZone:'UTC'}), '12/03/2026 20:30');
  assert.equal(fmt.temporalDisplay('datetime',value, {date:'iso',time:'24h',timeZone:'America/New_York'}), '2026-12-03 15:30');
  assert.equal(value, '2026-12-03T20:30:00Z');
});

test('Civil date, time and local datetime do not shift with account timezone', () => {
  for (const zone of ['UTC','Asia/Kolkata','America/New_York']) {
    const p = {date:'dmy',time:'12h',timeZone:zone};
    assert.equal(fmt.temporalDisplay('date','2026-12-03',p), '03/12/2026');
    assert.equal(fmt.temporalDisplay('time','15:30:00',p), '03:30 PM');
    assert.equal(fmt.temporalDisplay('datetime','2026-12-03T15:30:00',p,'localDateTime'), '03/12/2026 03:30 PM');
  }
  assert.equal(fmt.temporalDisplay('datetime',null,{date:'iso',time:'24h',timeZone:'UTC'}),'');
});

test('Existing provider, grid and date/time controls retain the same formatter integration', () => {
  assert.match(read('src/app/providers/AppProviders.tsx'), /<BsConfigProvider temporalFormats=\{formats\}/);
  assert.match(read('packages/my-bs-controls/src/components/controls/basecontrol/BsDateTimeInputControl/BsTemporalInput.tsx'), /temporalDisplay\(kind, value, effective, valueKind, true\)/);
  assert.match(read('packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/core/BsBaseDataGrid.tsx'), /formatTemporal\(type, value, locale, col.format,\s*col.valueKind === 'localDateTime' \? 'localDateTime' : 'instant'\)/);
  assert.match(read('src/modules/employee/config/employee.schema.ts'), /ColumnName: 'meetingLocalAt'[\s\S]*?ValueKind: 'localDateTime'/);
});
