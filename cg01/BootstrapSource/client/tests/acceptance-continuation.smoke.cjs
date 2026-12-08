// Live API acceptance. Run only against a new disposable SQL fixture, never company data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { client } = require('./account-test.cjs');
const metadata = require('./fixtures/sql-resource-identities.cjs');

assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1');
const output = path.join(process.env.PTS_TEST_OUTPUT, 'continuation');
fs.mkdirSync(output, { recursive: true });
const results = [];
async function check(id, expected, action) {
  try {
    const actual = await action();
    results.push({ id, expected, actual, status: 'Passed' });
  } catch (error) {
    results.push({ id, expected, actual: error.stack, status: 'Failed' });
  }
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
  console.log(results.at(-1).status, id, results.at(-1).status === 'Failed' ? results.at(-1).actual : '');
}
async function expect(account, status, route, options) {
  const response = await account.request(route, options);
  assert.equal(response.status, status, `${route}: ${JSON.stringify(response.value)}`);
  return response;
}
const post = body => ({ method: 'POST', body });
const query = (GridId, ContextIds = {}) => ({
  GridId, ContextIds, PageNumber: 1, PageSize: 2, IncludeSchema: true,
  Sort: [], Search: '', Filters: { Columns: {}, Advanced: { Id: 'root', Combinator: 'and', Rules: [] } },
});

