const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const app = 'client/src/';
const api = 'server/ptsOffice.Api/Modules/Notifications/';

test('sender recipient grid has independent metadata and SQL ownership on every query', () => {
  const core = read('database/StoredProcedures/001_USP_Grid_ExecuteCore.sql');
  assert.match(core, /IF @GridId IN \(1038,1041\) SET @GroupId=@UserId/);
  assert.match(core, /@GridId<>1041 OR SenderUserId=@UserId/);
  assert.match(core, /WHEN 1041 THEN N' FROM dbo.NotificationAdminRecipientRows r JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId WHERE r.NotificationId=TRY_CONVERT\(bigint,@EmployeeId\) AND n.SenderUserId=@GroupId/);
  assert.match(read('database/SeedData/034_SentRecipientGrid.sql'), /GridID=1041 WHERE SectionID=230804/);
  assert.match(read(app+'modules/myNotifications/pages/MySentNotificationDetail.tsx'), /myNotificationSentRecipients/);
  const dispatcher = read('database/StoredProcedures/USP_Grid_Execute.sql');
  assert.match(dispatcher, /@Route='Notification' AND @GridId IN \(1033,1034,1035,1036,1037,1038,1039,1040,1041\)/);
  assert.match(dispatcher, /EXEC dbo\.USP_NotificationGrid_Execute/);
  assert.match(read('database/SeedData/034_SentRecipientGrid.sql'), /1041,8640,86401,2308,1,'Specialized','Notification'/);
  assert.match(read('server/ptsOffice.Api/Modules/Grids/Data/GridRepository.cs'), /localUser != demoUserId/);
});
test('publishing HTTP adapter depends on shared scoped interface with matching methods', () => {
  const contract = read(api+'Data/INotificationPublishingOperations.cs');
  const concrete = read(api+'Data/NotificationOperations.cs');
  assert.match(read(api+'Controllers/NotificationPublishingController.cs'), /INotificationPublishingOperations operations/);
  assert.match(read('server/ptsOffice.Api/Program.cs'), /AddScoped<INotificationPublishingOperations>\(sp => sp.GetRequiredService<NotificationOperations>\(\)\)/);
  const methods = [...contract.matchAll(/\b(\w+)\([^;]*?\);/gs)].map(m => m[1]);
  assert.equal(methods.length, 16);
  for (const name of methods) assert.match(concrete, new RegExp(`public async Task[^\n]+\\b${name}\\(`));
});
test('notification tabs and all nine grid headers have bilingual catalog entries', () => {
  const en = JSON.parse(read(app+'app/i18n/locales/en/grid.json'));
  const hi = JSON.parse(read(app+'app/i18n/locales/hi/grid.json'));
  const keys = Object.keys(en).filter(k => /^10(?:3[3-9]|4[01])\./.test(k));
  assert.ok(keys.length >= 100);
  for (const key of keys) assert.ok(hi[key], key);
  for (let id = 1033; id <= 1041; id++) assert.ok(keys.some(key => key.startsWith(`${id}.`)), String(id));
  const commonEn = JSON.parse(read(app+'app/i18n/locales/en/common.json'));
  const commonHi = JSON.parse(read(app+'app/i18n/locales/hi/common.json'));
  for (const key of Object.keys(commonEn).filter(k => k.startsWith('Notification'))) assert.ok(commonHi[key], key);
});
test('notification screen controls use BS components and persisted enums stay untranslated', () => {
  const files = [];
  const scan = dir => { for (const f of fs.readdirSync(dir, {withFileTypes:true})) { const p=path.join(dir,f.name); if(f.isDirectory())scan(p);else if(f.name.endsWith('.tsx'))files.push(p); } };
  for(const dir of ['app/notifications','modules/myNotifications','modules/notificationManagement']) scan(path.join(root,app,dir));
  for(const file of files) assert.doesNotMatch(fs.readFileSync(file,'utf8'), /<(button|input|select|textarea|table|details|summary)\b/, file);
  assert.match(read(app+'modules/myNotifications/form/MyNotificationDetailForm.tsx'), /\['Resolved', 'Closed', 'Expired'\]\.includes\(item.state\)/);
  assert.match(read(app+'app/notifications/NotificationOperationsPage.tsx'), /<BsDataGrid mode="list"/);
});
test('quick access links use module navigation and fresh setup includes source snapshot', () => {
  const bell = read(app+'app/notifications/AppNotificationBell.tsx');
  assert.match(bell, /navigate\(MY_NOTIFICATION_IDS.detail, item.id\)/);
  assert.match(bell, /navigate\(page.compose, undefined, page.parent\)/);
  assert.match(bell, /navigate\(NOTIFICATION_MANAGEMENT_IDS.delivery, undefined, NOTIFICATION_MANAGEMENT_IDS.parent\)/);
  const seed=read('database/SeedData/034_SentRecipientGrid.sql').trim();
  for(const file of ['Combined_Setup.sql']) assert.ok(read('database/Utilities/'+file).includes(seed));
});
