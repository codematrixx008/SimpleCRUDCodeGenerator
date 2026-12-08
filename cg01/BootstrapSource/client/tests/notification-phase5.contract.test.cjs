const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const api = 'server/ptsOffice.Api/Modules/Notifications/';
const app = 'client/src/';
const ops = read(api+'Data/NotificationOperations.cs');

test('multiple drafts preserve ownership, optimistic revisions and cap', () => {
  const table = read('database/Tables/AppNotificationDrafts.sql');
  assert.match(table, /PRIMARY KEY \(UserId, Revision\)/);
  assert.match(ops, /FROM dbo.AppNotificationDrafts WHERE UserId=@UserId\s+ORDER BY UpdatedUtc DESC,Revision/);
  assert.match(ops, /WHERE UserId=@UserId AND \(@Revision IS NULL OR Revision=@Revision\)/);
  assert.match(ops, /COUNT\(\*\) FROM dbo.AppNotificationDrafts WHERE UserId=@UserId\)>=100/);
  assert.match(ops, /WHERE UserId=@UserId AND Revision=@ExpectedRevision/);
  assert.match(ops, /DELETE dbo.AppNotificationDrafts WHERE UserId=@UserId AND Revision=@Revision/);
  const ctrl = read(api+'Controllers/NotificationPublishingController.cs');
  assert.match(ctrl, /Drafts\(CancellationToken ct\)\s*\{\s*var userId = RequireAdministrator\(\)/);
  assert.match(ctrl, /operations.GetDraft\(userId, revision, ct\)/);
});

test('draft selection uses registered related BS grid and active edit revision remains independent', () => {
  const grid = read(app+'modules/notificationManagement/sections/NotificationDraftsSection.tsx');
  const compose = read(app+'modules/notificationManagement/pages/NotificationComposePage.tsx');
  assert.match(grid, /<BsSectionGrid\s+sectionId="notification-compose-drafts"/);
  assert.match(grid, /<BsDataGrid\s+mode="list"/);
  assert.match(compose, /getDraft\(signal, selectedDraft\)/);
  assert.match(compose, /saveDraft\(snapshot\(\), draftRevision, signal\)/);
  assert.match(compose, /setDraftRevision\(null\);\s+setSelectedDraft\(''\);\s+setSubject\(''\)/);
  const meta=require('./fixtures/sql-resource-identities.cjs');
  assert.ok(meta.sections.some(s => s.sectionId===240704 && s.layoutId===930120 && s.parentLayoutId===910112));
});

test('module scopes are allowlisted, persisted, and checked against server request paths', () => {
  const scope = read(api+'Services/NotificationModuleScope.cs');
  const actions = read(api+'Data/NotificationActions.cs');
  const gate = read(api+'Services/NotificationApplicationGate.cs');
  assert.match(ops, /mode == "ModuleWriteLock" && !moduleScopes.IsSupported\(input.LockModule\)/);
  assert.match(ops, /@LockMode,@Subject,@CustomMessage,@Category,@SenderUserId,@LockModule/);
  assert.match(gate, /moduleScopes.FromPath\(path\)/);
  assert.match(actions, /@Write=1 AND @Module IS NOT NULL AND LockMode='ModuleWriteLock' AND LockModule=@Module/);
  assert.match(actions, /LockMode='ModuleWriteLock' AND LockModule=@Module/);
  assert.match(actions, /@Module=@LegacyModule/);
  assert.match(scope, /Notifications:ModuleRoutes/);
  assert.match(scope, /routes.TryAdd/);
  const config=JSON.parse(read('server/ptsOffice.Api/appsettings.json')).Notifications;
  assert.equal(config.ModuleRoutes['employee-files'],'Employee');
  const codes=[...new Set(Object.values(config.ModuleRoutes))];
  assert.equal(codes.length,14);
  assert.match(read('database/Tables/004_AppNotifications.sql'), /LockMode='ModuleWriteLock' AND LockModule IS NOT NULL AND LEN\(LockModule\)>0/);
  assert.doesNotMatch(read('database/Tables/004_AppNotifications.sql'), /LockModule IN \(/);
  for (const code of codes)
    assert.ok(JSON.parse(read(app+'app/i18n/locales/hi/common.json'))['NotificationScope'+code]);
});

test('reminder queues are transactionally associated with distinct history entries and use existing delivery checks', () => {
  const outbox = read('database/Tables/AppNotificationOutbox.sql');
  assert.match(outbox,/UNIQUE INDEX UX_AppNotificationOutbox_Subscription ON dbo.AppNotificationOutbox\(NotificationId,SubscriptionId,ReminderHistoryId\)/);
  assert.match(ops,/DECLARE @ReminderHistoryId BIGINT=CONVERT\(BIGINT,SCOPE_IDENTITY\(\)\)/);
  assert.match(ops,/FROM dbo.NotificationPushCandidates\(@RecipientUserId,@Now\) p/);
  assert.match(ops,/AND ActivatedUtc IS NOT NULL\)/);
  assert.match(ops,/DATEADD\(minute,-15,@Now\)/);
  assert.match(read(api+'Data/NotificationSubscriptions.cs'),/state.ReadUtc IS NULL/);
  assert.match(read(api+'Services/NotificationWebPush.cs'),/NotificationQuietHours.IsQuiet/);
});

test('fresh SQL includes current canonical changes', () => {
  const combined = read('database/Utilities/Combined_Setup.sql');
  for (const file of ['Tables/AppNotificationDrafts.sql','Tables/004_AppNotifications.sql','Tables/AppNotificationOutbox.sql','TableFunctions/NotificationUserState.sql','SeedData/035_NotificationDraftSection.sql']) {
    assert.ok(combined.includes(read('database/'+file).trim()), file);
  }
});

test('draft and diagnostic labels are in both supported catalogs', () => {
  for (const lang of ['en','hi']) {
    const catalog = JSON.parse(read(app+`app/i18n/locales/${lang}/common.json`));
    for (const key of ['NotificationSavedDrafts','NotificationDraftUpdated','NotificationDraftOpen','NotificationDraftEditing','NotificationLockModule','NotificationOpsFailedJobs','NotificationOpsSchedule','NotificationOpsCancelled','NotificationOpsProcessing','NotificationReminderRecorded']) assert.ok(catalog[key],lang+':'+key);
  }
  assert.match(read(app+'app/notifications/NotificationOperationsPage.tsx'),/label\(alert.metric\)/);
});
