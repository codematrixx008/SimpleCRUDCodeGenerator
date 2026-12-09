/**
 * P16 runtime regression of the real TypeScript API transport in isolation.
 * Requires the project's existing devDependency `typescript`, NOT a browser,
 * backend, or added test package. Execute after `npm ci` in client/.
 */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const apiRoot = path.resolve(__dirname, '../src/framework/data/api');
function loadTypeScript(filename, resolveImport) {
  const source = fs.readFileSync(filename, 'utf8');
  const js = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', js)(resolveImport, module, module.exports);
  return module.exports;
}
const failure = loadTypeScript(path.join(apiRoot, 'apiFailure.ts'), () => { throw Error('Unexpected import'); });
let requests = [];
let responder = async () => Response.json({ id: 1 });
const { apiRequest, createCrudApi, ApiRequestError } = loadTypeScript(path.join(apiRoot, 'crudApi.ts'), id => {
  if (id.includes('accountSession')) return {
    accountFetch: async (url, init) => {
      requests.push({ url, init });
      return responder(url, init);
    },
  };
  if (id.includes('runtimeEnv')) return { employeeEnvironment: { employeeGridApiUrl: '/api' } };
  if (id.includes('apiFailure')) return failure;
  if (id.includes('dropdownOptionMutationEvents')) return loadTypeScript(path.resolve(apiRoot, '../../dropdowns/dropdownOptions/dropdownOptionMutationEvents.ts'), () => { throw Error('Unexpected import'); });
  throw Error('Unexpected import ' + id);
});
function setup(next = async () => Response.json({ id: 1 })) { requests = []; responder = next; }

test('shared CRUD client keeps existing route, verb and encoded ID contracts', async () => {
  setup();
  const crud = createCrudApi('/departments');
  await crud.get(5);
  await crud.create({ code: 'HR', name: 'Human Resources', isActive: false, cityName: null });
  await crud.update(5, { code: 'HR', isActive: false, category: null, rowVersion: 'AQID' });
  await crud.remove(5);
  assert.deepEqual(requests.map(({ url, init }) => [url, init.method]), [
    ['/api/departments/5', 'GET'], ['/api/departments', 'POST'],
    ['/api/departments/5', 'PATCH'], ['/api/departments/5', 'DELETE'],
  ]);
  assert.deepEqual(JSON.parse(requests[1].init.body), { code: 'HR', name: 'Human Resources', isActive: false, cityName: null });
  assert.deepEqual(JSON.parse(requests[2].init.body), { code: 'HR', isActive: false, category: null, rowVersion: 'AQID' });
  assert.equal(requests[1].init.headers['content-type'], 'application/json');
});

test('PATCH never drops explicit false, zero, null or empty-string fields', async () => {
  setup();
  await apiRequest('/phones/7', 'PATCH', { dial: false, attempts: 0, remarks: '', secondary: null });
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    dial: false, attempts: 0, remarks: '', secondary: null,
  });
});

test('multipart request preserves FormData without forcing JSON Content-Type', async () => {
  setup();
  const form = new FormData();
  form.set('title', 'Contract');
  form.set('entityTypeId', '100');
  await apiRequest('/documents', 'POST', form);
  assert.equal(requests[0].init.body, form);
  assert.equal(Object.keys(requests[0].init.headers).length, 0);
  assert.equal(requests[0].init.method, 'POST');
});

test('API request passes AbortSignal and caller headers without rewriting them', async () => {
  setup();
  const controller = new AbortController();
  await apiRequest('/roles/3', 'GET', undefined, { signal: controller.signal, headers: { 'If-Match': '"x"' } });
  assert.equal(requests[0].init.signal, controller.signal);
  assert.equal(requests[0].init.headers['If-Match'], '"x"');
});

test('422 keeps status, field errors, stable issues, code, traceId and message', async () => {
  setup(async () => Response.json({
    error: 'Invalid department', errors: { code: 'Invalid code' },
    code: 'VALIDATION_ERROR', issues: [{ field: 'code', code: 'required' }],
  }, { status: 422, headers: { 'X-Request-ID': 'trace-22' } }));
  await assert.rejects(apiRequest('/departments', 'POST', {}), error => {
    assert.ok(error instanceof ApiRequestError);
    assert.equal(error.status, 422);
    assert.equal(error.code, 'VALIDATION_ERROR');
    assert.equal(error.errors.code, 'Invalid code');
    assert.deepEqual(error.issues, [{ field: 'code', code: 'required' }]);
    assert.equal(error.traceId, 'trace-22');
    assert.match(error.message, /Invalid department/);
    return true;
  });
});

