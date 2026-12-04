const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const auth = file => read(`server/ptsOffice.Api/Modules/Auth/${file}`);
const users = file => read(`server/ptsOffice.Api/Modules/Users/${file}`);
const roles = file => read(`server/ptsOffice.Api/Modules/Roles/${file}`);
const { outputText, diagnostics } = ts.transpileModule(read('client/src/framework/userContext/accountRoles.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }, reportDiagnostics: true,
});
assert.equal(diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
const compiled = { exports: {} };
new Function('module', 'exports', outputText)(compiled, compiled.exports);
const { createRoleHelpers } = compiled.exports;
const admin = { roleId: 11, roleCode: 'ADMIN', roleName: 'Administrator' };
const hr = { roleId: 15, roleCode: 'HR', roleName: 'Human Resources' };
const auditor = { roleId: 27, roleCode: 'AUDITOR', roleName: 'Auditor' };

test('zero roles returns empty collections and no single or any-role grant', () => {
  const h = createRoleHelpers([]);
  assert.deepEqual(h.getRoleIds(), []);
  assert.deepEqual(h.getRoleCodes(), []);
  assert.equal(h.hasRole('ADMIN'), false);
  assert.equal(h.hasRoleId(11), false);
  assert.equal(h.hasAnyRole(['ADMIN', 'HR']), false);
  assert.equal(h.hasAnyRoleId([11, 15]), false);
});
test('single and multiple roles, case-insensitive codes and any/all checks', () => {
  assert.equal(createRoleHelpers([admin]).hasRole('admin'), true);
  const h = createRoleHelpers([admin, hr, auditor]);
  assert.deepEqual(h.getRoleIds(), [11, 15, 27]);
  assert.deepEqual(h.getRoleCodes(), ['ADMIN', 'HR', 'AUDITOR']);
  assert.equal(h.hasRoleId(27), true);
  assert.equal(h.hasAnyRoleId([100, 15]), true);
  assert.equal(h.hasAllRoleIds([11, 27]), true);
  assert.equal(h.hasAllRoleIds([11, 42]), false);
  assert.equal(h.hasAnyRole(['NONE', 'hr']), true);
  assert.equal(h.hasAllRoles(['admin', 'AUDITOR']), true);
  assert.equal(h.hasAllRoles(['ADMIN', 'MISSING']), false);
});
test('role revocation and new accounts do not inherit previous role state', () => {
  const original = createRoleHelpers([admin, hr]);
  const next = createRoleHelpers([hr]);
  const logout = createRoleHelpers([]);
  assert.equal(original.hasRole('ADMIN'), true);
  assert.equal(next.hasRole('ADMIN'), false);
  assert.equal(next.hasRole('HR'), true);
  assert.equal(logout.hasRole('HR'), false);
  const returnedIds = next.getRoleIds();
  returnedIds.push(11);
  assert.equal(next.hasRoleId(11), false);
});
test('fresh SQL excludes demo business data and standalone demo users, preserves required seed without account backfill', () => {
  const sql = read('database/Utilities/Combined_Setup.sql');
  assert.doesNotMatch(sql, /-- Source: SeedData\/(001_DemoUsers|004_DemoEmployees)\.sql/);
  assert.match(sql, /-- Source: SeedData\/001_SystemRoles\.sql/);
  assert.match(sql, /-- Source: SeedData\/004_ReferenceMasters\.sql/);
  assert.doesNotMatch(sql, /-- Source: SeedData\/011_EmployeeAccounts\.sql/);
  assert.match(sql, /-- Source: Verification\/RoleFoundationFreshSetup\.sql/);
  assert.doesNotMatch(sql, /N'USER0[123]'|N'EMP-00[12]'/);
  assert.match(read('database/Utilities/OptionalDemo/01_Install_Optional_Demo_Data.sql'), /N'EMP-001'/);
  // Fresh-only handoff: historical migration assertions are out of scope.
});
test('bootstrap defaults ADMIN and atomically assigns the looked-up system role without an Employee', () => {
  const repo = auth('Data/AccountRepository.cs').split('public async Task<bool> Bootstrap')[1];
  assert.match(repo, /commands\.ExecuteMasterDataAsync/);
  assert.match(repo, /DECLARE @RoleId int=\(SELECT Id FROM dbo\.Roles WHERE Code=N'ADMIN' AND IsActive=1\)/);
  assert.match(repo, /PasswordHash IS NOT NULL OR UserCode=@Code/);
  assert.match(repo, /VALUES\(@Code, N'System Administrator', @Hash, SYSUTCDATETIME\(\), 1, 1\)/);
  assert.match(repo, /SCOPE_IDENTITY\(\)/);
  assert.ok(repo.indexOf('ExecuteMasterDataAsync') < repo.indexOf('INSERT dbo.UserRoles'));
  assert.match(read('server/ptsOffice.Api/Infrastructure/Database/DbExecutor.cs'), /await MasterDataWrite\.Lock\(connection, transaction, ct\)/);
  assert.match(read('server/ptsOffice.Api/Infrastructure/Database/DbExecutor.cs'), /await transaction\.CommitAsync\(ct\)/);
  assert.match(repo, /INSERT dbo.UserAccountActivity/);
  assert.match(auth('Infrastructure/AuthSession.cs'), /BootstrapUserCode.*\?\? "ADMIN"/);
  assert.equal(fs.existsSync(path.join(root, 'server/Initialize-Administrator.ps1')), false);
});
test('active roles wired through login and each validated cookie session without exposing credentials', () => {
  const repo = auth('Data/AccountRepository.cs');
  assert.match(repo, /WHERE ur.UserId=@userId AND r.IsActive=1/);
  assert.equal((repo.match(/Roles = await LoadActiveRoles/g) || []).length, 2);
  const session = auth('Infrastructure/AuthSession.cs');
  assert.match(session, /new Claim\(AccountRoleClaims.RoleIdClaim/);
  assert.match(session, /new Claim\(ClaimTypes.Role, role.RoleCode\)/);
  assert.match(session, /context.ReplacePrincipal\(principal\)/);
  assert.match(session, /validated.ClaimsChanged/);
  assert.match(auth('Services/AuthService.cs'), /Roles = account.Roles/);
  const controller = auth('Controllers/AuthController.cs');
  assert.match(controller, /loggedIn.SessionId, loggedIn.Roles/);
  assert.match(controller, /AuthSession.Roles\(HttpContext\)/);
  assert.match(controller, /\[HttpGet\("me\/observe"\), SessionObservation\]/);
  assert.doesNotMatch(controller, /\[HttpGet\("me"\)\]\s*\[SessionObservation\]/);
  assert.doesNotMatch(controller, /PasswordHash/);
});
test('both interim gates share local-cookie role/user OR logic and protect administrator writes', () => {
  const shared = auth('Infrastructure/AccountRoleClaims.cs');
  assert.match(shared, /identity.AuthenticationType == AuthSession.Scheme/);
  assert.match(shared, /AllowedUserIds[\s\S]*\|\|[\s\S]*AllowedRoleIds[\s\S]*\|\|[\s\S]*AllowedRoleCodes/);
  assert.match(users('Infrastructure/UserManagementAccess.cs'), /IsAllowedOperator\(configuration, "UserManagement"\)/);
  assert.match(read('server/ptsOffice.Api/Modules/ApplicationLogs/Services/ApplicationLogsAccess.cs'), /IsAllowedOperator\(configuration, "ApplicationLogViewer"\)/);
  for (const file of ['Controllers/UserRolesController.cs', 'Controllers/UserSecurityController.cs'])
    assert.match(users(file), /RequireOperatorWrite/);
  assert.match(roles('Controllers/RolesController.cs'), /RequireOperatorWrite/);
  assert.match(roles('Data/RoleRepository.cs'), /ADMIN system role cannot be renamed or deactivated/);
  assert.match(roles('Data/RoleRepository.cs'), /ADMIN system role cannot be deleted/);
  for (const file of ['Data/UserRoleRepository.cs', 'Data/UserSecurityRepository.cs'])
    assert.match(users(file), /Keep at least one active standalone administrator/);
  const config = JSON.parse(read('server/ptsOffice.Api/appsettings.json'));
  for (const section of ['UserManagement', 'ApplicationLogViewer']) {
    assert.equal(config[section].Enabled, true);
    assert.deepEqual(config[section].AllowedRoleCodes, ['ADMIN']);
    assert.deepEqual(config[section].AllowedUserIds, []);
    assert.deepEqual(config[section].AllowedRoleIds, []);
  }
});
test('React role state observes mutations and focuses/periodic refresh without resetting account session', () => {
  const provider = read('client/src/app/auth/AuthProvider.tsx');
  assert.match(provider, /roles: AccountRole\[\]/);
  assert.match(provider, /createRoleHelpers\(account\?\.roles \?\? \[\]\)/);
  assert.match(provider, /resetSession \|\| accountRef.current\?\.userId !== next\?\.userId/);
  assert.match(provider, /revision === getAccountSessionRevision\(\)/);
  assert.match(provider, /API_MUTATION_COMMITTED_EVENT, mutation/);
  assert.match(provider, /window.addEventListener\('focus', refresh\)/);
  assert.match(provider, /window.setInterval/);
  assert.match(provider, /controller.abort\(\)/);
  assert.match(provider, /apply\(await response.json\(\) as Account, true\)/);
  assert.match(provider, /authWrite\('logout', \{\}\); apply\(null, true\)/);
  assert.doesNotMatch(provider, /localStorage|sessionStorage/);
});


test('SQL-only initial administrator is separate from combined setup and refuses populated databases', () => {
  const sql = read('database/Utilities/Initialize_Administrator.sql');
  assert.match(sql, /@Resource = N'PTS.Office.MasterDataWrite'/);
  assert.match(sql, /IF EXISTS \(SELECT 1 FROM dbo.Users WITH \(UPDLOCK, HOLDLOCK\)\)/);
  assert.doesNotMatch(sql, /dbo\.Employee/);
  assert.match(sql, /Code COLLATE Latin1_General_100_BIN2 = N'ADMIN'/);
  assert.match(sql, /SCOPE_IDENTITY\(\)/);
  const begin = sql.indexOf('BEGIN TRANSACTION');
  const user = sql.indexOf('INSERT dbo.Users');
  const role = sql.indexOf('INSERT dbo.UserRoles');
  const activity = sql.indexOf('INSERT dbo.UserAccountActivity');
  const commit = sql.indexOf('COMMIT TRANSACTION');
  assert.ok(begin < user && user < role && role < activity && activity < commit);
  assert.match(sql, /ROLLBACK TRANSACTION/);
  assert.doesNotMatch(sql, /UPDATE dbo.Users|DELETE FROM dbo.Users|^USE\s/im);
  const hash = sql.match(/@PasswordHash NVARCHAR\(400\) = N'([^']+)'/)[1];
  const decoded = Buffer.from(hash, 'base64');
  assert.equal(decoded[0], 1);
  assert.equal(decoded.readUInt32BE(1), 2);
  assert.ok(decoded.readUInt32BE(5) >= 100000);
  assert.equal(decoded.readUInt32BE(9), 16);
  assert.equal(decoded.length, 61);
  assert.doesNotMatch(read('database/Utilities/Combined_Setup.sql'), /Initialize_Administrator\.sql|@PasswordHash NVARCHAR\(400\) = N'AQAAAA/);
});
