// Fresh live HTTP acceptance. Requires .NET 8; no database or historical fixture needed.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = path.join(root, 'Server');
const temp = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'f04-http-'));
const registrations = path.join(temp, 'registrations');
const target = path.join(temp, 'existing');
const next = path.join(temp, 'next');
const build = spawnSync('dotnet', ['build', path.join(server, 'CodeGenerator.Api.csproj')], { stdio: 'inherit' });
if (build.error || build.status !== 0) {
  await fs.rm(temp, { recursive: true, force: true });
  throw build.error ?? Error('API build failed');
}
let api;
let base;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function start(environment = 'Development') {
  const listener = net.createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  base = `http://127.0.0.1:${port}/api/workspaces`;
  api = spawn('dotnet', [path.join(server, 'bin', 'Debug', 'net8.0', 'CodeGenerator.Api.dll')], {
    cwd: server,
    env: { ...process.env, ASPNETCORE_ENVIRONMENT: environment, DOTNET_ENVIRONMENT: environment,
      ASPNETCORE_URLS: `http://127.0.0.1:${port}`, Workspaces__EnableFilesystem: 'true',
      Workspaces__EnableLocalSetup: 'true', Workspaces__RegistrationDirectory: registrations },
    stdio: 'inherit',
  });
  for (let i = 0; i < 100; i++) {
    if (api.exitCode !== null) throw Error('API exited during startup');
    try { await fetch(`${base}/local-setup`); return; } catch { await delay(200); }
  }
  throw Error('API did not start');
}
async function stop() {
  if (api && api.exitCode === null && api.signalCode === null) {
    const stopped = once(api, 'exit');
    api.kill(); await stopped;
  }
  api = undefined;
}
async function request(route, method = 'GET', body, expected = 200, extraHeaders = {}) {
  const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...extraHeaders }, body: body === undefined ? undefined : JSON.stringify(body) });
  const result = await response.json();
  assert.equal(response.status, expected, JSON.stringify(result));
  return result;
}
try {
  await fs.mkdir(path.join(target, 'client', 'src'), { recursive: true });
  await fs.mkdir(path.join(target, 'server', 'ptsOffice.Api'), { recursive: true });
  await fs.writeFile(path.join(target, 'client', 'package.json'), '{}');
  await fs.writeFile(path.join(target, 'server', 'ptsOffice.Api', 'ptsOffice.Api.csproj'), '<Project />');
  const project = { name: 'Fresh test', rootPath: target, mode: 'Existing' };
  await start();
  assert.equal((await request('/local-setup')).activeWorkspace, null);
  await request('/local-setup/validate', 'POST', project);
  assert.equal((await request('/local-setup')).registered.length, 0);
  await request('/validate', 'POST', project, 403);
  await request('/local-setup', 'POST', project, 403, { Origin: 'https://untrusted.example' });
  const saved = await request('/local-setup', 'POST', project);
  assert.equal(saved.targetContract, 'SmartOffice-Employee-20261130-BSYNC-V1');
  assert.equal(saved.metadataScope, 'DefaultConnection');
  await request('/validate', 'POST', { name: 'Not approved', rootPath: path.join(target, 'other'), mode: 'New' }, 403);
  await request('/local-setup/validate', 'POST', { name: 'Generator', rootPath: root, mode: 'New' }, 403);
  assert.equal((await request(`/${saved.workspaceId}`)).workspaceId, saved.workspaceId);
  await assert.rejects(fs.stat(path.join(target, '.codegen')), { code: 'ENOENT' });
  const second = await request('/local-setup', 'POST', { name: 'New target', rootPath: next, mode: 'New' });
  await assert.rejects(fs.stat(next), { code: 'ENOENT' });
  await stop(); await start();
  assert.equal((await request('/local-setup')).activeWorkspace.workspaceId, second.workspaceId);
  await request('/local-setup/select', 'POST', { workspaceId: saved.workspaceId });
  await stop(); await start();
  assert.equal((await request('/local-setup')).activeWorkspace.workspaceId, saved.workspaceId);
  await fs.rename(target, target + '-moved');
  const missing = await request('/local-setup');
  assert.equal(missing.activeWorkspace, null);
  assert.ok(missing.restoreError);
  await request('/local-setup/select', 'POST', { workspaceId: second.workspaceId });
  await stop(); await start('Production');
  await request('/local-setup', 'GET', undefined, 403);
  console.log('PASS: F04 live HTTP setup, exact approval, untrusted origin, restart, switch, missing target, and production denial.');
} finally {
  await stop();
  await fs.rm(temp, { recursive: true, force: true });
}
