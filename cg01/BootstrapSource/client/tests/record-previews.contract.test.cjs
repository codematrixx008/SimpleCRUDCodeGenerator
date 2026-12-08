const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync, readdirSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { settingsTestLoader } = require('./settings-test-loader.cjs');
const root = resolve(__dirname, '../..');
const source = join(root, 'client/src');
const load = settingsTestLoader();
const { resolvePreviewEvent, collectPreviewColumns, findPreviewBinding } = load(join(source, 'app/preview/previewBindingResolver.ts'));
const { recordPreviewUserScope } = load(join(source, 'app/preview/previewScope.ts'));
const { createPreviewPrefetchCoordinator, DEFAULT_PREVIEW_PREFETCH_POLICY } = load(join(source, 'framework/preview/prefetch/previewPrefetchCoordinator.ts'));
const { createPreviewIntentController } = load(join(source, 'framework/preview/previewIntentController.ts'));
const employee = join(source, 'modules/employee/preview');
const { validateRecordPreview } = load(join(employee, 'employeePreview.validation.ts'));
const { retainVisiblePreview, hasVisiblePreview } = load(join(employee, 'employeePreview.requests.ts'));
const { previewRecordTag } = load(join(employee, 'employeePreview.tags.ts'));
const text = path => readFileSync(join(root, path), 'utf8');
const anchor = { isConnected: true };
const event = { anchorEl: anchor, row: {}, rowId: '21', columnId: '73', previewKey: 'arbitrary-summary', value: 'A' };
const surface = { surface: 'future-module', gridId: 901 };
const rule = { ...surface, columnId: '73', config: { key: 'arbitrary-summary' },
  getRecordId: ev => ev.rowId,
  resolve: ({ event, recordId }) => ({ selection: { key: event.previewKey, identity: recordId, anchorEl: event.anchorEl, context: { recordId } } }),
};

