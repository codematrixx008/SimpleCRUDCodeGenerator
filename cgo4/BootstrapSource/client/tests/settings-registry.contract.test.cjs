const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { settingsTestLoader } = require('./settings-test-loader.cjs');
const root = path.resolve(__dirname, '../..');
const read = filename => fs.readFileSync(path.join(root, filename), 'utf8');
const { parsePreferencesSnapshot, validQuietHours } = settingsTestLoader()(path.join(root, 'client/src/app/auth/accountPreferencesSnapshot.ts'));
const policy = read('server/ptsOffice.Api/Modules/Settings/Services/AccountPreferencePolicy.cs');
const seeds = ['012_AppSettings.sql', '014_NumericAlignment.sql', '015_NotificationSettings.sql']
  .map(file => read('database/SeedData/' + file)).join('\n');
const entries = [...seeds.matchAll(/'([\w.]+)'\s*,\s*'\w+'\s*,\s*'(string|boolean)'\s*,\s*N'([^']+)'/g)];
const defaults = Object.fromEntries(entries.map(([, key, , json]) => [key, JSON.parse(json)]));

test('11 SQL seeded defaults have exactly the policy keys, types and valid client defaults', () => {
  assert.equal(entries.length, 11);
  assert.equal(Object.keys(defaults).length, 11);
  const options = [...policy.matchAll(/\["([\w.]+)"\]\s*=\s*\[([^\]]+)\]/g)];
  const toggles = [...policy.matchAll(/private static readonly HashSet<string> Toggles = \[([^\]]+)\]/g)][0][1];
  const strings = text => [...text.matchAll(/"([^"]+)"/g)].map(match => match[1]);
  const keys = [...options.map(match => match[1]), ...strings(toggles), ...[...policy.matchAll(/public const string \w+Key = "([\w.]+)"/g)].map(match => match[1])].sort();
  assert.deepEqual(Object.keys(defaults).sort(), keys);
  for (const [, key, type] of entries) assert.equal(typeof defaults[key], type);
  assert.deepEqual(parsePreferencesSnapshot({ values: defaults, overrides: [] }, null).values, defaults);
  for (const [, key, optionText] of options) {
    for (const option of strings(optionText)) assert.equal(parsePreferencesSnapshot({ values: { ...defaults, [key]: option }, overrides: [] }, null).values[key], option);
    assert.equal(parsePreferencesSnapshot({ values: { ...defaults, [key]: 'unsupported' }, overrides: [] }, null), undefined);
  }
  for (const key of strings(toggles)) {
    for (const value of [true, false]) assert.equal(parsePreferencesSnapshot({ values: { ...defaults, [key]: value }, overrides: [] }, null).values[key], value);
    assert.equal(parsePreferencesSnapshot({ values: { ...defaults, [key]: 'true' }, overrides: [] }, null), undefined);
  }
  for (const language of Object.keys(JSON.parse(read('client/src/app/i18n/languages.json'))))
    assert.equal(parsePreferencesSnapshot({ values: { ...defaults, 'ui.language': language }, overrides: [] }, null).values['ui.language'], language);
});

test('Quiet Hours metadata is optional scalar/null and client supports existing time windows', () => {
  const swagger = read('server/ptsOffice.Api/Infrastructure/OpenApi/ApiContractOperationFilter.cs');
  const branch = swagger.split('if(controller.Name=="AccountPreferencesController")')[1].split('if(controller.Name=="SkillsController")')[0];
  assert.match(branch, /\("notification\.quietHours","string"\)/);
  assert.match(branch, /property\.Nullable = true/);
  assert.doesNotMatch(branch, /AdditionalPropertiesAllowed|schema\.Required/);
  assert.equal(validQuietHours('22:00-07:00'), true);
  assert.equal(validQuietHours('08:00-17:00'), true);
  assert.equal(validQuietHours('25:00-07:00'), false);
  assert.equal(validQuietHours('07:00-07:00'), false);
  assert.equal(parsePreferencesSnapshot({ values: { ...defaults, 'notification.quietHours': '22:00-07:00' }, overrides: [] }, null).values['notification.quietHours'], '22:00-07:00');
  assert.equal(parsePreferencesSnapshot({ values: { ...defaults, 'notification.quietHours': {} }, overrides: [] }, null).values['notification.quietHours'], undefined);
});

test('controller account assertion precedes service calls and conditional GET; original precedence retained', () => {
  const controller = read('server/ptsOffice.Api/Modules/Settings/Controllers/AccountPreferencesController.cs');
  assert.match(controller, /GetAsync\(RequirePreferenceAccount\(\), ct\)/);
  assert.match(controller, /var userId = RequirePreferenceAccount\(\);\s*var snapshot = await preferences\.PatchAsync\(userId/);
  assert.match(controller, /var userId = RequirePreferenceAccount\(\);\s*var snapshot = await preferences\.ResetAsync\(userId/);
  assert.match(controller, /expected\.Count != 1/);
  assert.match(controller, /LocalizedAccount\.UserId\(User\)/);
  assert.match(controller, /Response\.Headers\["X-Preference-Account"\] = account/);
  assert.ok(controller.indexOf('GetAsync(RequirePreferenceAccount()') < controller.indexOf('IfNoneMatch'));
  const repository = read('server/ptsOffice.Api/Modules/Settings/Data/AccountPreferenceRepository.cs');
  assert.match(repository, /COALESCE\(CASE WHEN s\.IsUserOverridable=1 THEN p\.ValueJson END, s\.ValueJson, s\.DefaultValueJson\)/);
  assert.match(repository, /p\.UserId=@UserId/);
});
