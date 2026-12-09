/** Isolated actual TypeScript and transport tests. No React host, SQL or ASP.NET claims. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'pts-diagnostics-'));
process.on('exit', () => fs.rmSync(output, { recursive: true, force: true }));
const tsc = fs.existsSync(path.join(root, 'node_modules/.bin/tsc')) ? path.join(root, 'node_modules/.bin/tsc') : 'tsc';
const result = spawnSync(tsc, ['--target', 'ES2022', '--lib', 'ES2022,DOM', '--module', 'CommonJS',
  '--moduleResolution', 'Node', '--strict', '--skipLibCheck', '--rootDir', path.join(root, 'src/framework'), '--outDir', output,
  ...['diagnostics/reportClientError.ts', 'connectivity/apiHealthProbe.ts'].map(name => path.join(root, 'src/framework', name))], { encoding: 'utf8' });
if (result.status !== 0) throw Error(result.stdout + result.stderr);
const { probeApiHealth } = require(path.join(output, 'connectivity/apiHealthProbe.js'));
const { ApiConnectivityMonitor } = require(path.join(output, 'connectivity/apiConnectivityMonitor.js'));
const { isExpectedApiFailure, apiFailureError, normalizeApiFailure } = require(path.join(output, 'data/api/apiFailure.js'));
const { reportClientError } = require(path.join(output, 'diagnostics/reportClientError.js'));
const { setAccountUserId } = require(path.join(output, 'userContext/accountSession.js'));
const tick = () => new Promise(resolve => setImmediate(resolve));
const health = () => Response.json({ ok: true, role: 'Test' });
const ready = () => Response.json({ ok: true, database: 'connected' });

test('proxy HTML, invalid JSON, redirects and non-boolean liveness are not healthy', async () => {
  for (const response of [new Response('<html>login</html>'), new Response('{broken', { headers: { 'content-type': 'application/json' } }), Response.json({ ok: 'true' }), Object.assign({ status: 200, ok: true, redirected: true }, { headers: new Headers() })]) {
    let calls = 0;
    assert.equal(await probeApiHealth({ fetchImpl: async () => { calls++; return response; } }), 'offline');
    assert.equal(calls, 1);
  }
});
test('verified process with malformed readiness is unavailable, not offline', async () => {
  for (const response of [Response.json({ok:true}), new Response('<html>login</html>'), Response.json({ok:false,database:'unavailable'},{status:503})]) {
    assert.equal(await probeApiHealth({fetchImpl: async url => url === '/api/health' ? health() : response}), 'service-unavailable');
  }
  assert.equal(await probeApiHealth({fetchImpl: async url => url === '/api/health' ? health() : ready()}), 'online');
});
test('cancelled or timed-out transport does not become healthy', async () => {
  const controller = new AbortController(); controller.abort(); let calls = 0;
  assert.equal(await probeApiHealth({signal:controller.signal,fetchImpl:async()=>{calls++;return health();}}),'offline');
  assert.equal(calls,0);
  assert.equal(await probeApiHealth({timeoutMs:10,fetchImpl:async(_url,init)=>new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}))}),'offline');
});
test('expected API contracts are recognized, arbitrary error code/category is not enough', () => {
  assert.equal(isExpectedApiFailure(Object.assign(Error('broken widget'), {code:'E_WIDGET'})),false);
  assert.equal(isExpectedApiFailure(Object.assign(Error('broken widget'), {category:'widget'})),false);
  assert.equal(isExpectedApiFailure({status:500}),false);
  assert.equal(isExpectedApiFailure({status:422,data:{error:'validation'}}),true);
  assert.equal(isExpectedApiFailure({status:500,code:'SERVER_ERROR'}),true);
  assert.equal(isExpectedApiFailure({status:'FETCH_ERROR',error:'fetch failed'}),true);
  assert.equal(isExpectedApiFailure(apiFailureError(normalizeApiFailure(new TypeError('network')))),true);
  assert.equal(isExpectedApiFailure(new DOMException('cancelled','AbortError')),true);
});
test('diagnostic reporting failure cannot itself trigger another outage probe', () => {
  let count=0; const monitor=new ApiConnectivityMonitor(async()=>{count++;return 'offline';});monitor.start(1);
  try {
    monitor.observe({revision:1,path:'/api/diagnostics/client-errors',category:'network'});
    assert.equal(count,0);
    monitor.observe({revision:1,path:'/api/employees',category:'network'});
    assert.equal(count,1);
  } finally {monitor.stop();}
});

test('reporting is session-scoped, bounded, authenticated, deduplicated and nonrecursive', async () => {
  const originalFetch=global.fetch, originalWindow=global.window, originalEvent=global.CustomEvent;
  const reports=[];let settleOld; let hold=false; let fail=false;
  global.window={location:{origin:'http://localhost'},dispatchEvent:()=>true};
  global.CustomEvent=class {constructor(type,options){this.type=type;this.detail=options?.detail;}};
  global.fetch=async(url,init)=>{
    if(String(url).includes('antiforgery')) return Response.json({token:'test-only'});
    reports.push({url,init});
    if(fail)throw new TypeError('network');
    if(hold){hold=false;return new Promise(resolve=>{settleOld=resolve;});}
    return Response.json({traceId:'test-only'},{status:202});
  };
  try {
    setAccountUserId(0);reportClientError(Error('anonymous'));await tick();assert.equal(reports.length,0);
    setAccountUserId(11);reportClientError(Object.assign(Error('widget'),{code:'E_WIDGET'}));await tick();
    assert.equal(reports.length,1);reportClientError(Error('widget'));await tick();assert.equal(reports.length,1);
    reportClientError({status:422,data:{error:'field'}});await tick();assert.equal(reports.length,1);
    setAccountUserId(12);reportClientError(Error('widget'));await tick();assert.equal(reports.length,2);
    assert.equal(reports[1].init.headers.get('X-CSRF-Token'),'test-only');
    assert.equal(JSON.parse(reports[1].init.body).userId,undefined);
    const big=Error('😀'.repeat(600));big.stack='\u0000'.repeat(5000);
    reportClientError(big,'😀'.repeat(1500));await tick();
    assert.ok(Buffer.byteLength(reports.at(-1).init.body,'utf8')<=16384);
    const payload=JSON.parse(reports.at(-1).init.body);assert.ok(payload.message.length<=1000 && payload.stack.length<=4000 && payload.componentStack.length<=2000);
    for(let i=0;i<7;i++){reportClientError(Error('unique-'+i));await tick();}
    assert.equal(reports.length,6); // one in session 11; five in session 12
    setAccountUserId(13);hold=true;reportClientError(Error('old pending'));await tick();
    const old=reports.at(-1);setAccountUserId(14);reportClientError(Error('new pending'));await tick();
    assert.equal(old.init.signal.aborted,true);assert.equal(JSON.parse(reports.at(-1).init.body).message,'new pending');
    settleOld(Response.json({traceId:'old'},{status:202}));await tick();
    fail=true;const before=reports.length;reportClientError(Error('transport failed'));await tick();
    reportClientError(Error('transport failed'));await tick();assert.equal(reports.length,before+1);
  } finally {setAccountUserId(0);global.fetch=originalFetch;global.window=originalWindow;global.CustomEvent=originalEvent;}
});

test('server source preserves exact anonymous routes, request identity, bounded readiness and 413 mapping', () => {
  const read = file => fs.readFileSync(path.join(root,'../server/ptsOffice.Api',file),'utf8');
  const program=read('Program.cs'),auth=read('Modules/Auth/Infrastructure/AuthSession.cs');
  const probe=read('Infrastructure/Database/SqlDatabaseReadinessProbe.cs'),middleware=read('Infrastructure/Http/ApiRequestLoggingMiddleware.cs');
  assert.match(program,/role = applicationIdentity.Name/);assert.match(program,/CacheControl = "no-store"/);
  assert.match(program,/catch \(OperationCanceledException\) when \(ct.IsCancellationRequested\)/);
  assert.match(auth,/GetMetadata<IAllowAnonymous>\(\) is not null[\s\S]*?"\/api\/health"[\s\S]*?"\/api\/ready"[\s\S]*?context.RejectPrincipal\(\);\s*return;/);
  assert.match(probe,/CreateLinkedTokenSource\(ct\)/);assert.match(probe,/CancelAfter\(TimeSpan.FromSeconds\(4\)\)/);
  assert.match(middleware,/X-Request-ID/);assert.match(middleware,/!routineProbe/);
  assert.match(read('Infrastructure/Http/ApiExceptionHandler.cs'),/BadHttpRequestException \{ StatusCode: 413 \}[\s\S]*?"\/api\/diagnostics\/client-errors"\)\) => 413/);
});
