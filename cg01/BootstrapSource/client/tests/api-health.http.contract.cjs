// Real HTTP transport tests against an isolated local stub (NOT a full React/API browser test).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const compiled = fs.mkdtempSync(path.join(os.tmpdir(), 'pts-health-http-'));
process.on('exit', () => fs.rmSync(compiled, { recursive: true, force: true }));
const root = path.resolve(__dirname, '..');
const tsc = fs.existsSync(path.join(root, 'node_modules/.bin/tsc')) ? path.join(root, 'node_modules/.bin/tsc') : 'tsc';
const compiledResult = spawnSync(tsc, ['--target','ES2022','--lib','ES2022,DOM','--module','CommonJS',
  '--moduleResolution','Node','--strict','--skipLibCheck','--outDir', compiled,
  path.join(root,'src/framework/connectivity/apiHealthProbe.ts')], { encoding: 'utf8' });
if (compiledResult.status) throw Error(compiledResult.stdout + compiledResult.stderr);
const { probeApiHealth } = require(path.join(compiled, 'apiHealthProbe.js'));
function startServer(readiness) {
  const server = http.createServer((req, res) => {
    if (req.url === '/api/health') { res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify({ok:true,role:'Test'})); return; }
    if (req.url === '/api/ready') { res.writeHead(readiness.current ? 200 : 503, {'Content-Type':'application/json'}).end(JSON.stringify({ok:readiness.current,database:readiness.current?'connected':'unavailable'})); return; }
    res.writeHead(404).end();
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}
const closeServer = server => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
test('real local HTTP: stopped process offline, SQL readiness 503 degraded, process restore online', async () => {
  const readiness = { current: true };
  let server = await startServer(readiness);
  let endpoint = `http://127.0.0.1:${server.address().port}`;
  const fetchImpl = (route, init) => fetch(endpoint + route, init);
  try {
    assert.equal(await probeApiHealth({ fetchImpl, timeoutMs: 1500 }), 'online');
    readiness.current = false;
    assert.equal(await probeApiHealth({ fetchImpl, timeoutMs: 1500 }), 'service-unavailable');
    readiness.current = true;
    await closeServer(server); server = null;
    assert.equal(await probeApiHealth({ fetchImpl, timeoutMs: 500 }), 'offline');
    server = await startServer(readiness);
    endpoint = `http://127.0.0.1:${server.address().port}`;
    assert.equal(await probeApiHealth({ fetchImpl, timeoutMs: 1500 }), 'online');
  } finally { if (server) await closeServer(server); }
});