async function run() {
  const user = client(), other = client(), admin = client();
  const a = await user.login('EMP-001');
  const b = await other.login('EMP-002');
  const administrator = await admin.login('ADMIN');
  for (const login of [a, b, administrator]) assert.equal(login.status, 200);
  const types = (await expect(user, 200, '/entity-types')).value;
  const employeeType = types.find(row => row.entityTypeCode === 'EMP').entityTypeId;
  const employee = (await expect(user, 200, '/employees/1')).value;

  await check('ROLES / MR013', 'Two active Roles update an existing cookie session, revoked/inactive Roles disappear, and last-ADMIN protection remains enforced.', async () => {
    const roles = [], assignments = [];
    const suffix = randomUUID().slice(0, 8);
    try {
      for (let index = 0; index < 2; index++) {
        const role = (await expect(admin, 201, '/roles', post({ code: `ACCEPT_${suffix}_${index}`, name: `Acceptance Role ${index}`, isActive: true }))).value;
        roles.push(role);
        const assignment = (await expect(admin, 201, `/users/${a.value.userId}/roles`, post({ roleId: role.id }))).value;
        assignments.push(assignment.id);
      }
      const me = (await expect(user, 200, '/auth/me')).value;
      for (const role of roles) assert.ok(me.roles.some(claim => claim.roleId === role.id));
      await expect(admin, 409, `/users/${a.value.userId}/roles`, post({ roleId: roles[0].id }));
      await expect(user, 403, '/roles', post({ code: 'DENIED_FIXTURE', name: 'Denied' }));
      await expect(admin, 200, `/users/${a.value.userId}/roles/remove`, post({ assignmentIds: [assignments[0]] }));
      assignments.shift();
      assert.ok(!(await expect(user, 200, '/auth/me')).value.roles.some(claim => claim.roleId === roles[0].id));
      await expect(admin, 200, '/roles/' + roles[1].id, { method: 'PATCH', body: { rowVersion: roles[1].rowVersion, isActive: false } });
      assert.ok(!(await expect(user, 200, '/auth/me')).value.roles.some(claim => claim.roleId === roles[1].id));
      await expect(admin, 422, `/users/${b.value.userId}/roles`, post({ roleId: roles[1].id }));
      const membership = (await expect(admin, 200, '/grids/query', post({
        ...query(1028, { userId: administrator.value.userId }), ColumnIds: [85102, 85103],
      }))).value;
      const administratorRole = administrator.value.roles.find(role => role.roleCode === 'ADMIN');
      const protectedAssignment = membership.Data.Rows.find(row => row['85103'] === administratorRole.roleId)['85101'];
      await expect(admin, 409, `/users/${administrator.value.userId}/roles/remove`, post({ assignmentIds: [protectedAssignment] }));
      assert.ok((await expect(admin, 200, '/auth/me')).value.roles.some(role => role.roleCode === 'ADMIN'));
      return 'Live multi-role cookie refresh, duplicate/inactive guards, revocation, ordinary-user denial and last-ADMIN protection passed.';
    } finally {
      if (assignments.length) await expect(admin, 200, `/users/${a.value.userId}/roles/remove`, post({ assignmentIds: assignments }));
      for (const role of roles) await expect(admin, 200, '/roles/' + role.id, { method: 'DELETE' });
    }
  });

  await check('PREF01 / MR022', 'Every one of the 11 registered keys saves, reads, rejects invalid types, and restores its prior override.', async () => {
    const route = '/account/preferences';
    const initial = (await expect(user, 200, route)).value;
    const values = {
      'format.date': 'iso', 'format.time': '24h', 'format.timeZone': 'Europe/London',
      'format.numericAlignment': 'center', 'grid.density': 'compact', 'grid.verticalAlign': 'bottom',
      'grid.cellWrap': true, 'grid.horizontalLines': false, 'grid.verticalLines': false,
      'ui.language': 'hi', 'notification.quietHours': '22:00-07:00',
    };
    assert.deepEqual(Object.keys(initial.values).sort(), Object.keys(values).sort());
    try {
      for (const [key, value] of Object.entries(values)) {
        const saved = await expect(user, 200, route, { method: 'PATCH', body: { [key]: value } });
        assert.equal(saved.value.values[key], value);
        const noOp = await expect(user, 200, route, { method: 'PATCH', body: { [key]: value } });
        assert.equal(noOp.headers.get('etag'), saved.headers.get('etag'));
        for (const invalid of [[], {}, 42]) await expect(user, 422, route, { method: 'PATCH', body: { [key]: invalid } });
      }
      const before = await expect(user, 200, route);
      await expect(user, 422, route, { method: 'PATCH', body: { 'ui.language': 'en', 'unknown.key': true } });
      assert.deepEqual((await expect(user, 200, route)).value, before.value);
      await expect(user, 404, route + '/unknown.key', { method: 'DELETE' });
      const unchanged = await expect(user, 304, route, { headers: { 'If-None-Match': before.headers.get('etag') } });
      assert.equal(unchanged.value, '');
    } finally {
      const restore = Object.fromEntries(Object.keys(values).map(key => [key, initial.overrides.includes(key) ? initial.values[key] : null]));
      const restored = (await expect(user, 200, route, { method: 'PATCH', body: restore })).value;
      assert.deepEqual(restored.values, initial.values);
      assert.deepEqual([...restored.overrides].sort(), [...initial.overrides].sort());
    }
    return 'All 11 keys, 33 wrong-type denials, atomic unknown-key denial, no-op ETags, 304 and restoration passed.';
  });

  const sources = [
    ['Department'], ['Country'], ['Skill'], ['State'], ['StateByCountry', { countryId: employee.countryId }],
    ['City'], ['CityByState', { stateId: employee.stateId }], ['Currency'], ['TimeZone'], ['PhoneOwner'], ['Role'], ['EmployeeManager'],
  ];
  for (const [sourceKey, filters] of sources) {
    await check(`OPT ${sourceKey} / MR029, MR039`, 'Live list/search/resolve preserves typed identities and parent scope.', async () => {
      const account = sourceKey === 'Role' ? admin : user;
      const send = async parameters => {
        const response = await expect(account, 200, '/dropdown-options/query', post({ sources: [{ requestKey: 'one', sourceKey, filters, ...parameters }] }));
        const result = response.value.sources[0];
        assert.equal(result.requestKey, 'one'); assert.equal(result.sourceKey, sourceKey); assert.equal(result.status, 'ok');
        return result;
      };
      const list = await send({ mode: 'list' });
      assert.ok(Array.isArray(list.items)); assert.equal(typeof list.hasMore, 'boolean');
      assert.ok(list.items.length > 0 && list.items.length <= 500);
      for (const item of list.items) {
        assert.equal(typeof item.value, sourceKey === 'PhoneOwner' ? 'string' : 'number');
        assert.equal(typeof item.displayText, 'string');
      }
      const item = list.items[0];
      const resolved = await send({ mode: 'resolve', selectedValues: [item.value] });
      assert.equal(resolved.items[0].value, item.value); assert.equal(resolved.items[0].displayText, item.displayText);
      const search = await send({ mode: 'search', searchText: item.displayText.slice(0, 2), limit: 100 });
      assert.ok(search.items.length <= 100);
      if (sourceKey === 'Role') {
        for (const mode of ['list', 'search', 'resolve']) {
          const denied = await expect(user, 200, '/dropdown-options/query', post({ sources: [{ requestKey: 'denied', sourceKey, mode, ...(mode === 'search' ? { searchText: 'ad' } : mode === 'resolve' ? { selectedValues: [item.value] } : {}) }] }));
          assert.equal(denied.value.sources[0].status, 'error'); assert.equal(denied.value.sources[0].items, undefined);
        }
      }
      return `${list.items.length} list rows; typed resolve and bounded search; role denial where applicable.`;
    });
  }
  await check('OPT-NEG / MR029, MR039', 'Malformed batches and retired aliases are denied for an authenticated caller.', async () => {
    for (const sources of [[], [{ requestKey: 'x', sourceKey: 'StateByCountry', mode: 'list' }], [{ requestKey: 'x', sourceKey: 'Department', mode: 'search', searchText: 'x' }], [{ requestKey: 'x', sourceKey: 'Department;DROP TABLE Users', mode: 'list' }], [{ requestKey: 'x', sourceKey: 'Department', mode: 'resolve', selectedValues: ['1'] }]]) {
      await expect(user, 400, '/dropdown-options/query', post({ sources }));
    }
    await expect(user, 400, '/dropdown-options/query', { ...post({ sources: [{ requestKey: 'x', sourceKey: 'Country', mode: 'list' }] }), verify: false });
    for (const route of ['/departments/options', '/skills/options', '/countries/options', '/states/options', '/cities/options', '/employees/catalog/currencies', '/employees/catalog/timezones', '/phones/employee-options']) await expect(user, 404, route);
    await expect(user, 404, '/options/query', post({ sources: [{ requestKey: 'old', sourceKey: 'Country', mode: 'list' }] }));
    return 'Strict batch/parser, CSRF and all retired route denials passed.';
  });

  await check('PREVIEW / MR051, MR055', 'Live Employee preview has the bounded contract, no-store, canonical ID validation and no credential fields.', async () => {
    const route = '/record-previews/employees/1?view=employee-summary';
    const response = await expect(user, 200, route);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.equal(response.value.recordId, '1'); assert.equal(response.value.module, 'employees');
    assert.doesNotMatch(JSON.stringify(response.value), /passwordHash|tokenHash|connectionString|salaryAmount|notesHtml/i);
    for (const id of ['0', '-1', '01', '2147483648', 'abc']) await expect(user, 400, `/record-previews/employees/${id}?view=employee-summary`);
    for (const suffix of ['', '?view=other', '?view=employee-summary&extra=x', '?view=employee-summary&view=employee-summary']) await expect(user, 400, '/record-previews/employees/1' + suffix);
    await expect(user, 404, '/record-previews/employees/2147483647?view=employee-summary');
    return 'Actual SQL-backed bounded document, canonical-ID/query and missing-record denials passed.';
  });

  let notice;
  await check('NOTICE / MR019', 'An administrator publishes a normal notice to explicit disposable recipients.', async () => {
    const response = await expect(admin, 200, '/notifications/publishing', post({ eventId: randomUUID(), userIds: [a.value.userId], template: 'OfficeAnnouncement', severity: 'Normal', lockMode: 'None', subject: 'Acceptance fixture', customMessage: 'Isolated live grid acceptance.' }));
    notice = response.value.id;
    assert.ok(notice); return 'Published a non-locking test notice.';
  });

  const grids = JSON.parse(fs.readFileSync(process.env.PTS_ACCEPTANCE_CATALOG, 'utf8'));
  assert.equal(grids.length, 38, 'Expected the unchanged canonical 38-grid catalog.');
  const logContext = (await expect(admin, 200, '/application-logs/context')).value;
  const contexts = {
    1005: { employee: '1' }, 1006: { entityTypeId: employeeType, entityId: '1' }, 1007: { group: 1 },
    1017: { country: employee.countryId }, 1018: { state: employee.stateId },
    1019: { entityTypeId: employeeType, entityId: '1' }, 1020: { entityTypeId: employeeType, entityId: '1' },
    1021: { logQuery: logContext.token }, 1026: { userId: a.value.userId }, 1027: { userId: a.value.userId },
    1028: { userId: a.value.userId }, 1029: { roleId: administrator.value.roles[0].roleId },
    1030: { entityTypeId: employeeType, entityId: '1' }, 1031: { entityTypeId: employeeType, entityId: '1' },
    1032: { entityTypeId: employeeType, entityId: '1' },
    1039: { notificationId: notice }, 1040: { notificationId: notice }, 1041: { notificationId: notice },
  };
  for (const row of grids) {
    const id = row.GridId;
    await check(`GRID ${id} / MR024, MR025`, 'Each canonical GridId executes with its authorized context and bounded page, preserving schema and preference scope.', async () => {
      const own = [1006, 1019, 1020, 1030, 1031, 1032].includes(id);
      const account = own ? user : admin;
      if (id === 1022) {
        const logs = (await expect(admin, 200, '/grids/query', post(query(1021, contexts[1021])))).value;
        assert.ok(logs.Data.Rows.length, 'A real API log is required for timeline acceptance.');
        const detail = (await expect(admin, 200, '/application-logs/' + logs.Data.Rows[0]['84501'])).value;
        assert.ok(detail.timelineToken, 'A correlated log is required for timeline acceptance.');
        contexts[1022] = { logQuery: detail.timelineToken };
      }
      const request = query(id, contexts[id] || {});
      const response = (await expect(account, 200, '/grids/query', post(request))).value;
      assert.equal(response.GridId, id); assert.ok(Array.isArray(response.Schema.Columns));
      assert.ok(response.Data.Rows.length <= 2); assert.ok(response.Data.TotalCount >= response.Data.Rows.length);
      if ([1030, 1031, 1032].includes(id)) {
        await expect(account, 404, `/grids/${id}/preferences`); // Lifecycle grids disable the column chooser.
      } else {
        const prefs = (await expect(account, 200, `/grids/${id}/preferences`)).value;
        assert.equal(prefs.GridId, id); assert.equal(prefs.UserId, own ? a.value.userId : administrator.value.userId);
      }
      const page2 = (await expect(account, 200, '/grids/query', post({ ...request, PageNumber: 2 }))).value;
      assert.equal(page2.Data.TotalCount, response.Data.TotalCount);
      const column = response.Schema.Columns.find(column => !column.IsHidden && column.ColumnId !== row.RowIdColumnId);
      if (column) {
        const distinct = (await expect(account, 200, '/grids/distinct-values', post({ ...request, ColumnId: column.ColumnId }))).value;
        assert.ok(Array.isArray(distinct.values));
      }
      return `${response.Data.TotalCount} matching rows; page, schema, preference identity and distinct checked.`;
    });
  }

  await check('GRID-PREF / MR024, MR065', 'Column order and widths persist per account with stale-write 409 and restoration.', async () => {
    const route = '/grids/1011/preferences';
    const initial = (await expect(user, 200, route)).value;
    assert.equal(initial.Source, 'default', 'Use an isolated fixture without an existing Department preference.');
    const beforeOther = (await expect(other, 200, route)).value;
    let saved;
    try {
      saved = (await expect(user, 200, route, { method: 'PUT', body: { VisibleColumnIds: [83803, 83802], Widths: { 83803: 240 } } })).value;
      assert.deepEqual(saved.Preference.VisibleColumnIds, [83803, 83802]);
      assert.equal(saved.Preference.Widths['83803'], 240);
      await expect(user, 409, route, { method: 'PUT', body: { VisibleColumnIds: [83802] } });
      await expect(user, 409, route, { method: 'DELETE' });
      for (const ids of [[], [83802, 83802], [999999], ['83802']]) await expect(user, 400, route, { method: 'PUT', headers: { 'If-Match': saved.OverrideVersion }, body: { VisibleColumnIds: ids } });
      assert.deepEqual((await expect(other, 200, route)).value, beforeOther);
    } finally {
      if (saved) await expect(user, 200, route, { method: 'DELETE', headers: { 'If-Match': saved.OverrideVersion } });
    }
    assert.equal((await expect(user, 200, route)).value.Source, 'default');
    return 'Order/width, account isolation, stale PUT/DELETE, invalid columns and reset passed.';
  });

  await check('TOOLBAR / MR058', 'All manifest page scopes return typed sparse visibility overrides; malformed scopes are rejected.', async () => {
    for (const tab of metadata.tabs) {
      const response = await expect(user, 200, '/toolbar-actions?childTabId=' + tab.tabId);
      assert.equal(response.value.childTabId, tab.tabId);
      assert.ok(Array.isArray(response.value.overrides));
      for (const row of response.value.overrides) { assert.equal(typeof row.actionId, 'number'); assert.equal(typeof row.isVisible, 'boolean'); }
    }
    for (const value of ['0', '-1', 'abc']) await expect(user, 400, '/toolbar-actions?childTabId=' + value);
    await expect(user, 400, '/section-toolbar-actions?childTabId=1002&sectionId=');
    return `${metadata.tabs.length} registered manifest scopes and malformed scope denials passed.`;
  });

  await check('GRID-NEG / MR025, MR068', 'Ordinary accounts cannot reach management/diagnostic grids, unknown GridIds, or forged owner contexts.', async () => {
    for (const GridId of [1021, 1022, 1024, 1025, 1026, 1027, 1028, 1029, 1037, 1039, 1040]) await expect(user, 403, '/grids/query', post(query(GridId)));
    await expect(user, 404, '/grids/query', post(query(999999)));
    for (const GridId of [1019, 1020, 1030, 1031, 1032]) {
      await expect(user, 400, '/grids/query', post(query(GridId)));
      await expect(user, 403, '/grids/query', post(query(GridId, { entityTypeId: employeeType, entityId: '2' })));
    }
    await expect(user, 409, '/grids/query', { ...post(query(1033)), headers: { 'X-Notification-Account': String(b.value.userId) } });
    return 'Management/diagnostic/publishing, unknown catalog, owner and notification-account denials passed.';
  });
  process.exitCode = results.some(row => row.status === 'Failed') ? 1 : 0;
}
run().catch(error => { console.error(error.stack); process.exitCode = 1; });
