const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');

const app = process.env.PTS_TEST_APP || 'http://127.0.0.1:5173';
const { client, signIn } = require('./account-test.cjs');
const session = client();
const request = session.request;

async function ok(path, options, status = 200) {
  const result = await request(path, options);
  assert.equal(result.status, status, path + ' ' + JSON.stringify(result.value));
  return result.value;
}

async function checkEmployeeSelectors(page, base, alternateCountry, alternateState) {
  const field = name => page.locator(`[data-field="${name}"]`);
  const input = name => field(name).getByRole('combobox');
  const searchSource = (request, sourceKey, text) => request.url().endsWith('/dropdown-options/query') && request.method() === 'POST'
    ? request.postDataJSON()?.sources?.find(source => source.sourceKey === sourceKey && source.mode === 'search' && (text === undefined || source.searchText === text))
    : undefined;
  const searchRequest = (request, sourceKey, text) => Boolean(searchSource(request, sourceKey, text));
  async function choose(name, text, label, sourceKey) {
    const [query] = await Promise.all([
      page.waitForRequest(request => searchRequest(request, sourceKey, text)),
      input(name).fill(text),
    ]);
    await page.getByRole('option', { name: label, exact: true }).click();
    return searchSource(query, sourceKey, text);
  }

  const state = input('stateId');
  await page.waitForFunction(() => document.querySelector('input[name="stateId"]')?.value === 'Maharashtra');
  const noInlineSearch = page.waitForRequest(request => searchRequest(request, 'StateByCountry'), { timeout: 450 })
    .then(() => false, error => {
      if (error.name !== 'TimeoutError') throw error;
      return true;
    });
  await state.fill('m');
  await page.getByText('Type at least two characters.', { exact: true }).waitFor();
  assert.equal(await noInlineSearch, true, 'One character must not send an inline lookup request');
  const [twoCharacters] = await Promise.all([
    page.waitForRequest(request => searchRequest(request, 'StateByCountry', 'ma')),
    state.fill('ma'),
  ]);
  assert.equal(searchSource(twoCharacters, 'StateByCountry', 'ma').filters.countryId, base.countryId);
  const previousStateResults = await (await twoCharacters.response()).json();
  await page.getByRole('option', { name: 'Maharashtra' }).waitFor();
  await state.fill('');
  const rapidSearches = [];
  const recordSearch = request => {
    if (searchRequest(request, 'StateByCountry')) rapidSearches.push(searchSource(request, 'StateByCountry').searchText);
  };
  page.on('request', recordSearch);
  await state.pressSequentially('mah');
  await page.getByRole('option', { name: 'Maharashtra' }).click();
  page.off('request', recordSearch);
  assert.deepEqual(rapidSearches, ['mah']);

  await input('departmentId').fill('Eng');
  const department = page.getByRole('grid', { name: 'Department suggestions', exact: true });
  const deptRow = department.getByRole('row').filter({ hasText: 'Engineering' });
  await deptRow.waitFor();
  assert.deepEqual(await deptRow.getByRole('gridcell').allTextContents(), ['ENG', 'Engineering', 'Nagpur']);
  await deptRow.click();
  await input('sourceChoiceId').fill('referral');
  const source = page.getByRole('grid', { name: 'Source suggestions', exact: true });
  const sourceRow = source.getByRole('row').filter({ hasText: 'Referral' });
  await sourceRow.waitFor();
  assert.deepEqual(await sourceRow.getByRole('gridcell').allTextContents(), ['referral', 'Referral']);
  await sourceRow.click();
  for (const [name, group] of [
    ['genderChoiceId', 'Employee Gender'],
    ['statusChoiceId', 'Employee Status'],
    ['sourceChoiceId', 'Employee Source'],
  ]) {
    const manage = field(name).getByRole('button', { name: 'Manage choices', exact: true });
    await manage.click();
    const dialog = page.getByRole('dialog', { name: `Manage ${group}`, exact: true });
    await dialog.waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await manage.evaluate(button => button === document.activeElement), true);
  }
  assert.equal(await input('statusChoiceId').getAttribute('aria-required'), 'true');
  assert.equal(await input('genderChoiceId').getAttribute('aria-required'), null);

  for (const [name, query, label] of [
    ['genderChoiceId', 'Fem', 'Female'],
    ['meetingTimeZoneId', 'London', 'Europe/London'],
    ['salaryCurrencyId', 'Pound', 'Pound Sterling'],
  ]) {
    await input(name).fill(query);
    await page.getByRole('option', { name: label, exact: true }).click();
  }
  const [managerQuery] = await Promise.all([
    page.waitForRequest(request => searchRequest(request, 'EmployeeManager', 'Pri')),
    input('managerEmployeeId').fill('Pri'),
  ]);
  assert.equal(searchSource(managerQuery, 'EmployeeManager', 'Pri').sourceKey, 'EmployeeManager');
  await page.getByRole('option', { name: 'Priya Rao' }).waitFor();
  await input('managerEmployeeId').press('Escape');

  const country = input('countryId');
  let releaseStaleResponse;
  const countryCleared = new Promise(resolve => { releaseStaleResponse = resolve; });
  const queryRoute = '**/dropdown-options/query';
  const delayStateResults = async route => {
    if (!searchRequest(route.request(), 'StateByCountry', 'maha')) return route.continue();
    await countryCleared;
    const pending = searchSource(route.request(), 'StateByCountry', 'maha');
    const previous = previousStateResults.sources.find(source => source.sourceKey === 'StateByCountry');
    await route.fulfill({ json: { sources: [{ ...previous, requestKey: pending.requestKey }] } }).catch(() => {
      // The browser can abort the routed request when the old scope closes.
    });
  };
  await page.route(queryRoute, delayStateResults);
  try {
    const [staleRequest] = await Promise.all([
      page.waitForRequest(request => searchRequest(request, 'StateByCountry', 'maha')),
      state.fill('maha'),
    ]);
    await country.focus();
    await field('countryId').getByRole('button', { name: 'Clear Country', exact: true }).click();
    releaseStaleResponse();
    await staleRequest.response();
    assert.equal(await page.getByRole('option', { name: 'Maharashtra', exact: true }).count(), 0);
  } finally {
    releaseStaleResponse();
    await page.unroute(queryRoute, delayStateResults);
  }
  assert.equal(await state.isDisabled(), true);
  assert.equal(await input('cityId').isDisabled(), true);
  const browse = field('countryId').getByRole('button', { name: 'Browse Country' });
  await browse.click();
  const dialog = page.getByRole('dialog', { name: 'Country', exact: true });
  await dialog.getByRole('textbox', { name: 'Search grid', exact: true }).fill('United');
  await dialog.getByRole('row').filter({ hasText: alternateCountry.name }).click();
  await dialog.getByRole('button', { name: 'Select', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await browse.evaluate(button => button === document.activeElement), true);
  assert.equal(await country.inputValue(), alternateCountry.name);
  assert.equal(await state.inputValue(), '');
  assert.equal(await input('cityId').isDisabled(), true);
  const stateQuery = await choose('stateId', 'eng', 'England', 'StateByCountry');
  assert.equal(stateQuery.filters.countryId, alternateCountry.id);
  const cityQuery = await choose('cityId', 'lon', 'London', 'CityByState');
  assert.equal(cityQuery.filters.stateId, alternateState.id);
  await choose('countryId', 'uni', alternateCountry.name, 'Country');
  assert.equal(await input('cityId').inputValue(), 'London');

  const customLabel = 'Review Label With Spaces';
  const custom = input('customLabel');
  await custom.fill(customLabel);
  await page.getByRole('option', { name: `Add “${customLabel}”` }).waitFor();
  await custom.press('Enter');
  assert.equal(await custom.inputValue(), customLabel);
  const [saved] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/employees/1') && response.request().method() === 'PATCH'),
    page.getByRole('button', { name: 'Save', exact: true }).first().click(),
  ]);
  assert.equal(saved.status(), 200, await saved.text());
  const selected = await saved.json();
  assert.equal(selected.customLabel, customLabel);
  assert.equal(selected.countryId, alternateCountry.id);
  assert.equal(selected.stateId, alternateState.id);
  assert.equal(typeof selected.cityId, 'number');
  assert.equal(typeof selected.sourceChoiceId, 'number');
  assert.equal(typeof selected.genderChoiceId, 'number');
  assert.notEqual(selected.meetingTimeZoneId, base.meetingTimeZoneId);
  assert.notEqual(selected.salaryCurrencyId, base.salaryCurrencyId);
  assert.equal(selected.departmentId, base.departmentId);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('input[name="cityId"]')?.value === 'London');
  assert.equal(await custom.inputValue(), customLabel);
}

