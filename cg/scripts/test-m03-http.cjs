// Production HTTP routes. Default is metadata-free skeleton; the explicitly
// opted-in committed-module case reads the configured disposable SQL metadata.
// Neither mode writes SQL metadata.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const committedModules = process.argv.includes('--committed-modules');
const sqlModules = process.argv.includes('--sql');
if (sqlModules && !committedModules) throw new Error('--sql requires --committed-modules.');
const connection = committedModules ? process.env.ConnectionStrings__DefaultConnection : '';
if (committedModules && !connection) throw new Error('Provide ConnectionStrings__DefaultConnection for the authorized disposable test database.');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'm03-http-'));
const project = path.resolve(__dirname, '..');
const base = 'http://127.0.0.1:5088/api';
const evidence = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (label, condition) => { assert(condition, label); evidence.push(label); console.log('PASS M03 HTTP:', label); };
let api;
async function call(route, body) {
  const response = await fetch(base + route, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
}
(async () => {
  const log = fs.openSync(path.join(temporary, 'api.log'), 'w');
  api = spawn(process.env.DOTNET_HOST_PATH || 'dotnet', ['run', '--no-build', '--project', 'Server/CodeGenerator.Api.csproj', '--no-launch-profile', '--urls', 'http://127.0.0.1:5088'], {
    cwd: project, stdio: ['ignore', log, log], env: { ...process.env, ASPNETCORE_ENVIRONMENT: 'Development', ConnectionStrings__DefaultConnection: connection, Workspaces__EnableFilesystem: 'true', Workspaces__ApprovedRoots__0: temporary, Workspaces__RegistrationDirectory: path.join(temporary, 'registrations') }
  });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { ready = (await fetch(base + '/workspaces')).ok; if (ready) break; } catch {}
    await delay(200);
  }
  assert(ready, fs.readFileSync(path.join(temporary, 'api.log'), 'utf8'));
  const registration = await call('/workspaces', { name: 'HTTP Skeleton', rootPath: path.join(temporary, 'app'), mode: 'New' });
  check('new registration for skeleton-only initialization', registration.status === 200);
  const workspace = registration.body;
  const request = { workspaceId: workspace.workspaceId, workspaceRevision: workspace.revision, generation: { scope: 'SkeletonOnly', modules: [], artifactTypes: [] } };
  const response = await call('/generation/workspace/preview', request);
  assert.equal(response.status, 200, JSON.stringify(response.body));
  const preview = response.body;
  check('production skeleton preview has >1000 artifacts and no destination writes', preview.changes.length > 1000 && !fs.existsSync(workspace.rootPath));
  const zip = await fetch(base + '/generation/workspace/download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId: workspace.workspaceId, previewId: preview.previewId, fingerprint: preview.fingerprint }) });
  check('retained preview downloads a curated ZIP', zip.status === 200 && (await zip.arrayBuffer()).byteLength > 1000);
  const approval = { workspaceId: workspace.workspaceId, previewId: preview.previewId, fingerprint: preview.fingerprint, transactionId: crypto.randomUUID().replaceAll('-', ''), selectedChangeIds: preview.changes.map(change => change.changeId), resolutions: [] };
  check('partial bootstrap cannot create an incomplete application', (await call('/generation/workspace/apply', { ...approval, selectedChangeIds: [approval.selectedChangeIds[0]] })).status === 422);
  const applied = await call('/generation/workspace/apply', approval);
  assert.equal(applied.status, 200, JSON.stringify(applied.body));
  check('production common apply commits all skeleton files', applied.body.created === preview.changes.length);
  check('idempotent HTTP retry returns the same transaction receipt', (await call('/generation/workspace/apply', approval)).body.transactionId === applied.body.transactionId);
  check('portable initialization is visible through GET', (await call('/workspaces/' + workspace.workspaceId)).body.mode === 'Existing');
  const repeated = await call('/generation/workspace/preview', request);
  check('production skeleton repeat is unchanged without SQL', repeated.status === 200 && repeated.body.changes.every(change => change.status === 'Unchanged'));
  const undo = await call('/workspaces/' + workspace.workspaceId + '/rollback/preview', { transactionId: applied.body.transactionId });
  assert.equal(undo.status, 200, JSON.stringify(undo.body));
  const undone = await call('/workspaces/' + workspace.workspaceId + '/rollback/apply', { transactionId: applied.body.transactionId, fingerprint: undo.body.fingerprint, rollbackId: crypto.randomUUID().replaceAll('-', '') });
  check('production rollback restores the empty project and New readiness', undone.status === 200 && !fs.existsSync(path.join(workspace.rootPath, 'client')) && (await call('/workspaces/' + workspace.workspaceId)).body.mode === 'New');
  const invalidCombined = await call('/generation/workspace/preview', {
    ...request, generation: { scope: 'SkeletonAndModules', modules: [], artifactTypes: ['ReactModule'] },
  });
  check('incomplete combined initialization rejected before metadata access', invalidCombined.status === 422);
  if (committedModules) {
    const pages = await call('/designer/pages');
    assert.equal(pages.status, 200);
    const selections = [];
    for (const [moduleId, pageId] of [['countries', 1700], ['departments', 1100]]) {
      assert(pages.body.some(page => page.PageID === pageId && page.PageKey === moduleId), `Missing committed page ${moduleId}`);
      const document = await call('/designer/pages/' + pageId);
      assert.equal(document.status, 200);
      const expectedRevision = document.body.Revisions[String(pageId)];
      assert(expectedRevision, `Missing revision ${moduleId}`);
      selections.push({ moduleId, pageId, expectedRevision });
    }
    const combinedRegistration = await call('/workspaces', {
      name: 'HTTP Committed Pair', rootPath: path.join(temporary, 'combined'), mode: 'New',
    });
    assert.equal(combinedRegistration.status, 200);
    const target = combinedRegistration.body;
    const generation = { scope: 'SkeletonAndModules', modules: selections, artifactTypes: ['ReactModule', 'CSharpModule', ...(sqlModules ? ['SqlModule'] : [])] };
    const combinedRequest = { workspaceId: target.workspaceId, workspaceRevision: target.revision, generation };
    const comparison = await call('/generation/workspace/preview', combinedRequest);
    assert.equal(comparison.status, 200, JSON.stringify(comparison.body));
    const combined = comparison.body;
    check('committed pair uses production metadata and complete dependencies', combined.changes.length > 1050 &&
      combined.diagnostics.every(d => d.severity !== 'error') && !fs.existsSync(target.rootPath));
    for (const [module, name] of [['countries', 'Country'], ['departments', 'Department']]) {
      for (const relativePath of [`client/src/modules/${module}/module.ts`,
        `server/ptsOffice.Api/Modules/${module[0].toUpperCase()}${module.slice(1)}/Controllers/${name === 'Country' ? 'Countries' : 'Departments'}Controller.cs`]) {
        assert(combined.changes.some(change => change.relativePath === relativePath), relativePath);
      }
    }
    if (sqlModules) {
      check('SQL review scripts in the combined preview', combined.changes.filter(change => change.relativePath.startsWith('database/Review/') && change.relativePath.endsWith('.sql')).length === 7);
      for (const name of ['Fresh/Complete_Setup.sql', 'Upgrade/SelectedModuleMetadata.sql', 'Upgrade/SelectedModuleStructure.sql'])
        assert(combined.changes.some(change => change.relativePath === 'database/Review/' + name), name);
    }
    const selected = combined.changes.map(change => change.changeId);
    const receipt = await call('/generation/workspace/apply', {
      workspaceId: target.workspaceId, previewId: combined.previewId, fingerprint: combined.fingerprint,
      transactionId: crypto.randomUUID().replaceAll('-', ''), selectedChangeIds: selected, resolutions: [],
    });
    assert.equal(receipt.status, 200, JSON.stringify(receipt.body));
    check('committed pair is written through the common transaction', receipt.body.created === selected.length);
    const registered = await call('/workspaces/' + target.workspaceId);
    assert.equal(registered.status, 200);
    const repeat = await call('/generation/workspace/preview', {
      ...combinedRequest, workspaceRevision: registered.body.revision, generation: { ...generation, scope: 'SelectedArtifacts' },
    });
    check('committed pair regenerates unchanged', repeat.status === 200 && repeat.body.changes.every(change => change.status === 'Unchanged'));
    const rollbackPlan = await call('/workspaces/' + target.workspaceId + '/rollback/preview', { transactionId: receipt.body.transactionId });
    assert.equal(rollbackPlan.status, 200);
    const rollback = await call('/workspaces/' + target.workspaceId + '/rollback/apply', {
      transactionId: receipt.body.transactionId, fingerprint: rollbackPlan.body.fingerprint, rollbackId: crypto.randomUUID().replaceAll('-', ''),
    });
    check('committed pair rollback restores an empty destination', rollback.status === 200 && !fs.existsSync(path.join(target.rootPath, 'client')));
  }
  const report = sqlModules ? 'committed-pair-sql-http.json' : committedModules ? 'committed-pair-http.json' : 'skeleton-http.json';
  fs.writeFileSync(path.join(project, 'docs/m03/evidence', report), JSON.stringify({
    sql: committedModules ? 'Authorized committed metadata read; no fixture adapter or SQL writes' : 'Blank connection; skeleton-only production provider, no fixture adapter',
    checks: evidence,
  }, null, 2) + '\n');
})().catch(error => { console.error(error); if (fs.existsSync(path.join(temporary, 'api.log'))) console.error(fs.readFileSync(path.join(temporary, 'api.log'), 'utf8').slice(-3000)); process.exitCode = 1; }).finally(async () => {
  api?.kill();
  await delay(200);
  fs.rmSync(temporary, { recursive: true, force: true });
});