test('409 conflict and 401 auth errors remain distinct HTTP failures', async () => {
  for (const [status, code] of [[409, 'ROW_VERSION_CONFLICT'], [401, 'UNAUTHORIZED']]) {
    setup(async () => Response.json({ error: 'Rejected', code }, { status }));
    await assert.rejects(apiRequest('/roles/2', 'PATCH', { rowVersion: 'old' }), error => {
      assert.equal(error.status, status);
      assert.equal(error.code, code);
      return true;
    });
  }
});

test('network errors normalize, while cancellation propagates for callers to handle', async () => {
  setup(async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(apiRequest('/departments/1'), error => {
    assert.ok(error instanceof ApiRequestError);
    assert.equal(error.status, 0);
    assert.equal(error.category, 'network');
    return true;
  });
  const abort = new DOMException('Cancelled', 'AbortError');
  setup(async () => { throw abort; });
  await assert.rejects(apiRequest('/departments/1'), error => error === abort);
});

test('successful no-body responses do not cause an invalid JSON exception', async () => {
  setup(async () => new Response(null, { status: 204 }));
  assert.equal(await apiRequest('/notifications/4/actions', 'POST', { action: 'Read' }), null);
});

const moduleRoot = path.resolve(__dirname, '../src/modules');
const genericModules = [
  ['departments', 'department', '/departments'], ['skills', 'skill', '/skills'],
  ['countries', 'country', '/countries'], ['states', 'state', '/states'],
  ['cities', 'city', '/cities'], ['roles', 'role', '/roles'],
  ['appChoices', 'appChoice', '/app-choices'],
  ['appChoicesGroups', 'appChoiceGroup', '/app-choice-groups'],
  ['employee', 'employee', '/employees'], ['phoneNumbers', 'phone', '/phones'],
  ['addresses', 'address', '/addresses'],
];

test('all 11 standard module providers keep exact API bases and PATCH payloads', async () => {
  setup();
  for (const [folder, stem, route] of genericModules) {
    const implementation = loadTypeScript(path.join(moduleRoot, folder, 'data', `${stem}.api.ts`), id => {
      if (id.includes('crudApi')) return { createCrudApi, apiRequest };
      throw Error('Unexpected runtime dependency in provider ' + id);
    });
    const provider = Object.entries(implementation).find(([key]) => key.endsWith('ApiProvider'))?.[1];
    assert.ok(provider, `${folder}: API provider missing`);
    await provider.get(12);
    await provider.update(12, { isActive: false, referenceNo: 0, notes: null });
    const recent = requests.slice(-2);
    assert.deepEqual(recent.map(({ url, init }) => [url, init.method]), [
      [`/api${route}/12`, 'GET'], [`/api${route}/12`, 'PATCH'],
    ], folder);
    assert.deepEqual(JSON.parse(recent[1].init.body), { isActive: false, referenceNo: 0, notes: null }, folder);
  }
});

test('Note owner context and PATCH token remain on their existing routes', async () => {
  setup();
  const { noteApi } = loadTypeScript(path.join(moduleRoot, 'notes/data/note.api.ts'), id => {
    if (id.includes('crudApi')) return { apiRequest };
    if (id.includes('ownedSection.types')) return { ownerQuery: owner => `entityTypeId=${owner.entityTypeId}&entityId=${encodeURIComponent(owner.entityId)}` };
    throw Error('Unexpected Note import ' + id);
  });
  const owner = { entityTypeId: 3, entityId: 'AB C' };
  await noteApi.update(owner, '22', { subject: '  Work  ', noteHtml: '<p>Note</p>' }, 'version-1');
  assert.equal(requests[0].url, '/api/notes/22?entityTypeId=3&entityId=AB%20C');
  assert.deepEqual(JSON.parse(requests[0].init.body), { subject: 'Work', noteHtml: '<p>Note</p>', rowVersion: 'version-1' });
});

test('Document metadata PATCH and multipart create/replace keep owner and version contracts', async () => {
  setup();
  const { documentApi } = loadTypeScript(path.join(moduleRoot, 'documents/data/document.api.ts'), id => {
    if (id.includes('crudApi')) return { apiRequest };
    if (id.includes('accountSession')) return { accountFetch: async () => Response.json({}) };
    if (id.includes('apiFailure')) return failure;
  if (id.includes('dropdownOptionMutationEvents')) return loadTypeScript(path.resolve(apiRoot, '../../dropdowns/dropdownOptions/dropdownOptionMutationEvents.ts'), () => { throw Error('Unexpected import'); });
    if (id.includes('ownedSection.types')) return { ownerQuery: owner => `entityTypeId=${owner.entityTypeId}&entityId=${owner.entityId}` };
    throw Error('Unexpected Document import ' + id);
  });
  const owner = { entityTypeId: 7, entityId: '9' };
  const file = new File(['report'], 'report.txt', { type: 'text/plain' });
  await documentApi.create(owner, { title: '  Report  ', documentTypeChoiceId: '23' }, file);
  assert.equal(requests[0].url, '/api/documents');
  assert.equal(requests[0].init.body.get('entityTypeId'), '7');
  assert.equal(requests[0].init.body.get('title'), 'Report');
  assert.equal(requests[0].init.body.get('file').name, 'report.txt');
  await documentApi.update(owner, '55', { title: '  Updated ', documentTypeChoiceId: '' }, 'RV');
  assert.equal(requests[1].url, '/api/documents/55?entityTypeId=7&entityId=9');
  assert.deepEqual(JSON.parse(requests[1].init.body), { title: 'Updated', documentTypeChoiceId: null, rowVersion: 'RV' });
  await documentApi.replace(owner, '55', 'RV2', file);
  assert.equal(requests[2].url, '/api/documents/55/replace-file?entityTypeId=7&entityId=9');
  assert.equal(requests[2].init.body.get('rowVersion'), 'RV2');
  assert.equal(requests[2].init.body.get('file').name, 'report.txt');
});

test('User role and security operations use distinct existing contracts', async () => {
  setup();
  const roles = loadTypeScript(path.join(moduleRoot, 'users/data/userRole.api.ts'), id => {
    if (id.includes('crudApi')) return { apiRequest };
    throw Error(id);
  });
  const security = loadTypeScript(path.join(moduleRoot, 'users/data/userSecurity.api.ts'), id => {
    if (id.includes('crudApi')) return { apiRequest };
    throw Error(id);
  });
  await roles.UserRoleApiProvider.assign(31, 5);
  await roles.UserRoleApiProvider.remove(31, [22, 24]);
  await security.UserSecurityApiProvider.apply(31, { action: 'unlock', rowVersion: 'RV3' });
  assert.deepEqual(requests.map(({ url, init }) => [url, init.method]), [
    ['/api/users/31/roles', 'POST'], ['/api/users/31/roles/remove', 'POST'],
    ['/api/users/31/security/actions', 'POST'],
  ]);
  assert.deepEqual(JSON.parse(requests[1].init.body), { assignmentIds: [22, 24] });
});

test('Application Log async results do not escape a changed account session', async () => {
  let revision = 20;
  setup(async () => { revision = 21; return Response.json({ allowed: true }); });
  const api = loadTypeScript(path.join(moduleRoot, 'applicationLogs/data/applicationLog.api.ts'), id => {
    if (id.includes('crudApi')) return { apiRequest };
    if (id.includes('accountSession')) return { getAccountSessionRevision: () => revision };
    throw Error(id);
  });
  await assert.rejects(api.applicationLogApi.access(new AbortController().signal), err => err.name === 'AbortError');
  assert.equal(requests[0].url, '/api/application-logs/access');
});

test('Notification summary detects a different viewer instead of exposing its data', async () => {
  setup(async () => Response.json({ viewerUserId: 29, unread: 1, maxId: '3', snapshotUtc: '2026-11-23T10:00:00Z' }));
  const previousWindow = global.window;
  const previousEvent = global.Event;
  const dispatched = [];
  global.window = { dispatchEvent: event => dispatched.push(event.type) };
  global.Event = class Event { constructor(type) { this.type = type; } };
  try {
    const api = loadTypeScript(path.resolve(__dirname, '../src/app/notifications/notificationApi.ts'), id => {
      if (id.includes('crudApi')) return { apiRequest, ApiRequestError };
      if (id.includes('accountSession')) return {
        getAccountSessionRevision: () => 8, getAccountUserId: () => 28,
        SESSION_EXPIRED_EVENT: 'pts-session-expired',
      };
      throw Error(id);
    });
    await assert.rejects(api.getNotificationSummary(new AbortController().signal), error => error.name === 'AbortError');
    assert.deepEqual(dispatched, ['pts-session-expired']);
  } finally {
    global.window = previousWindow;
    global.Event = previousEvent;
  }
});
