const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n');
const api = 'server/ptsOffice.Api/Modules/Notifications/';
const client = 'client/src/app/notifications/';
const management = 'client/src/modules/notificationManagement/';
test('strict lock is persisted, non-expiring and has no postponement', () => {
  const table = read('database/Tables/004_AppNotifications.sql');
  assert.match(table, /LockMode<>'ApplicationFullLock' OR \(Severity='CriticalL3' AND ExpiresUtc IS NULL/);
  assert.match(table, /MaxPostpones=0 AND Allow15=0 AND Allow60=0/);
  assert.match(read(api+'Data/NotificationOperations.cs'), /strict \? new CriticalRule\(100, 0, false, false\)/);
  assert.match(read(api+'Data/NotificationActions.cs'), /"Postpone" when row.LockMode != "ApplicationFullLock"/);
});
test('application middleware queries user state and has explicit recovery routes', () => {
  const gate=read(api+'Services/NotificationApplicationGate.cs');
  assert.match(gate,/context.User.GetLocalUserId\(\)/); assert.match(gate,/notifications.HasApplicationLock\(userId/);
  assert.match(gate,/NOTIFICATION_ACTION_REQUIRED/); assert.match(gate,/\/api\/auth\/logout/);
  assert.match(gate,/segments\[3\] == "actions"/);
  assert.ok(read('server/ptsOffice.Api/Program.cs').indexOf('UseMiddleware<NotificationApplicationGate>') < read('server/ptsOffice.Api/Program.cs').indexOf('app.MapControllers()'));
});
test('strict screen covers authenticated workspace and cannot dismiss/postpone', () => {
  const provider=read(client+'NotificationProvider.tsx');
  assert.match(provider,/!restrictionChecked \|\| blocking\?\.lockMode === 'ApplicationFullLock'/);
  const screen=read(client+'StrictNotificationLock.tsx');
  assert.match(screen,/Acknowledge/); assert.match(screen,/logout/); assert.doesNotMatch(screen,/Dismiss|Postpone/);
  assert.match(read('client/src/App.tsx'),/<RequireAccount><NotificationProvider><Outlet/);
});
test('publishing and emergency release require administrator plus feature switch', () => {
  const publishing=read(api+'Controllers/NotificationPublishingController.cs');
  assert.match(publishing,/HasRoleCode\(AccountRoleClaims.AdministratorCode\)/);
  assert.match(publishing,/Notifications:Publishing:Enabled/);
  assert.match(publishing,/RequireAdministrator\(\)/);
  const ops=read(api+'Data/NotificationOperations.cs');
  assert.match(ops,/rr.Code='ADMIN' AND rr.IsActive=1/);
  assert.match(ops,/INSERT dbo.AppNotificationHistory\(NotificationId,UserId,ActionName,OccurredUtc,Note,ActorUserId\)/);
  assert.match(ops,/'Release',@Now,@Reason,@ActorUserId/);
});
test('published grid is admin-scoped and sent data is sender-scoped in SQL', () => {
  const core=read('database/StoredProcedures/001_USP_Grid_ExecuteCore.sql');
  assert.match(core,/IF @GridId=1037 AND NOT EXISTS/);
  assert.match(core,/IF @GridId IN \(1038,1041\) SET @GroupId=@UserId/);
  assert.match(core,/WHEN 1038 THEN N' FROM dbo.NotificationPublishedGridRows r WHERE r.SenderUserId=@GroupId/);
  assert.match(read(api+'Data/NotificationOperations.cs'), /NotificationId=@Id AND \(@SenderUserId IS NULL OR SenderUserId=@SenderUserId\)/);
  assert.match(read(api+'Controllers/NotificationPublishingController.cs'),/PublishedDetail\(notificationId, userId, ct\)/);
  const grid=read(management+'pages/NotificationManagementList.tsx'); assert.match(grid,/mode="gridId"/); assert.doesNotMatch(grid,/<BsSection/);
});
test('fresh setup contains new projection and metadata; nav counts agree', () => {
  const manifest=require('./fixtures/sql-resource-identities.cjs');
  const verify=read('database/Verification/NavigationManifest.sql');
  for (const [name,count] of [['AppPages',manifest.pages.length],['AppTabs',manifest.tabs.length],['AppSections',manifest.sections.length],['AppLayoutMappings',Object.values(manifest).reduce((a,v)=>a+v.length,0)]]) assert.ok(verify.includes(`FROM dbo.${name}) <> ${count}`));
  for (const target of ['Combined_Setup.sql']) for (const file of ['Views/NotificationPublishedGridRows.sql','SeedData/030_NotificationManagementMetadata.sql']) assert.ok(read('database/Utilities/'+target).includes(read('database/'+file).trim()), `${target}: ${file}`);
  for (const [key,field] of [['pages','pageId'],['tabs','tabId'],['sections','sectionId']]) assert.equal(new Set(manifest[key].map(x=>x[field])).size,manifest[key].length);
});