test('generic resolver accepts an arbitrary module and no-network custom content', () => {
  assert.deepEqual(resolvePreviewEvent(surface, event, {}, 'scope', [rule]).selection.context, { recordId: '21' });
  assert.equal(resolvePreviewEvent(surface, event, {}, 'scope', []), null);
  assert.deepEqual(collectPreviewColumns(surface, [rule]), { 73: { key: 'arbitrary-summary' } });
  assert.deepEqual(collectPreviewColumns(surface, []), {});
});
test('exact surface/grid/column/key, missing identity and detached anchor fail before resolving', () => {
  for (const [s, e] of [[{ ...surface, gridId: 902 }, event], [{ surface: surface.surface }, event], [{ surface: 'wrong', gridId: 901 }, event], [surface, { ...event, columnId: '74' }], [surface, { ...event, previewKey: 'wrong' }], [surface, { ...event, rowId: '' }], [surface, { ...event, anchorEl: { isConnected: false } }]]) {
    assert.equal(resolvePreviewEvent(s, e, {}, 'scope', [rule]), null);
  }
  assert.equal(resolvePreviewEvent(surface, event, {}, 'scope', [{ ...rule, enabled: () => false }]), null);
  assert.throws(() => findPreviewBinding(surface, '73', [rule, rule]), /Duplicate preview binding/);
  assert.throws(() => collectPreviewColumns(surface, [rule, rule]), /Duplicate preview columns/);
});
test('string-column consumer remains supported without numeric grid decoration', () => {
  const stringRule = { ...rule, gridId: undefined, columnId: 'name' };
  assert.ok(resolvePreviewEvent({ surface: surface.surface }, { ...event, columnId: 'name' }, {}, 'scope', [stringRule]));
  assert.deepEqual(collectPreviewColumns({ surface: surface.surface }, [stringRule]), {});
  assert.deepEqual(collectPreviewColumns(surface, [{ ...rule, columnId: '073' }, { ...rule, columnId: 'name' }]), {});
});
test('actual Employee and Phone bindings share Employee identity, not Phone ID', async () => {
  // Exercise pure binding resolution, not RTK transport: the query port is deliberately unavailable here.
  const grids = await import('../packages/grid-query-core/src/application-grid-ids.mjs');
  const loader = settingsTestLoader({ './employeePreview.queries': { recordPreviewApi: null }, '../../../../packages/grid-query-core/src/application-grid-ids.mjs': grids });
  const { employeePreviewBindings } = loader(join(employee, 'employeePreview.binding.ts'));
  const { phonePreviewBindings } = loader(join(source, 'modules/phoneNumbers/preview/phonePreview.binding.ts'));
  const bindings = [...employeePreviewBindings, ...phonePreviewBindings];
  const e = resolvePreviewEvent({ surface: 'employees', gridId: 1010 }, { ...event, columnId: '83702', rowId: '42', previewKey: 'employee-summary' }, {}, 'scope', bindings);
  const p = resolvePreviewEvent({ surface: 'phoneNumbers', gridId: 1003 }, { ...event, columnId: '83202', rowId: '999', row: { employeeId: 42 }, previewKey: 'employee-summary' }, {}, 'scope', bindings);
  assert.equal(e.selection.identity, p.selection.identity);
  assert.equal(p.selection.context.args.recordId, '42');
  assert.equal(phonePreviewBindings[0].config.trigger, 'icon-click');
  assert.equal(resolvePreviewEvent({ surface: 'phoneNumbers', gridId: 1003 }, { ...event, columnId: '83202', rowId: '999', previewKey: 'employee-summary' }, {}, 'scope', bindings), null);
  assert.equal(resolvePreviewEvent({ surface: 'employees', gridId: 1010 }, { ...event, columnId: '83702', rowId: '042', previewKey: 'employee-summary' }, {}, 'scope', bindings), null);
  let selected;
  const opened = resolvePreviewEvent({ surface: 'employees', gridId: 1010 }, { ...event, columnId: '83702', rowId: '42', previewKey: 'employee-summary' }, { onOpenRecord: id => selected = id }, 'scope', bindings);
  opened.selection.context.onOpenRecord();
  assert.equal(selected, '42');
});
test('scope identity separates server, scope, account and session revision; mutation tag is stable', () => {
  const original = recordPreviewUserScope('/api', 'A', 1, 1);
  for (const args of [['/other','A',1,1],['/api','B',1,1],['/api','A',2,1],['/api','A',1,2]]) assert.notEqual(recordPreviewUserScope(...args), original);
  assert.deepEqual(previewRecordTag('employees', 42), previewRecordTag('employees', '42'));
});
const args = { module: 'employees', recordId: '42', previewKey: 'employee-summary', userScopeKey: 'scope' };
const document = { version: 1, module: 'employees', recordId: '42', view: 'employee-summary', title: 'Example', subtitle: 'Employee', dataMode: 'live', sections: [{ key: 'basic', kind: 'fields', title: 'Employee Details', fields: [{ key: 'company', label: 'Employee Code', value: 'E42', format: 'text' }, { key: 'advisor', label: 'Email', value: 'test@example.invalid', format: 'email' }] }] };
test('Employee projection accepts historical wire shape but rejects wrong record, version, fields and duplicates', () => {
  assert.equal(validateRecordPreview(document, args), document);
  for (const override of [{ recordId: '43' }, { view: 'wrong' }, { version: 2 }, { module: 'roles' }, { unexpected: 'value' }, { sections: [document.sections[0], document.sections[0]] }, { sections: [{ ...document.sections[0], fields: [{ key: 'salary', label: 'Salary', value: '10' }] }] }]) assert.throws(() => validateRecordPreview({ ...document, ...override }, args));
});
test('Employee HTTP adapter uses caller base, unchanged route, response validator and bounded error body', async () => {
  const http = settingsTestLoader({ '../../../framework/userContext/accountSession': { accountFetch: () => { throw Error('Unexpected default transport in test'); } } })(join(employee, 'employeePreview.api.ts'));
  assert.equal(http.previewUrl(args, { baseUrl: '/different/api/' }), '/different/api/record-previews/employees/42?view=employee-summary');
  const provider = http.createRecordPreviewHttp({ baseUrl: '/api' }, async (url, init) => {
    assert.equal(url, '/api/record-previews/employees/42?view=employee-summary');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.headers['X-App-Scope'], 'A');
    return new Response(JSON.stringify(document));
  });
  assert.deepEqual(await provider.getPreview(args, { headers: { 'X-App-Scope': 'A' } }), document);
  for (const [body, status, expected] of [['{', 200, 502], ['x'.repeat(65537), 200, 502], [JSON.stringify({ ...document, recordId: '99' }), 200, 502], [JSON.stringify({ code: 'NOT_FOUND' }), 404, 404]]) {
    const api = http.createRecordPreviewHttp({ baseUrl: '/api' }, async () => new Response(body, { status }));
    await assert.rejects(api.getPreview(args), error => error.status === expected);
  }
});
test('visible request leases are independent, counted and idempotently released', () => {
  const a = retainVisiblePreview('same'); const b = retainVisiblePreview('same');
  assert.equal(hasVisiblePreview('same'), true); a(); a();
  assert.equal(hasVisiblePreview('same'), true); b();
  assert.equal(hasVisiblePreview('same'), false);
});
function deferred() { let finish; const done = new Promise(resolve => finish = resolve); return { done, finish }; }
const flush = () => new Promise(resolve => setImmediate(resolve));
function scheduler(options = {}) {
  const starts = []; const requests = new Map(); const aborts = [];
  const queue = createPreviewPrefetchCoordinator({ policy: { ...DEFAULT_PREVIEW_PREFETCH_POLICY, mode: 'intent' }, identity: item => item, eligible: () => true, fresh: () => false,
    start: id => { starts.push(id); const pending = deferred(); requests.set(id, pending); return { done: pending.done, abort: () => aborts.push(id) }; }, ...options });
  return { queue, starts, requests, aborts };
}
test('scheduler refuses off/ineligible/fresh work and enforces 2 concurrent and 5 per view', async () => {
  assert.equal(scheduler({ policy: DEFAULT_PREVIEW_PREFETCH_POLICY }).queue.enqueue('a'), false);
  assert.equal(scheduler({ eligible: () => false }).queue.enqueue('a'), false);
  assert.equal(scheduler({ fresh: () => true }).queue.enqueue('a'), false);
  const { queue, starts, requests } = scheduler(); queue.beginView('first');
  for (const id of ['a','b','c','d','e']) assert.equal(queue.enqueue(id), true);
  assert.equal(queue.enqueue('a'), false); assert.equal(queue.enqueue('f'), false);
  assert.deepEqual(starts, ['a','b']); assert.equal(queue.activeCount, 2); assert.equal(queue.queuedCount, 3);
  requests.get('a').finish({}); await flush(); assert.deepEqual(starts, ['a','b','c']);
  queue.cancel(false, true); assert.equal(queue.queuedCount, 0); assert.equal(queue.enqueue('f'), false);
});
test('cancellation retains shared transport slots and stale completion cannot clear a replacement', async () => {
  const { queue, requests, starts, aborts } = scheduler();
  queue.beginView('A'); queue.enqueue('a'); queue.enqueue('b'); queue.enqueue('old');
  queue.cancel(); queue.beginView('B'); queue.enqueue('c');
  assert.deepEqual(aborts, ['a','b']); assert.deepEqual(starts, ['a','b']);
  requests.get('a').finish({ status: 403 }); await flush(); assert.deepEqual(starts, ['a','b','c']);
  assert.equal(queue.activeCount, 2); assert.equal(queue.enqueue('a'), true);
  requests.get('b').finish({}); await flush(); assert.deepEqual(starts, ['a','b','c','a']);
  assert.equal(queue.activeCount, 2);
});
test('denial cooldown is 60 seconds and synchronous failed start does not break queue', async () => {
  let now = 0;
  const { queue, requests } = scheduler({ now: () => now });
  queue.beginView('A'); queue.enqueue('a'); requests.get('a').finish({ status: 404 }); await flush();
  queue.beginView('B'); now = 59999; assert.equal(queue.enqueue('a'), false);
  now = 60000; assert.equal(queue.enqueue('a'), true);
  const failed = scheduler({ start: () => { throw Error('start failure'); } }).queue;
  assert.doesNotThrow(() => failed.enqueue('broken')); assert.equal(failed.activeCount, 0);
});
test('hover intent keeps dwell, leave grace, pin and detached-anchor guards', () => {
  let next = 0; const timers = new Map(); const opened = []; let closed = 0;
  const controller = createPreviewIntentController({ open: c => opened.push(c.key), close: () => closed++, setTimer: (fn, ms) => { timers.set(++next, { fn, ms }); return next; }, clearTimer: id => timers.delete(id) });
  const run = ms => { const pair = [...timers].find(([, entry]) => entry.ms === ms); assert.ok(pair); timers.delete(pair[0]); pair[1].fn(); };
  controller.enter({ key: 'a', anchor }); run(450); assert.deepEqual(opened, ['a']);
  controller.leave('a'); controller.popupEnter(); assert.equal(timers.size, 0);
  controller.popupLeave(); run(180); assert.equal(closed, 1);
  controller.enter({ key: 'b', anchor: { isConnected: false } }); run(450); assert.deepEqual(opened, ['a']);
  controller.pin(); controller.enter({ key: 'c', anchor }); assert.equal(timers.size, 0);
  controller.reset(); controller.enter({ key: 'c', anchor }); controller.leave('c'); assert.equal(timers.size, 0);
});
test('backend has one explicit Employee action, projection, DI and Employee notification scope', () => {
  const prefix = 'server/ptsOffice.Api/';
  assert.equal(existsSync(join(root, prefix, 'Modules/RecordPreviews')), false);
  const controller = text(prefix + 'Modules/Employees/Controllers/EmployeesController.cs');
  assert.match(controller, /HttpGet\("\/api\/record-previews\/employees\/\{id\}"\)/);
  assert.match(controller, /Request\.Query\.Any\(pair => pair\.Key != "view" \|\| pair\.Value\.Count != 1\)/);
  assert.match(controller, /service\.GetPreviewAsync\(employeeId, ct\)/);
  assert.match(text(prefix + 'Modules/Employees/Services/EmployeeService.cs'), /writes\.GetPreviewAsync\(employeeId, ct\)/);
  assert.match(controller, /private, no-store/);
  const repository = text(prefix + 'Modules/Employees/Data/EmployeeRepository.cs');
  assert.match(repository, /SELECT FullName AS Name, EmployeeCode AS Company, Email AS Advisor\s+FROM dbo\.Employee WHERE EmployeeId=@Id/);
  assert.match(text(prefix + 'Modules/Employees/Data/IEmployeeRepository.cs'), /GetPreviewAsync\(int employeeId, CancellationToken ct\)/);
  assert.match(text(prefix + 'Program.cs'), /AddScoped<IEmployeeRepository, EmployeeRepository>\(\)/);
  assert.doesNotMatch(text(prefix + 'Program.cs'), /IRecordPreviewQueries/);
  assert.match(text(prefix + 'Modules/Notifications/Services/NotificationModuleScope.cs'), /record-previews[\s\S]+routes\.TryGetValue\("employees"/);
  assert.equal(existsSync(join(root, prefix, 'Infrastructure/OpenApi/DocumentationApiDescriptionProvider.cs')), false);
});
test('one module-owned endpoint, independent renderer and no retired demo path', () => {
  assert.equal(existsSync(join(source, 'app/preview/demo')), false);
  const appHost = text('client/src/app/preview/AppPreviewHost.tsx');
  assert.doesNotMatch(appHost, /DemoPreview|demoPrefetch|employeePreview\.queries|resetApiState/);
  assert.match(appHost, /createPreviewPrefetchCoordinator<PreviewWarmWork>/);
  const files = readdirSync(join(source, 'modules/employee/preview'));
  assert.ok(files.includes('employeePreview.queries.ts'));
  assert.match(text('client/src/modules/employee/preview/employeePreview.queries.ts'), /getRecordPreview:builder\.query/);
  assert.match(text('client/src/modules/employee/preview/EmployeePreviewContent.tsx'), /BsRecordPreviewFields/);
  assert.match(text('client/src/modules/employee/data/employee.queries.ts'), /previewRecordTag\('employees'/);
});
