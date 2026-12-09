// Static contracts only. Actual policy execution is in DocumentsNotes.Admin.Smoke.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const api = 'server/ptsOffice.Api/';
const policy = read(api + 'Modules/Employees/Infrastructure/EmployeeOwnerAccessPolicy.cs');
const guard = read(api + 'Infrastructure/RelatedRecords/EntityOwnerAccess.cs');
const contract = read(api + 'Infrastructure/RelatedRecords/IEntityOwnerAccessPolicy.cs');

test('DN-01 uses actual validated local role helper exclusively in explicit EMP Documents/Notes policy', () => {
  assert.match(policy, /EntityTypeCode => "EMP"/);
  assert.match(policy, /AccessDocumentsNotes\([^)]*\)\s*\{\s*if \(user\.GetLocalUserId\(\) > 0 && user\.HasRoleCode\(AccountRoleClaims\.AdministratorCode\)\)\s*return \(true, true\);\s*return Access\(user, entityId\);/);
  const legacy = policy.slice(policy.indexOf('public (bool CanRead, bool CanWrite) Access('));
  assert.doesNotMatch(legacy, /AdministratorCode|HasRoleCode/);
  const roles = read(api + 'Modules/Auth/Infrastructure/AccountRoleClaims.cs');
  assert.match(roles, /identity\.IsAuthenticated && identity\.AuthenticationType == AuthSession\.Scheme/);
  assert.match(roles, /LocalIdentity\(user\)\?\.FindAll\(ClaimTypes\.Role\)/);
  assert.match(roles, /AdministratorCode = "ADMIN"/);
});
test('DN-01 preserves own/grant precedence, positive canonical key and generic fallback', () => {
  assert.match(policy, /NumberStyles\.None.*out var id\) && id > 0/);
  assert.match(policy, /id\.ToString\(CultureInfo\.InvariantCulture\) == entityId/);
  assert.match(policy, /user\.HasClaim\("pts_employee_id", entityId\)/);
  assert.match(policy, /grant\?\.GetValue<bool\?>\("Read"\) \?\? own/);
  assert.match(policy, /grant\?\.GetValue<bool\?>\("Write"\) \?\? \(own && configuration\.GetValue\("DocumentsNotes:AllowOwnEdit", true\)\)/);
  assert.match(contract, /AccessDocumentsNotes\([^)]*\) =>\s*Access\(user, entityId\)/);
  assert.match(guard, /policy is null\s*\? ConfiguredAccess\(user, registration\.EntityTypeCode, entityId!\)\s*: documentsNotes \? policy\.AccessDocumentsNotes\(user, entityId!\) : policy\.Access\(user, entityId!\)/);
});
test('DN-01 shared guard retains authentication, canonical type/key, permission and existence checks in order', () => {
  const core = guard.slice(guard.indexOf('private async Task<EntityOwner> RequireCore'), guard.indexOf('// Addresses retain'));
  const calls = ['RequireDirectory(user)', 'ResolveType(entityTypeId, entityId, ct)', 'policy.IsCanonicalKey(entityId!)', 'policy.AccessDocumentsNotes(user, entityId!)', 'if (!canRead || (write && !canWrite))', 'await RequireExists(entityTypeId, entityId!, ct)', 'new EntityOwner(entityTypeId, entityId!, userId, canWrite)'];
  let prior = -1;
  for (const call of calls) { const pos = core.indexOf(call); assert.ok(pos > prior, call); prior = pos; }
  assert.match(guard, /!AuthSession\.TryRead\(user, out _, out _\)/);
  assert.match(guard, /entityTypeId <= 0 \|\| !ValidKey\(entityId\)/);
  assert.match(guard, /DATALENGTH\(EntityId\)=DATALENGTH\(@EntityId\)/);
  assert.match(guard, /RequireCore\(user, entityTypeId, entityId, write, documentsNotes: false, ct: ct\)/);
  assert.match(guard, /RequireCore\(user, entityTypeId, entityId, write, documentsNotes: true, ct: ct\)/);
});
test('DN-01 all thirteen Document/Note access sites use dedicated guard including lifecycle and batch', () => {
  for (const [file, count] of [['Documents/Controllers/DocumentsController.cs', 6], ['Documents/Controllers/DocumentLifecycleController.cs', 4], ['Notes/Controllers/NotesController.cs', 3]]) {
    const code = read(api + 'Modules/' + file);
    assert.equal((code.match(/access\.RequireDocumentsNotes\(/g) || []).length, count, file);
    assert.doesNotMatch(code, /access\.Require\(/);
  }
  assert.match(read(api + 'Modules/Documents/Controllers/DocumentsController.cs'), /owner\.CanWrite/);
});
test('DN-01 grid/export context stays strict, only four attachment/notes grids get new scope', () => {
  const g = guard.slice(guard.indexOf('internal async Task RequireGrid'));
  assert.match(g, /gridId is not \(1006 or 1019 or 1020 or 1030 or 1031 or 1032\)/);
  assert.match(g, /contexts\.Length != 1/);
  assert.match(g, /owner\.EnumerateObject\(\)\.Count\(\) != 2/);
  assert.match(g, /if \(gridId == 1006\) \{ await RequireAddress\(user, typeId, id\.GetString\(\), ct\); return; \}/);
  assert.match(g, /if \(gridId == 1032\)\s*\{[\s\S]*?EmployeeTypeId\(ct\)[\s\S]*?await Require\(user, typeId, id\.GetString\(\), false, ct\);\s*return;\s*\}\s*await RequireDocumentsNotes\(user, typeId, id\.GetString\(\), false, ct\)/);
  assert.equal((read(api + 'Modules/Grids/Controllers/GridController.cs').match(/await RequireOwner\(input, cancellationToken\)/g) || []).length, 3);
  assert.match(read(api + 'Modules/Exports/Controllers/ExportsController.cs'), /await owners\.RequireGrid\(User, input\.GridQuery, cancellationToken\)/);
});
test('DN-01 profile section probes legacy owner access rather than inheriting Documents privilege', () => {
  const file = read(api + 'Modules/Employees/Controllers/EmployeeFilesController.cs');
  assert.match(file, /\[HttpGet\("owner-access"\)\]/);
  assert.match(file, /EntityOwnerAccess\.RequireDirectory\(User\);\s*if \(entityTypeId != await access\.EmployeeTypeId\(ct\)\)/);
  assert.match(file, /var owner = await access\.Require\(User, entityTypeId, entityId, false, ct\)/);
  assert.doesNotMatch(file, /access\.RequireDocumentsNotes/);
  assert.match(read('client/src/modules/employee/data/employeeFiles.api.ts'), /`\/employee-files\/owner-access\?\$\{ownerQuery\(owner\)\}`/);
  const hook = read('client/src/modules/employee/hooks/useEmployeeSectionOwner.ts');
  assert.match(hook, /scope === 'profile' \? fetchProfileOwnerAccess : fetchOwnerAccess/);
  assert.match(hook, /access\.scope === scope/);
  assert.match(hook, /\[id, valid, hasEmployee, scope\]/);
  assert.match(read('client/src/modules/employee/sections/EmployeeFileVersionsSection.tsx'), /useEmployeeSectionOwner\('profile'\)/);
  for (const p of ['EmployeeDocumentsPage', 'EmployeeNotesPage']) assert.match(read(`client/src/modules/employee/pages/${p}.tsx`), /useEmployeeSectionOwner\(\)/);
});
test('DN-01 existing owner write verification and record association predicates retained', () => {
  assert.match(guard, /RelatedEntityOwners WITH \(HOLDLOCK\)/);
  assert.match(guard, /WHERE EntityTypeId=@EntityTypeId AND EntityId=@EntityId AND DATALENGTH/);
  const notes = read(api + 'Modules/Notes/Data/NoteRepository.cs');
  assert.equal((notes.match(/EntityOwnerAccess\.VerifyOwner\(db, tx, owner, commandToken\)/g) || []).length, 2);
  assert.match(notes, /OwnerPredicate = "EntityTypeId=@EntityTypeId AND EntityId=@EntityId AND IsDeleted=0"/);
  for (const [name, count] of [['DocumentRepository.cs',3], ['DocumentLifecycleRepository.cs',2]]) {
    const src = read(api + 'Modules/Documents/Data/' + name);
    assert.ok((src.match(/EntityOwnerAccess\.VerifyOwner\(db, tx, owner, ct\)/g) || []).length >= count);
    assert.match(src, /EntityTypeId=@EntityTypeId AND (?:d\.)?EntityId=@EntityId/);
  }
});
test('DN-01 does not invent Note deletion', () => {
  assert.doesNotMatch(read(api + 'Modules/Notes/Controllers/NotesController.cs'), /HttpDelete/);
  assert.doesNotMatch(read(api + 'Modules/Notes/Data/INoteRepository.cs'), /DeleteAsync/);
});
