// Actual HTTP test. Run ONLY in a freshly bootstrapped disposable database with the documented fixtures.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { client } = require('./account-test.cjs');
assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1', 'Disposable SQL fixture acknowledgement required');
assert.ok(process.env.PTS_TEST_ADMIN_PASSWORD && process.env.PTS_TEST_PASSWORD, 'Provide disposable ADMIN and demo credentials');
const q = owner => '?' + new URLSearchParams(owner);
const write = (method, body) => ({ method, body });
let checks = 0;
async function expect(c, status, path, options) {
  const r = await c.request(path, options);
  assert.equal(r.status, status, `${path}: ${JSON.stringify(r.value)}`);
  console.log('PASS:', status, options?.method || 'GET', path); checks++;
  return r.value;
}
function form(values, text = '%PDF-1.7\nDN-01 disposable fixture') {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, String(v));
  f.set('file', new Blob([text], { type: 'application/pdf' }), 'dn01.pdf');
  return f;
}
(async () => {
  const admin = client(), employee = client(), reader = client(), anon = client();
  assert.equal((await admin.login('ADMIN', process.env.PTS_TEST_ADMIN_PASSWORD)).status, 200);
  assert.equal((await employee.login('EMP-001')).status, 200);
  assert.equal((await reader.login('EMP-002')).status, 200);
  const me = await expect(admin, 200, '/auth/me');
  assert.ok(me.roles.some(r => r.roleCode === 'ADMIN'));
  const type = (await expect(admin, 200, '/entity-types')).find(x => x.entityTypeCode === 'EMP').entityTypeId;
  const one = { entityTypeId: type, entityId: '1' }, two = { entityTypeId: type, entityId: '2' };
  const access = o => '/documents/owner-access' + q(o);
  const profile = o => '/employee-files/owner-access' + q(o);
  const grid = (GridId, ContextIds = one) => ({ GridId, ContextIds, PageSize: 20, PageNumber: 1, IncludeSchema: true });
  assert.equal((await expect(admin, 200, access(one))).canWrite, true);
  assert.equal((await expect(admin, 200, access(two))).canWrite, true);
  assert.equal((await expect(employee, 200, access(one))).canWrite, true);
  await expect(employee, 403, access(two));
  assert.equal((await expect(reader, 200, access(one))).canWrite, false);
  await expect(anon, 401, access(one));
  await expect(admin, 400, access({ ...one, entityId: '01' }));
  await expect(admin, 404, access({ ...one, entityId: '2147483647' }));
  await expect(admin, 404, access({ entityTypeId: 2147483647, entityId: '1' }));
  // No legacy grant for standalone ADMIN. Profile and Address behavior remain distinct.
  await expect(admin, 403, profile(one));
  await expect(admin, 403, '/grids/query', write('POST', grid(1032)));
  assert.equal((await expect(employee, 200, profile(one))).canWrite, true);
  await expect(admin, 200, '/grids/query', write('POST', grid(1006)));
  const suffix = randomUUID().slice(0, 8);
  const choice = (await expect(admin, 200, '/app-choices/options?groupId=5&valueMode=id')).items[0];
  const doc = await expect(admin, 201, '/documents', write('POST', form({ ...one, title: 'DN01 document ' + suffix, documentTypeChoiceId: choice.id })));
  const docPath = '/documents/' + doc.documentId;
  await expect(admin, 200, docPath + q(one));
  await expect(admin, 404, docPath + q(two));
  await expect(reader, 403, docPath + q(one), write('PATCH', { rowVersion: doc.rowVersion, title: 'Denied' }));
  const edited = await expect(admin, 200, docPath + q(one), write('PATCH', { rowVersion: doc.rowVersion, title: 'DN01 updated ' + suffix }));
  await expect(admin, 200, docPath + '/content' + q(one));
  await expect(admin, 200, docPath + '/replace-file' + q(one), write('POST', form({ rowVersion: edited.rowVersion }, '%PDF-1.7\nDN01 version 2')));
  const versions = await expect(admin, 200, '/grids/query', write('POST', { ...grid(1030), ColumnIds: [85502,85505,85506,85511] }));
  const old = versions.Data.Rows.find(r => r['85502'] === doc.documentId && r['85505'] === 1);
  assert.ok(old, 'Retained first version visible');
  await expect(admin, 200, `/documents/versions/${old['85501']}/content` + q(one));
  let state = await expect(admin, 200, docPath + '/lifecycle' + q(one));
  state = await expect(admin, 200, docPath + '/lifecycle/restore-version' + q(one), write('POST', { rowVersion: state.rowVersion, operationId: randomUUID(), versionId: old['85501'] }));
  state = await expect(admin, 200, docPath + '/lifecycle/delete' + q(one), write('POST', { rowVersion: state.rowVersion, operationId: randomUUID() }));
  await expect(admin, 200, '/grids/query', write('POST', grid(1031)));
  await expect(admin, 200, docPath + '/lifecycle/restore' + q(one), write('POST', { rowVersion: state.rowVersion, operationId: randomUUID() }));
  const note = await expect(admin, 201, '/notes', write('POST', { ...one, subject: 'DN01 note ' + suffix, noteHtml: '<p>Disposable test</p>' }));
  const notePath = '/notes/' + note.noteId;
  await expect(admin, 200, notePath + q(one));
  await expect(admin, 404, notePath + q(two));
  await expect(reader, 403, notePath + q(one), write('PATCH', { rowVersion: note.rowVersion, subject: 'Denied' }));
  await expect(admin, 200, notePath + q(one), write('PATCH', { rowVersion: note.rowVersion, subject: 'DN01 changed ' + suffix }));
  for (const [id, column] of [[1019,84302],[1020,84402]]) {
    const body = grid(id);
    const rows = await expect(admin, 200, '/grids/query', write('POST', body));
    assert.ok(rows.Data.Rows.some(r => String(r[column]).includes(suffix)));
    await expect(admin, 200, '/grids/distinct-values', write('POST', { ...body, ColumnId: column }));
    await expect(admin, 200, '/grids/export', write('POST', { ...body, Format: 'csv' }));
    await expect(admin, 200, '/exports/download', write('POST', { GridQuery: body, Format: 'csv', Scope: 'allMatching' }));
    await expect(employee, 403, '/grids/query', write('POST', grid(id, two)));
    await expect(admin, 400, '/grids/query', write('POST', { GridId: id, ContextIds: { ...one, extra: 1 } }));
  }
  console.log(`PASS: ${checks} HTTP status assertions plus role, access, version and grid assertions.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