async function main() {
  assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1', 'Run against a fresh disposable Employee database.');
  assert.equal((await session.login()).status, 200);
  const base = await ok('/employees/1');
  assert.equal(base.fullName, 'राहुल शर्मा');
  assert.equal(base.largeReferenceNo, '9223372036854775807');
  assert.equal(base.salaryAmount, '85000.2500');
  assert.equal(base.birthDate, '1992-04-22');
  assert.equal(base.workStartTime, '09:00:00');
  assert.match(base.meetingLocalAt, /^2026-12-10T14:00:00/);
  assert.match(base.recordedAt, /\+05:30$/);
  const optionList = async (sourceKey, filters = {}) => {
    const response = await ok('/dropdown-options/query', { method: 'POST', body: { sources: [{ requestKey: 'smoke', sourceKey, mode: 'list', filters }] } });
    const source = response.sources[0];
    assert.equal(source.status, 'ok');
    assert.equal(source.hasMore, false, 'Use a bounded disposable fixture');
    return source.items.map(item => ({ id: item.value, name: item.displayText }));
  };
  for (const retired of ['/departments/options', '/skills/options', '/countries/options', '/states/options', '/cities/options', '/employees/catalog/currencies', '/employees/catalog/timezones', '/phones/employee-options']) {
    assert.equal((await request(retired)).status, 404, `Retired route still exists: ${retired}`);
  }
  assert.equal((await request('/options/query', { method: 'POST', body: { sources: [{ requestKey: 'retired', sourceKey: 'Country', mode: 'list' }] } })).status, 404);
  const countryOptions = await optionList('Country');
  const alternateCountry = countryOptions.find(country => country.id !== base.countryId);
  const stateOptions = await optionList('StateByCountry', { countryId: alternateCountry.id });
  const gridContexts = { 1005: { employee: '1' }, 1006: { entityTypeId: 102, entityId: '1' },
    1007: { group: 1 }, 1017: { country: base.countryId }, 1018: { state: base.stateId } };

  for (const GridId of [1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010, 1011, 1012, 1013, 1014, 1015, 1016, 1017, 1018]) {
    const query = { GridId, PageNumber: 1, PageSize: 1, IncludeSchema: true, ContextIds: gridContexts[GridId] };
    const table = await ok('/grids/query', { method: 'POST', body: query });
    assert.equal(table.GridId, GridId);
    assert.ok(table.Data.TotalCount > 0, 'Grid ' + GridId + ' should have seed data');
    const chooser = await ok('/grids/chooser-metadata', { method: 'POST', body: { GridId } });
    const preference = await ok('/grids/' + GridId + '/preferences');
    assert.equal(preference.Preference.VisibleColumnIds[0], chooser.DefaultVisibleColumnIds[0]);
    const columnId = chooser.DefaultVisibleColumnIds[0];
    const distinct = await ok('/grids/distinct-values', { method: 'POST', body: { ...query, ColumnId: columnId } });
    assert.ok(distinct.totalDistinct >= 1);
    await ok('/grids/export', { method: 'POST', body: { ...query, Format: 'csv', HeaderLanguage: 'hi' } });
  }
  const preference = await ok('/grids/1010/preferences', { method: 'PUT', body: {
    VisibleColumnIds: [83703, 83702], Widths: { 83702: 240 },
  } });
  assert.equal(preference.Source, 'user');
  assert.deepEqual((await ok('/grids/1010/preferences')).Preference.VisibleColumnIds, [83703, 83702]);
  await ok('/grids/1010/preferences', { method: 'DELETE', headers: { 'If-Match': preference.OverrideVersion } });
  const exactFilter = await ok('/grids/query', { method: 'POST', body: {
    GridId: 1010, PageNumber: 1, PageSize: 25, IncludeSchema: true,
    ColumnIds: [83702, 83712, 83713], Sort: [{ ColumnId: 83713, Direction: 'desc' }],
    Filters: { Columns: { 83713: { Rule: { Id: 'salary', ColumnId: 83713, Operator: 'gt', Value: '80000.01' } } } },
  } });
  assert.equal(exactFilter.Data.TotalCount, 1);
  assert.equal(exactFilter.Data.Rows[0]['83713'], '85000.2500');
  const foreignPhones = await ok('/grids/query', { method: 'POST', body: { GridId: 1005, PageNumber: 1, PageSize: 25, ContextIds: { employee: '2' } } });
  assert.equal(foreignPhones.Data.TotalCount, 0);
  assert.equal((await request('/grids/query', { method: 'POST', body: { GridId: 1005, PageNumber: 1, PageSize: 25 } })).status, 400);
  assert.equal((await request('/employees/1', { method: 'PATCH', body: { rowVersion: base.rowVersion, stateId: stateOptions[0].id } })).status, 422);
  const gender = (await ok('/app-choices/options?groupId=1&valueMode=id')).items[0];
  assert.equal(typeof gender.value, 'number');
  assert.equal((await request('/employees/1', { method: 'PATCH', body: { rowVersion: base.rowVersion, statusChoiceId: gender.value } })).status, 422);
  const invalidPhone = await request('/employees/1', { method: 'PATCH', body: { rowVersion: base.rowVersion, phone: 'letters' } });
  assert.equal(invalidPhone.status, 422);
  assert.ok(invalidPhone.value.issues.some(issue => issue.field === 'phone' && issue.code === 'phone'));
  const next = await ok('/employees/1', { method: 'PATCH', body: {
    rowVersion: base.rowVersion, age: 0, consentStatus: false, salaryAmount: '999999999999999.9999',
    phone: '  +91 98765 43210  ',
    birthDate: '1990-02-28', workStartTime: '08:30:00', meetingLocalAt: '2026-12-11T10:15:00.125',
    extraDataJson: '{"नोट":"Привет"}', notesHtml: '<p>हिंदी</p><img src=x onerror=alert(1)>',
  } });
  assert.equal(next.age, 0);
  assert.equal(next.consentStatus, false);
  assert.equal(next.phone, '+91 98765 43210');
  assert.equal(next.birthDate, '1990-02-28');
  assert.equal(next.workStartTime, '08:30:00');
  assert.equal(next.meetingLocalAt, '2026-12-11T10:15:00.125');
  assert.equal(next.meetingTimeZoneId, base.meetingTimeZoneId);
  assert.equal(next.salaryAmount, '999999999999999.9999');
  assert.doesNotMatch(next.notesHtml, /onerror/);
  assert.equal((await request('/employees/1', { method: 'PATCH', body: { rowVersion: base.rowVersion, age: 1 } })).status, 409);
  assert.equal((await request('/employees/1', { method: 'PATCH', body: { rowVersion: next.rowVersion, managerEmployeeId: 2 } })).status, 422);
  const payload = { employeeCode: 'EMP-TEST', fullName: 'अनन्या', description: '', email: 'employee-smoke@example.test', isActive: true,
    salaryCurrencyId: base.salaryCurrencyId, statusChoiceId: base.statusChoiceId, quantity: '1.250',
    salaryAmount: '12000.0001', growthPercent: '10.0000' };
  const created = await ok('/employees', { method: 'POST', body: payload }, 201);
  await ok('/employees/' + created.employeeId, { method: 'DELETE' }, 409);
  await ok('/employees/' + created.employeeId, { method: 'PATCH', body: { rowVersion: created.rowVersion, isActive: false } });
  const dept = await ok('/departments', { method: 'POST', body: { code: 'QA-TEST', name: 'Quality', isActive: true } }, 201);
  await ok('/departments/' + dept.id, { method: 'PATCH', body: { rowVersion: dept.rowVersion, cityName: 'Nagpur' } });
  const archivedDept = await ok('/departments', { method: 'POST', body: { code: 'QA-OLD', name: 'Quality archived', isActive: false } }, 201);
  const archivedCountry = await ok('/countries', { method: 'POST', body: { isoCode: 'XZ', name: 'India archived', isActive: false } }, 201);
  for (const lookup of [
    { GridId: 1011, activeColumn: 83805, columns: [83802, 83803, 83804], idColumn: 83801, activeId: dept.id, archivedId: archivedDept.id, search: 'Quality' },
    { GridId: 1013, activeColumn: 84004, columns: [84002], idColumn: 84001, activeId: base.countryId, archivedId: archivedCountry.id, search: 'India' },
  ]) {
    const { GridId, activeColumn, columns, idColumn, activeId, archivedId, search } = lookup;
    const query = { GridId, PageNumber: 1, PageSize: 10, IncludeSchema: true, ColumnIds: columns, Search: search };
    const all = await ok('/grids/query', { method: 'POST', body: query });
    assert.ok(all.Data.Rows.some(row => Number(row[idColumn]) === archivedId));
    const active = await ok('/grids/query', { method: 'POST', body: {
      ...query,
      Filters: { Columns: { [activeColumn]: { Rule: { Id: 'lookup-active', ColumnId: activeColumn, Operator: 'isTrue' } } } },
    } });
    assert.ok(active.Data.Rows.some(row => Number(row[idColumn]) === activeId));
    assert.ok(active.Data.Rows.every(row => Number(row[idColumn]) !== archivedId));
    if (GridId === 1011) {
      const row = active.Data.Rows.find(row => Number(row[idColumn]) === activeId);
      assert.equal(row['83803'], 'QA-TEST');
      assert.equal(row['83804'], 'Nagpur');
    }
  }
  await ok('/departments/' + archivedDept.id, { method: 'DELETE' });
  await ok('/countries/' + archivedCountry.id, { method: 'DELETE' });
  await ok('/departments/' + dept.id, { method: 'DELETE' });
  for (const [route, body] of [
    ['skills', { code: 'TEST', name: 'Testing', isActive: true }],
    ['countries', { isoCode: 'ZZ', name: 'Fixture', isActive: true }],
    ['states', { countryId: base.countryId, code: 'TEST', name: 'Fixture', isActive: true }],
    ['cities', { stateId: base.stateId, code: 'TEST', name: 'Fixture', isActive: true }],
  ]) {
    const saved = await ok('/' + route, { method: 'POST', body }, 201);
    await ok('/' + route + '/' + saved.id, { method: 'PATCH', body: { name: 'Updated fixture' } });
    await ok('/' + route + '/' + saved.id, { method: 'DELETE' });
  }
  const addedPhone = await ok('/phones', { method: 'POST', body: { employeeId: 2, phoneType: 'Work', fullPhone: '00001011', dial: false, remarks: '' } }, 201);
  const addedAddress = await ok('/addresses', { method: 'POST', body: { entityTypeId: 102, entityId: '2', addressType: 'Business', completeAddress: 'Fixture address', map: false } }, 201);
  assert.equal(addedPhone.employeeId, 2);
  assert.equal(addedAddress.entityId, '2');
  const foreignOwner = { 'X-PTS-Employee-Owner': '1' };
  assert.equal((await request('/phones/' + addedPhone.phoneId, { headers: foreignOwner })).status, 404);
  assert.equal((await request('/addresses/' + addedAddress.addressId, { method: 'PATCH', headers: foreignOwner, body: { map: true } })).status, 404);
  assert.equal((await request('/phones/' + addedPhone.phoneId, { method: 'DELETE', headers: foreignOwner })).status, 404);
  await ok('/phones/' + addedPhone.phoneId, { method: 'DELETE' });
  await ok('/addresses/' + addedAddress.addressId, { method: 'DELETE' });
  const group = await ok('/app-choice-groups', { method: 'POST', body: { groupKey: 'fixture-group', groupName: 'Fixture group' } }, 201);
  await ok('/app-choice-groups/' + group.id, { method: 'PATCH', body: { groupName: 'Updated fixture group' } });
  const choice = await ok('/app-choices', { method: 'POST', body: { groupId: group.id, choiceCode: 'DEMO', choiceName: 'Demo choice' } }, 201);
  await ok('/app-choices/' + choice.id, { method: 'PATCH', body: { choiceName: 'Updated demo choice' } });
  await ok('/app-choices/' + choice.id, { method: 'DELETE' });
  await ok('/app-choice-groups/' + group.id, { method: 'DELETE' });
  console.log('PASS GridId queries, chooser, distinct, export, scoped rows and Employee/master/related CRUD against SQL Server');

  const privateDir = process.env.PTS_EMPLOYEE_TEST_PRIVATE;
  if (privateDir) {
    const admin = readFileSync(privateDir + '/admin.jwt', 'utf8');
    const limited = readFileSync(privateDir + '/limited.jwt', 'utf8');
    assert.equal((await ok('/account/ui-language', { token: admin })).userId, 1);
    await ok('/account/ui-language', { method: 'PUT', token: admin, body: { language: 'hi' } });
    assert.equal((await ok('/account/ui-language', { token: admin })).language, 'hi');
    await ok('/app-choices/' + gender.id + '/translations/hi', {
      method: 'PUT', token: admin, body: { displayLabel: 'परीक्षण विकल्प' },
    }, 204);
    const translatedChoice = (await ok('/app-choices/options?groupId=1&valueMode=id')).items.find(item => item.id === gender.id);
    assert.equal(translatedChoice.labels.hi, 'परीक्षण विकल्प');
    const pdf = new FormData();
    pdf.set('file', new Blob(['%PDF-1.7\nfixture'], { type: 'application/pdf' }), 'fixture.pdf');
    assert.equal((await client().request('/employee-files/resume', { method: 'POST', body: pdf })).status, 401);
    const file = await ok('/employee-files/resume', { method: 'POST', body: pdf }, 201);
    const employee = await ok('/employees/1', { method: 'PATCH', body: { rowVersion: next.rowVersion, resumeFileId: file.fileId } });
    await ok('/employee-files/' + file.fileId + '/content', { token: admin });
    assert.equal((await request('/employee-files/' + file.fileId, { token: limited })).status, 404);
    await ok('/employees/1', { method: 'PATCH', body: { rowVersion: employee.rowVersion, resumeFileId: null } });
    console.log('PASS signed-account language, choice label writes, file upload/download and unauthorized access denial');
  }

  const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const browserContext = await browser.newContext({ viewport: { width: 1450, height: 920 } });
    const page = await browserContext.newPage();
    page.setDefaultTimeout(12_000);
    const failures = [];
    await page.addInitScript(() => localStorage.setItem('app_form_preferences_v1', JSON.stringify({ showErrorMessages: true })));
    page.on('pageerror', error => failures.push(error.message));
    await signIn(page, '/app/employee/t/1000/1001');
    const link = page.locator('[role=grid]').getByText('राहुल शर्मा', { exact: true }).first();
    await link.waitFor();
    await link.click();
    const name = page.locator('input[name="fullName"]');
    await name.waitFor();
    const employeeFiles = page.locator('#employee-files input[type="file"]');
    assert.equal(await employeeFiles.count(), 2, 'Employee Detail renders Photo and Résumé upload inputs');
    for (const input of await employeeFiles.all()) {
      assert.ok(await input.isEnabled(), 'A signed-in Employee form enables uploads without the localization flag');
    }
    await name.fill('राहुल कुमार');
    await page.locator('.topbar .app-navbar-language').click();
    await page.getByRole('button', { name: 'हिंदी', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.lang === 'hi');
    assert.equal(await name.inputValue(), 'राहुल कुमार');
    const save = page.getByRole('button', { name: 'सहेजें', exact: true }).first();
    assert.equal(await save.isEnabled(), true, 'Employee Save is enabled after edit');
    const [patch] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/employees/1') && response.request().method() === 'PATCH', { timeout: 8000 }),
      save.click({ timeout: 4500 }),
    ]).catch(async error => {
      console.error('Save diagnosis', await page.locator('[aria-invalid=true]').evaluateAll(nodes => nodes.map(node => [node.getAttribute('name'), node.value])),
        await page.locator('[role=status],[role=alert]').allTextContents(), failures);
      throw error;
    });
    assert.equal(patch.status(), 200, await patch.text());
    assert.equal((await ok('/employees/1')).fullName, 'राहुल कुमार');
    await page.locator('.topbar .app-navbar-language').click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    const phoneSection = page.locator('[data-section-id="employee-phone-numbers"]');
    await phoneSection.getByRole('button', { name: 'Add Phone Numbers', exact: true }).first().click();
    const phonePopup = page.getByRole('dialog', { name: 'Phone Number editor' });
    assert.equal(await phonePopup.locator('.bs-phone-owner-name').innerText(), 'राहुल कुमार');
    const phoneType = phonePopup.getByRole('combobox', { name: /^Phone Type/ });
    await phoneType.fill('Res');
    await page.getByRole('option', { name: 'Residence', exact: true }).waitFor();
    await phoneType.press('Escape');
    assert.equal(await phonePopup.isVisible(), true);
    await phoneType.fill('Res');
    await page.getByRole('option', { name: 'Residence', exact: true }).click();
    await phonePopup.getByRole('textbox', { name: 'Phone Number', exact: true }).fill('+91 00000 02001');
    const [phoneSaved] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/phones') && response.request().method() === 'POST'),
      phonePopup.getByRole('button', { name: 'Save Phone', exact: true }).click(),
    ]);
    assert.equal(phoneSaved.status(), 201);
    const phone = await phoneSaved.json();
    assert.equal(phone.employeeId, 1);
    assert.equal(phone.phoneType, 'Residence');
    await phonePopup.waitFor({ state: 'hidden' });

    const addressSection = page.locator('[data-section-id="postal-addresses"]');
    await addressSection.getByRole('button', { name: 'Add Postal Addresses', exact: true }).first().click();
    const addressPopup = page.getByRole('dialog', { name: 'Postal Address editor' });
    assert.equal(await addressPopup.locator('.bs-address-owner-name').innerText(), 'राहुल कुमार');
    await addressPopup.getByRole('combobox', { name: /^Address Type/ }).fill('Mail');
    await page.getByRole('option', { name: 'Mailing', exact: true }).click();
    await addressPopup.getByRole('textbox', { name: 'Complete Address' }).fill('UI fixture address');
    const [addressSaved] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/addresses') && response.request().method() === 'POST'),
      addressPopup.getByRole('button', { name: 'Save Address', exact: true }).click(),
    ]);
    assert.equal(addressSaved.status(), 201);
    const address = await addressSaved.json();
    assert.equal(address.entityId, '1');
    assert.equal(address.addressType, 'Mailing');
    await addressPopup.waitFor({ state: 'hidden' });

    await page.locator('[data-field="employmentTypeChoiceId"]')
      .getByRole('button', { name: 'Manage choices', exact: true }).click();
    const choicePopup = page.getByRole('dialog', { name: 'Manage Employment Type' });
    const choiceRow = choicePopup.getByRole('row').filter({ hasText: 'Full-time' });
    await choiceRow.getByRole('button', { name: 'Select', exact: true }).click();
    await choicePopup.waitFor({ state: 'hidden' });
    const [choiceSaved] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/employees/1') && response.request().method() === 'PATCH'),
      page.getByRole('button', { name: 'Save', exact: true }).first().click(),
    ]);
    const choicePayload = choiceSaved.request().postDataJSON();
    assert.equal(typeof choicePayload.employmentTypeChoiceId, 'number');
    assert.equal(choiceSaved.status(), 200, await choiceSaved.text());

    await checkEmployeeSelectors(page, base, alternateCountry, stateOptions[0]);
    console.log('PASS inline lookup threshold, stale-scope handling, populated columns, scoped IDs, manager actions and Custom Label save/reopen.');

    for (const [route, gridId] of [
      ['departments/t/1100/1101', 1011], ['phone-numbers/t/1200/1201', 1003],
      ['addresses/t/1300/1301', 1004], ['app-choices/t/1400/1401', 1008],
      ['app-choice-groups/t/1500/1501', 1009], ['skills/t/1600/1601', 1012],
      ['countries/t/1700/1701', 1013], ['states/t/1800/1801', 1014], ['cities/t/1900/1901', 1015],
    ]) {
      const modulePage = await browserContext.newPage();
      modulePage.on('pageerror', error => failures.push(error.message));
      try {
        await Promise.all([
          modulePage.waitForResponse(response => response.url().endsWith('/grids/query')
            && response.status() === 200 && response.request().postDataJSON()?.GridId === gridId),
          modulePage.goto(app + '/app/' + route),
        ]);
        await modulePage.getByRole('columnheader').first().waitFor();
      } catch (error) {
        throw new Error('Failed to open GridId ' + gridId + ' at ' + route, { cause: error });
      } finally { await modulePage.close(); }
    }
    assert.deepEqual(failures, []);
    console.log('PASS Chromium ten module Lists, Employee link and Unicode Save, related popups and GridId choice selection');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
