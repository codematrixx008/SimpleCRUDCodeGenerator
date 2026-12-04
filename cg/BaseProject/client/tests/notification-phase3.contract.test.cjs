const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n');
const api = 'server/ptsOffice.Api/Modules/Notifications/';
const ops = read(api+'Data/NotificationOperations.cs');
const ctrl = read(api+'Controllers/NotificationPublishingController.cs');
test('drafts are per administrator with revision compare-and-swap and bounded JSON', () => {
  const table=read('database/Tables/AppNotificationDrafts.sql');
  assert.match(table,/PRIMARY KEY \(UserId, Revision\)/);
  assert.match(table,/ISJSON\(Content\)=1/);
  assert.match(ops,/Revision=@Expected/);
  assert.match(ctrl,/SaveDraft\(userId, body.Content.GetRawText\(\), body.Revision/);
  assert.match(ctrl,/DeleteDraft\(userId, body.Revision/);
});
test('policy snapshots are versioned and L3 is fixed', () => {
  const table=read('database/Tables/AppNotificationWorkspacePolicies.sql');
  assert.match(table,/Severity='CriticalL3' AND LockMode='ApplicationFullLock' AND Priority=100 AND MaxPostpones=0 AND Allow15=0 AND Allow60=0/);
  assert.match(table,/WHERE IsCurrent=1/);
  assert.match(ops,/input.ExpectedPolicyVersion != workspaceRule.PolicyVersion/);
  assert.match(ops,/WHERE Severity=@Severity AND PolicyVersion=@Expected AND IsCurrent=1/);
});
test('delegated sending is bounded by local scope, active roles and team membership', () => {
  assert.match(ctrl,/RequireDelegatedSender\(\)/);
  assert.match(ctrl,/body.LockMode != "None" \|\| body.Severity != "Normal"/);
  assert.match(ops,/ids.Length is < 1 or > 20|ids.Length is <1 or >20/);
  assert.match(ops,/rr.IsActive=1 AND rr.Code IN @RoleCodes/);
  const hrms=read('server/ptsOffice.Api/Modules/Employees/Data/EmployeeNotificationAudience.cs');
  assert.match(hrms,/e.ManagerEmployeeId=\(SELECT EmployeeId FROM dbo.Employee WHERE UserId=@SenderUserId\)/);
  assert.match(hrms,/e.EmployeeId IS NOT NULL AND e.IsActive=1 AND u.UserId<>@SenderUserId/);
  assert.match(ops,/audience.DelegatedRecipient/);
  assert.match(ops,/audience.DelegatedSender/);
  assert.doesNotMatch(ops,/dbo\.(Employee|Department)\b/);
  assert.match(ops,/n.SenderUserId=@SenderUserId/);
});
test('recipient reminders and withdrawal preserve audit and use transactional inbox signals', () => {
  assert.match(ops,/DATEADD\(minute,-15,@Now\)/);
  assert.match(ops,/'Reminder',@Now,@ActorUserId/);
  assert.match(ops,/'Withdraw',@Now,@Reason,@ActorUserId/);
  assert.match(ops,/OUTPUT inserted.UserId INTO @Affected/);
  assert.match(ops,/foreach \(var userId in users\) await NotificationWriter.InboxChanged\(db, tx, userId, ct\)/);
  assert.match(read('database/Tables/AppNotificationHistory.sql'),/'Reminder','Withdraw'/);
});
test('admin grids are server scoped, registered in metadata and use BS GridId', () => {
  const sql=read('database/StoredProcedures/001_USP_Grid_ExecuteCore.sql');
  assert.match(sql,/1039,1040/);
  assert.match(sql,/NotificationAdminRecipientRows/);
  assert.match(sql,/NotificationAdminActivityRows/);
  assert.match(sql,/NotificationId=TRY_CONVERT\(bigint,@EmployeeId\)/);
  const meta=require('./fixtures/sql-resource-identities.cjs');
  for(const id of [2309,2404,2406]) assert.ok(meta.tabs.some(t=>t.tabId===id));
  for(const id of [1039,1040]) assert.ok(meta.sections.some(s=>s.gridId===id));
  const ui=read('client/src/modules/notificationManagement/hooks/useNotificationAdminGrid.tsx');
  assert.match(ui,/mode="gridId"/); assert.match(ui,/contextIds=\{\{ notificationId \}\}/);
});
test('current SQL source is present in fresh setup', () => {
  for(const target of ['Combined_Setup.sql']) {
    const sql=read('database/Utilities/'+target);
    for(const file of ['Tables/AppNotificationDrafts.sql','Tables/AppNotificationWorkspacePolicies.sql','Views/NotificationAdminRecipientRows.sql','Views/NotificationAdminActivityRows.sql','SeedData/031_NotificationAdminGrids.sql','SeedData/032_NotificationWorkspacePolicies.sql','SeedData/033_NotificationWorkspaceTabs.sql'])
      assert.ok(sql.includes(read('database/'+file).trim()),target+': '+file);
  }
});
