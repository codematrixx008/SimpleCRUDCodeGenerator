const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const api = 'server/ptsOffice.Api/Modules/Notifications/';
const ops = read(api + 'Data/NotificationOperations.cs');
const writer = read(api + 'Data/NotificationWriter.cs');
const hrms = read('server/ptsOffice.Api/Modules/Employees/Data/EmployeeNotificationAudience.cs');
const rules = read(api + 'Data/NotificationAudienceRules.cs');
const ddl = read('database/Tables/004_AppNotifications.sql');
const controller = read(api + 'Controllers/NotificationPublishingController.cs');
const program = read('server/ptsOffice.Api/Program.cs');
test('core SQL uses registered trusted audience clauses, not business table names', () => {
  assert.doesNotMatch(ops + writer, /dbo\.(Employee|Department)\b/);
  assert.match(rules, /AccountJoin = ""/);
  assert.match(rules, /AccountEligibility = "1=1"/);
  assert.match(rules, /DelegatedRecipient = "1=0"/);
  assert.match(rules, /DelegatedSender = "1=0"/);
  assert.match(rules, /BusinessPreview = "1=0"/);
  assert.match(program, /EmployeeNotificationAudience.Create\(\) : new NotificationAudienceRules\(\)/);
  assert.match(ops, /!audience.HasBusinessSelectors && \(departments.Length != 0 \|\| managers.Length != 0\)/);
  assert.match(ops, /BusinessSelectors.TryGetValue\(kind, out var selector\)/);
  assert.match(hrms, /e.DepartmentId IN @Departments OR e.ManagerEmployeeId IN @Managers/);
});
test('notification snapshots are generic and paired; schema and projection agree', () => {
  for (const name of ['RelatedEntityTypeId','RelatedEntityId','RelatedEntityName']) {
    assert.ok(ddl.includes(name));
    assert.ok(read('database/TableFunctions/NotificationUserState.sql').includes('n.'+name));
    assert.ok(read(api+'Data/NotificationActions.cs').includes(name));
    assert.ok(read(api+'Controllers/NotificationsController.cs').includes('row.'+name));
  }
  assert.doesNotMatch(ddl, /\bEmployee(?:Id|Name)\b/);
  assert.match(ddl,/RelatedEntityTypeId IS NOT NULL AND RelatedEntityTypeId>0 AND RelatedEntityId IS NOT NULL/);
  assert.match(read('database/SeedData/029_PersonalNotificationMetadata.sql'), /86204,N'RelatedEntityName'/);
  assert.match(read('database/StoredProcedures/001_USP_Grid_ExecuteCore.sql'), /N'EventType',N'RelatedEntityName'/);
  assert.match(read('server/ptsOffice.Api/Modules/Grids/Data/GridMetadataLoader.cs'), /"EventType", "RelatedEntityName"/);
});
test('system writer keeps transaction-bound recipient and outbox and Employee event belongs to Employee', () => {
  const employee = read('server/ptsOffice.Api/Modules/Employees/Data/EmployeeRepository.cs');
  assert.match(employee,/prior\?\.ManagerEmployeeId != managerEmployeeId/);
  assert.match(employee,/recipientUserId != userId/);
  assert.match(employee,/NotificationWriter.WriteSystemEventAsync\(db, tx, recipientUserId/);
  assert.match(writer,/DbCommandAdapter.ForOwnedConnection\(db, tx, ct\)/);
  assert.match(writer,/INSERT dbo.AppNotificationRecipients/);
  assert.match(writer,/Enqueue\(db, tx, userId, "InboxChanged", eventId, ct\)/);
  assert.match(writer,/NotificationPushCandidates\(@UserId,SYSUTCDATETIME\(\)\)/);
  assert.match(writer,/IsActive=1 AND IsSignInAllowed=1/);
});
test('module scopes are returned by authenticated publisher endpoint, explicit for new HTTP locks', () => {
  assert.match(controller,/body.LockMode == "ModuleWriteLock" && string.IsNullOrWhiteSpace\(body.LockModule\)/);
  assert.match(controller,/moduleScopes = moduleScopes.Codes/);
  assert.match(controller,/businessSelectors = audience.BusinessSelectors/);
  const ui = read('client/src/modules/notificationManagement/pages/NotificationComposePage.tsx');
  assert.match(ui,/setModuleScopes\(result.moduleScopes\)/);
  assert.match(ui,/!moduleScopes.includes\(lockModule\)/);
  assert.match(ui,/businessSelectors.includes\('departments'\)/);
  assert.match(ui,/businessSelectors.includes\('managers'\)/);
  assert.match(ui,/NotificationUnavailableAudience/);
});
test('common eligibility, flags and delivery privacy preserved', () => {
  assert.match(read('database/TableFunctions/NotificationPushCandidates.sql'),/u.IsActive=1 AND u.IsSignInAllowed=1/);
  assert.match(read(api+'Services/NotificationWebPush.cs'), /accounts.FindSession\(work.UserId, item.SessionId, ct\)/);
  assert.match(read(api+'Services/NotificationWebPush.cs'), /appTitle = subscriptions.ApplicationTitle/);
  const config = JSON.parse(read('server/ptsOffice.Api/appsettings.json')).Notifications;
  // UI-21: project ADMIN publishing enabled; authorization and delegation remain restricted.
  assert.equal(config.Publishing.Enabled,true);
  assert.equal(config.Publishing.DelegatedEnabled,false);
  assert.deepEqual(config.Operations.AllowedRoleCodes,['ADMIN']);
  assert.match(ops,/rr.Code='ADMIN' AND rr.IsActive=1/);
});
