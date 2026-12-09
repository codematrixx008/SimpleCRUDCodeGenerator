/** Compile the dependency-free TypeScript connectivity layer into a temporary CJS test tree.
 * Run: node --test client/tests/api-connectivity.contract.cjs
 * No client npm install, API host or SQL Server is needed; these are isolated unit tests only. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const generated = fs.mkdtempSync(path.join(os.tmpdir(), 'pts-connectivity-'));
process.on('exit', () => fs.rmSync(generated, { recursive: true, force: true }));
const cli = fs.existsSync(path.join(root, 'node_modules/.bin/tsc')) ? path.join(root, 'node_modules/.bin/tsc') : 'tsc';
const compilation = spawnSync(cli, ['--target','ES2022','--lib','ES2022,DOM','--module','CommonJS',
  '--moduleResolution','Node','--strict','--skipLibCheck','--outDir',generated,
  ...['apiConnectivityState', 'apiHealthProbe', 'apiConnectivityMonitor'].map(name =>
    path.join(root, `src/framework/connectivity/${name}.ts`))], { encoding: 'utf8' });
if (compilation.status !== 0) throw Error(`Connectivity TypeScript contract compile failed:\n${compilation.stdout}${compilation.stderr}`);
const { initialApiConnectivity, reduceApiConnectivity, warrantsApiProbe } = require(path.join(generated, 'apiConnectivityState.js'));
const { probeApiHealth } = require(path.join(generated, 'apiHealthProbe.js'));
const { ApiConnectivityMonitor } = require(path.join(generated, 'apiConnectivityMonitor.js'));
const wait = () => new Promise(resolve => setImmediate(resolve));

test('401/403/422/route-500/aborts do not make the API offline', () => {
  for (const status of [400, 401, 403, 409, 422, 500]) assert.equal(warrantsApiProbe('http', status), false);
  assert.equal(warrantsApiProbe('cancelled'), false);
  for (const status of [502, 503, 504]) assert.equal(warrantsApiProbe('http', status), true);
  assert.equal(warrantsApiProbe('network'), true);
  assert.equal(warrantsApiProbe('timeout'), true);
});
test('state rejects stale generations, retains warning during re-check', () => {
  const ready = initialApiConnectivity(5);
  const checking = reduceApiConnectivity(ready, { type: 'checking', revision: 5, generation: 1 });
  assert.equal(checking.status, 'checking');
  const offline = reduceApiConnectivity(checking, { type: 'verified', revision: 5, generation: 1, status: 'offline', at: 50 });
  assert.equal(offline.status, 'offline');
  const retry = reduceApiConnectivity(offline, { type: 'checking', revision: 5, generation: 2 });
  assert.equal(retry.status, 'offline');
  assert.equal(reduceApiConnectivity(retry, { type:'verified', revision: 5, generation: 1, status:'online', at:51 }), retry);
  assert.equal(reduceApiConnectivity(retry, { type:'verified', revision: 6, generation: 2, status:'online', at:51 }), retry);
  assert.equal(reduceApiConnectivity(retry, { type:'verified', revision: 5, generation: 2, status:'online', at:52 }).status, 'online');
});
test('health 200 and readiness 503 means service unavailable, not internet offline', async () => {
  const routes = [];
  const response = await probeApiHealth({ fetchImpl: async (url, init) => {
    routes.push([url, init.credentials, init.cache]);
    return url === '/api/health' ? Response.json({ok:true,role:'Test'}) : Response.json({ok:false,database:'unavailable'},{status:503});
  } });
  assert.equal(response, 'service-unavailable');
  assert.deepEqual(routes, [['/api/health','same-origin','no-store'], ['/api/ready','same-origin','no-store']]);
});
test('unreachable process is offline, healthy API is online', async () => {
  assert.equal(await probeApiHealth({ fetchImpl: async () => { throw Error('transport'); } }), 'offline');
  assert.equal(await probeApiHealth({ fetchImpl: async url => Response.json(url === '/api/health' ? {ok:true,role:'Test'} : {ok:true,database:'connected'}) }), 'online');
});
test('50 concurrent failures trigger one independent probe; never a write retry', async () => {
  let calls=0, settle;
  const monitor = new ApiConnectivityMonitor(() => { calls++; return new Promise(resolve => { settle=resolve; }); });
  monitor.start(17);
  for(let i=0;i<50;i++) monitor.observe({revision:17,path:'/api/employees',category:'network'});
  assert.equal(calls,1);
  assert.equal(monitor.getSnapshot().status,'checking');
  settle('offline'); await wait();
  assert.equal(monitor.getSnapshot().status,'offline');
  assert.equal(calls,1);
  monitor.stop();
});
test('stale probe cannot change another account status; abort/synthetic responses ignored', async () => {
  let calls=0, settle;
  const monitor = new ApiConnectivityMonitor(() => { calls++; return new Promise(resolve => { settle=resolve; }); });
  monitor.start(1);
  for(const status of [401,403,422,500]) monitor.observe({revision:1,path:'/api/test',status,category:'http'});
  monitor.observe({revision:1,path:'/api/test',category:'network',aborted:true});
  monitor.observe({revision:1,path:'https://untrusted.invalid/',category:'network'});
  assert.equal(calls,0);
  monitor.observe({revision:1,path:'/api/health',category:'network'});
  assert.equal(calls,0);
  monitor.observe({revision:1,path:'/api/test',category:'network'});
  assert.equal(calls,1);
  monitor.reset(2);
  settle('offline'); await wait();
  assert.equal(monitor.getSnapshot().revision,2);
  assert.equal(monitor.getSnapshot().status,'online');
  monitor.stop();
});
test('success while offline requests independent recovery check, not instant online', async () => {
  let next='offline'; let calls=0;
  const monitor = new ApiConnectivityMonitor(async () => { calls++; return next; });
  monitor.start(3);
  await monitor.retry();
  assert.equal(monitor.getSnapshot().status,'offline');
  next='online';
  monitor.observe({revision:3,path:'/api/test',successful:true});
  await wait();
  assert.equal(monitor.getSnapshot().status,'online');
  assert.equal(calls,2);
  monitor.stop();
});
test('source keeps accountFetch auth confirmation, mandatory modal and no mutation replay', () => {
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const account = read('src/framework/userContext/accountSession.ts');
  const overlay = read('src/app/layout/overlays/AppOverlays.tsx');
  const mandatory = read('src/app/notifications/MandatoryNotification.tsx');
  const provider = read('src/app/connectivity/ApiConnectivityProvider.tsx');
  assert.match(account, /check\.status === 401/);
  assert.match(account, /SESSION_EXPIRED_EVENT/);
  assert.match(overlay, /<MandatoryNotification/);
  assert.match(mandatory, /<BsDialogBox/);
  const notifications = read('src/app/notifications/NotificationProvider.tsx');
  const strictLock = read('src/app/notifications/StrictNotificationLock.tsx');
  const gate = read('../server/ptsOffice.Api/Modules/Notifications/Services/NotificationApplicationGate.cs');
  assert.match(notifications, /!restrictionChecked \|\| blocking\?\.lockMode === 'ApplicationFullLock'/);
  assert.match(notifications, /<StrictNotificationLock[\s\S]*?: \(\s*children/);
  assert.match(strictLock, /action\.pending \|\| stale/);
  assert.match(strictLock, /action\.run\(item, 'Acknowledge'/);
  assert.doesNotMatch(strictLock, /'Postpone'|setOpen\(false\)/);
  assert.match(gate, /HasApplicationLock/);
  assert.match(gate, /NOTIFICATION_ACTION_REQUIRED/);
  assert.match(provider, /\baccountFetch\('\/api\/auth\/me'/);
  assert.doesNotMatch(provider, /\.refetch\(|fetch\(.+method: .POST/);
});


test('confirmed offline and SQL-unavailable recovery emit one safe-read signal; not on optimistic HTTP success', async () => {
  const priorWindow = global.window, priorEvent = global.CustomEvent;
  const published = [];
  global.window = { dispatchEvent(event) { published.push({ type: event.type, revision: event.detail?.revision }); } };
  global.CustomEvent = class CustomEvent { constructor(type, options) { this.type = type; this.detail = options.detail; } };
  try {
    let next = 'offline';
    const monitor = new ApiConnectivityMonitor(async () => next);
    monitor.start(31);
    await monitor.retry();
    assert.equal(monitor.getSnapshot().status, 'offline');
    monitor.observe({ revision: 31, path: '/api/employees', successful: true });
    await wait();
    // Still failed independent health verification, so no recovery event.
    assert.equal(monitor.getSnapshot().status, 'offline');
    assert.equal(published.length, 0);
    next = 'online';
    await monitor.retry();
    assert.equal(monitor.getSnapshot().status, 'online');
    assert.deepEqual(published, [{ type: 'pts-office-api-recovered', revision: 31 }]);
    await monitor.retry();
    assert.equal(published.length, 1);
    next = 'service-unavailable';
    await monitor.retry();
    assert.equal(monitor.getSnapshot().status, 'service-unavailable');
    next = 'online';
    await monitor.retry();
    assert.deepEqual(published, [
      { type: 'pts-office-api-recovered', revision: 31 },
      { type: 'pts-office-api-recovered', revision: 31 },
    ]);
    monitor.stop();
  } finally { global.window = priorWindow; global.CustomEvent = priorEvent; }
});

test('confirmed recovery refreshes visible list reads only, after authentication confirmation', () => {
  const workspace = fs.readFileSync(path.join(root, 'src/app/layout/workspace/AppWorkspace.tsx'), 'utf8');
  const provider = fs.readFileSync(path.join(root, 'src/app/connectivity/ApiConnectivityProvider.tsx'), 'utf8');
  assert.match(workspace, /if \(leaf\.kind !== 'list' && !app\.gridReadOnly\) return/);
  assert.match(workspace, /app\.refreshPageGrid\?\.\(\)/);
  assert.match(workspace, /API_SAFE_READS_AVAILABLE_EVENT/);
  assert.match(provider, /accountFetch\('\/api\/auth\/me'/);
  assert.match(provider, /revision === getAccountSessionRevision\(\)/);
  assert.match(provider, /account\?\.userId === userId/);
  assert.match(provider, /if \(!response\.ok \|\| response\.redirected\) return/);
  const grid = fs.readFileSync(path.join(root, 'src/framework/pageFramework/grid/usePageGridState.ts'), 'utf8');
  const workspaceHook = fs.readFileSync(path.join(root, 'src/framework/pageFramework/hooks/useWorkspace.ts'), 'utf8');
  assert.match(grid, /refreshPageGrid: activeGrid\.refresh/);
  assert.match(workspaceHook, /refreshPageGrid: host\.refreshPageGrid/);
});

test('cancellation, non-API routes and HTTP business errors never trigger connectivity checks', async () => {
  let count = 0;
  const monitor = new ApiConnectivityMonitor(async () => { count++; return 'offline'; });
  monitor.start(4);
  monitor.observe({ revision: 4, path: '/home', category: 'network' });
  monitor.observe({ revision: 4, path: '/api/items', category: 'cancelled' });
  monitor.observe({ revision: 4, path: '/api/items', category: 'http', status: 422 });
  monitor.observe({ revision: 4, path: '/api/items', category: 'http', status: 409 });
  monitor.observe({ revision: 4, path: '/api/items', category: 'http', status: 401 });
  await wait();
  assert.equal(count, 0);
  monitor.stop();
});
