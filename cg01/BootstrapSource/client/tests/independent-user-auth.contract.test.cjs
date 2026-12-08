const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const server = 'server/ptsOffice.Api/Modules/';
const auth = (name) => read(server + 'Auth/' + name);
const users = (name) => read(server + 'Users/' + name);
test('Users are independent, Employee owns optional unique link', () => {
  const u = read('database/Tables/017_Users.sql');
  const e = read('database/Tables/051_Employee.sql');
  assert.doesNotMatch(u, /EmployeeId|REFERENCES dbo\.Employee/i);
  for (const c of ['Email', 'IsSignInAllowed', 'IsSystemAccount']) assert.match(u, new RegExp(c));
  assert.match(e, /UserId\s+INT\s+NULL[^\n]+REFERENCES dbo\.Users\(UserId\)/);
  assert.match(e, /CREATE UNIQUE INDEX UX_Employee_UserId[^\n]+WHERE UserId IS NOT NULL/);
});
test('Generic auth uses account email and eligibility without Employee dependency', () => {
  const repo = auth('Data/AccountRepository.cs');
  assert.doesNotMatch(repo, /dbo\.Employee|EmployeeId|EmployeeActive/);
  assert.match(repo, /IsSignInAllowed\s*=\s*1/);
  assert.match(repo, /u\.Email/);
  assert.doesNotMatch(auth('Infrastructure/AuthSession.cs'), /pts_employee_id|EmployeeId/);
});
test('Generic claim extension is registered by the business module', () => {
  const a = auth('Infrastructure/AuthSession.cs');
  assert.match(a, /GetServices<IAccountClaimContributor>/);
  assert.match(a, /ClaimsChanged/);
  assert.match(read(server + 'Employees/Data/EmployeeAccountLink.cs'), /pts_employee_id/);
  assert.match(read('server/ptsOffice.Api/Program.cs'), /AddScoped<IAccountClaimContributor>/);
});
test('User creation is an operator-only write using the common account writer', () => {
  const c = users('Controllers/UsersController.cs');
  assert.match(c, /\[HttpPost\][\s\S]+RequireOperatorWrite/);
  assert.match(users('Data/UserRepository.cs'), /UserAccountWriter\.CreateAsync/);
  assert.match(read(server + 'Employees/Data/EmployeeAccountProvisioning.cs'), /UserAccountWriter\.CreateAsync/);
});
test('Business eligibility changes cannot silently re-enable administrative account status', () => {
  const w = users('Data/UserAccountWriter.cs');
  assert.match(w, /UPDATE dbo\.Users SET DisplayName=@displayName, IsSignInAllowed=@isSignInAllowed WHERE UserId=@userId AND IsSystemAccount=0/);
  for (const t of ['UserSessions','UserAccountActivations','UserPasswordResets','UserRecoveryRequests']) assert.match(w, new RegExp(t));
  assert.match(read(server + 'Employees/Services/EmployeeService.cs'), /await accounts\.SynchronizeAsync[\s\S]+await writes\.GetForUpdateAsync\(saved\.EmployeeId/);
});
test('Administrator protection and email change remain audited account operations', () => {
  const s = users('Data/UserSecurityRepository.cs');
  assert.match(s, /IsSystemAccount=1/);
  assert.match(s, /input\.Action == "change-email"/);
  assert.match(s, /UserAccountActivity/);
  assert.match(read('database/Utilities/Initialize_Administrator.sql'), /IsSystemAccount/);
});
