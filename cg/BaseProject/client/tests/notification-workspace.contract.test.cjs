const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sql = read('database/StoredProcedures/001_USP_Grid_ExecuteCore.sql');
const seed = read('database/SeedData/029_PersonalNotificationMetadata.sql');

test('personal notification grids use only the authenticated recipient and approved operations', () => {
  assert.match(sql, /IF @GridId IN \(1033,1034,1035,1036\) SET @GroupId=@UserId/);
  assert.match(sql, /Unapproved notification projection/);
  for (const id of [1033, 1034, 1035, 1036]) assert.match(sql, new RegExp(`WHEN ${id} THEN N' FROM dbo.NotificationUserState\\(@GroupId`));
  assert.match(read('database/StoredProcedures/USP_NotificationGrid_Execute.sql'), /@Operation NOT IN \(N'Query',N'Chooser',N'Distinct'\)/);
});
test('personal API gate and account scope remain local-cookie bound', () => {
  const repo = read('server/ptsOffice.Api/Modules/Grids/Data/GridRepository.cs');
  assert.match(repo, /localUser != demoUserId/);
  assert.match(repo, /Notification exports are disabled/);
  for (const file of ['GridController.cs', 'GridPreferencesController.cs']) assert.match(read('server/ptsOffice.Api/Modules/Grids/Controllers/' + file), /NotificationAccountScope.Require\(HttpContext, User.GetLocalUserId\(\)\)/);
  assert.match(read('client/src/framework/gridById/gridQuery.provider.ts'), /X-Notification-Account/);
});
test('personal page metadata, grid constants and SQL seed agree', async () => {
  const metadata = require('./fixtures/sql-resource-identities.cjs');
  assert.ok(metadata.pages.some(p => p.pageId === 2300));
  for (const id of [2301, 2302, 2303, 2304, 2305, 2307]) assert.ok(metadata.tabs.some(t => t.tabId === id));
  const ids = await import('../packages/grid-query-core/src/application-grid-ids.mjs');
  for (const [key, id] of Object.entries({myNotificationInbox:1033,myNotificationNeedsAction:1034,myNotificationPostponed:1035,myNotificationHistory:1036})) {
    assert.equal(ids.APPLICATION_GRID_IDS[key], id);
    assert.match(read('client/packages/grid-query-core/src/application-grid-ids.d.mts'), new RegExp(`${key}: ${id};`));
    assert.ok(seed.includes(`(${id})`));
  }
});
test('personal lists are direct BS GridId and bell links to personal module', () => {
  const list = read('client/src/modules/myNotifications/pages/MyNotificationsList.tsx');
  assert.match(list, /<BsDataGrid/); assert.match(list, /mode="gridId"/); assert.doesNotMatch(list, /<BsSection/);
  assert.match(read('client/src/app/notifications/AppNotificationBell.tsx'), /MY_NOTIFICATION_IDS.inbox/);
});
test('combined setup contains the actual changed SQL source', () => {
  for (const target of ['Combined_Setup.sql']) {
    const contents = read('database/Utilities/' + target).replace(/\r\n/g,'\n');
    const procedures = ['StoredProcedures/001_USP_Grid_ExecuteCore.sql','StoredProcedures/USP_NotificationGrid_Execute.sql'];
    const previous = ['Views/NotificationAdminRecipientRows.sql','SeedData/031_NotificationAdminGrids.sql'];
    const added = ['SeedData/034_SentRecipientGrid.sql'];
    const files = [...previous, ...procedures, ...added];
    for (const file of files) assert.ok(contents.includes(read('database/'+file).replace(/\r\n/g,'\n').trim()), `${target}: ${file}`);
  }
});
test('operator check supports roles and preserves configured legacy IDs, with disable switch', () => {
  const ops = read('server/ptsOffice.Api/Modules/Notifications/Controllers/NotificationOperationsController.cs');
  assert.match(ops, /GetLocalUserId\(\) > 0/); assert.match(ops, /IsAllowedOperator\(configuration, "Notifications:Operations"\)/);
  assert.match(ops, /Notifications:OperatorUserIds/); assert.match(ops, /GetValue\("Notifications:Operations:Enabled", true\)/);
});
