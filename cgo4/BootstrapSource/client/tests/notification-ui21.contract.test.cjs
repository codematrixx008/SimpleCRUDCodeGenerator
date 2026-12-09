const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const bell = read('client/src/app/notifications/AppNotificationBell.tsx');
const workspace = read('client/src/framework/pageFramework/hooks/useWorkspace.ts');
const services = read('client/src/framework/runtime/FrameworkServicesProvider.tsx');

// Execute the actual local navigation function, extracted from its React host.
function loadBellNavigation() {
  const file = ts.createSourceFile('AppNotificationBell.tsx', bell, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'navigate') found = node.getText(file);
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.ok(found);
  const js = ts.transpileModule(found, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function('openPage', 'props', 'MY_NOTIFICATION_IDS', 'NOTIFICATION_MANAGEMENT_IDS', `${js}\nreturn navigate;`);
}

test('Bell navigation supplies registered personal and admin workspace, IDs and record', async () => {
  const calls = [];
  let closed = 0;
  const navigate = loadBellNavigation()(async target => { calls.push(target); return true; }, { onClose: () => closed++ }, { parent: 2300 }, { parent: 2400 });
  await navigate(2301);
  await navigate(2307);
  await navigate(2302, '987654321098765432');
  await navigate(2309, undefined, 2300);
  await navigate(2407, undefined, 2400);
  await navigate(2405, undefined, 2400);
  assert.deepEqual(calls.map(x => [x.workspace, x.parentId, x.childId, x.recordId]), [
    ['my-notifications',2300,2301,undefined], ['my-notifications',2300,2307,undefined],
    ['my-notifications',2300,2302,'987654321098765432'], ['my-notifications',2300,2309,undefined],
    ['notification-management',2400,2407,undefined], ['notification-management',2400,2405,undefined],
  ]);
  assert.equal(closed, 6);
  const sidebar = read('client/src/app/config/sidebarMenu.ts');
  assert.match(sidebar, /key: 'my-notifications'.*module: myNotificationsModule/);
  assert.match(sidebar, /key: 'notification-management'.*module: notificationManagementModule/);
});

test('rejected navigation leaves popup open', async () => {
  let closed = false;
  const navigate = loadBellNavigation()(async () => false, { onClose: () => { closed = true; } }, { parent: 2300 }, { parent: 2400 });
  await navigate(2301);
  assert.equal(closed, false);
});

test('shared openPage honors explicit workspace and preserves current-workspace default', async () => {
  assert.match(services, /workspace\?: string;/);
  const file = ts.createSourceFile('useWorkspace.ts', workspace, ts.ScriptTarget.Latest, true);
  let found;
  function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(file) === 'openPage') found = node.initializer.getText(file);
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.ok(found);
  const js = ts.transpileModule(`const openPage = ${found};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const navigateTo = (...args) => Promise.resolve(args);
  const openPage = new Function('host', 'workspace', `${js}\nreturn openPage;`)({ navigateTo }, 'employee');
  assert.deepEqual(await openPage({ workspace: 'my-notifications', parentId: 2300, childId: 2301 }), ['my-notifications',2300,2301,null]);
  assert.deepEqual(await openPage({ parentId: 1200, childId: 1202, recordId: '7' }), ['employee',1200,1202,'7']);
});

test('ADMIN publishing enabled but server authorization, delegated default and direct-report scope remain', () => {
  const config = JSON.parse(read('server/ptsOffice.Api/appsettings.json')).Notifications;
  assert.deepEqual(config.Publishing, { Enabled: true, DelegatedEnabled: false, DelegatedRoleCodes: [], DelegatedTeamOnly: true });
  const base = 'server/ptsOffice.Api/Modules/Notifications/';
  const controller = read(base + 'Controllers/NotificationPublishingController.cs');
  assert.match(controller, /!User.HasRoleCode\(AccountRoleClaims.AdministratorCode\)/);
  assert.match(controller, /!configuration.GetValue\("Notifications:Publishing:Enabled", false\)/);
  assert.match(controller, /NotificationAccountScope.Require/);
  const access = read(base + 'Services/NotificationPublishingAccess.cs');
  for (const key of ['Publishing:Enabled','Publishing:DelegatedEnabled','HrmsAudienceEnabled','Publishing:DelegatedRoleCodes']) assert.ok(access.includes(key));
  assert.match(access, /user.HasAnyRoleCode\(RoleCodes\(configuration\)\)/);
  assert.match(read('server/ptsOffice.Api/Modules/Employees/Data/EmployeeNotificationAudience.cs'), /@TeamOnly=0 OR e.ManagerEmployeeId=/);
});

test('existing navigation guard, account scope, live/poll refresh and lock remain in use', () => {
  const nav = read('client/src/framework/navigation/useAppModuleNavigation.ts');
  assert.match(nav, /moduleNavigationTarget\(sourceForTarget\(\), workspace/);
  assert.match(nav, /urlNavigation.request\(target/);
  const provider = read('client/src/app/notifications/NotificationProvider.tsx');
  assert.match(provider, /hubUrl.origin !== window.location.origin/);
  assert.match(provider, /hub.on\('InboxChanged', queueInboxRefresh\)/);
  assert.match(provider, /setInterval\(onForeground, REFRESH_INTERVAL\)/);
  assert.match(provider, /<StrictNotificationLock/);
  assert.match(read('client/src/app/notifications/notificationApi.ts'), /X-Notification-Account/);
});
