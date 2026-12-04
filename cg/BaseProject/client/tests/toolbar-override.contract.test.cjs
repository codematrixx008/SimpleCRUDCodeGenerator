const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { settingsTestLoader } = require('./settings-test-loader.cjs');
const root = path.resolve(__dirname, '../..');
const source = path.join(root, 'client/src');
const toolbar = path.join(source, 'framework/pageFramework/toolbar');
const { applyToolbarOverrides, parseToolbarOverrides, filterRegisteredCustomActions, validateToolbarRegistration } = settingsTestLoader()(path.join(toolbar, 'toolbarVisibility.ts'));
const text = f => fs.readFileSync(path.join(root, f), 'utf8');

test('sparse overrides inherit defaults and never introduce unregistered IDs', () => {
  const registered = Object.freeze([3, 1, 104]);
  assert.deepEqual(applyToolbarOverrides(registered, []), registered);
  assert.deepEqual(applyToolbarOverrides(registered, [{ actionId: 3, isVisible: false }, { actionId: 99, isVisible: true }]), [1, 104]);
  assert.deepEqual(applyToolbarOverrides(registered, [{ actionId: 3, isVisible: true }]), registered);
  assert.deepEqual(registered, [3, 1, 104]);
});
test('all hidden, explicit empty and unmanaged are distinct', () => {
  assert.deepEqual(applyToolbarOverrides([1, 3], [{actionId:1,isVisible:false},{actionId:3,isVisible:false}]), []);
  assert.deepEqual(applyToolbarOverrides([], [{actionId:1,isVisible:true}]), []);
  assert.equal(applyToolbarOverrides(undefined, [{actionId:1,isVisible:true}]), undefined);
});
test('valid unknown IDs and custom identities parse without becoming registered', () => {
  const rows = [{ actionId: 10001, isVisible: false }, {actionId: 99999, isVisible: true}];
  assert.deepEqual(parseToolbarOverrides({ childTabId: 2106, sectionId: 'user-roles', overrides: rows }, 2106, 'user-roles'), rows);
  assert.deepEqual(applyToolbarOverrides([14, 10001], rows), [14]);
});
test('scope mismatch, malformed, duplicate and nonpositive IDs rejected', () => {
  for (const payload of [null, {}, {childTabId: 2,overrides:[]},{childTabId:1,overrides:[{actionId:0,isVisible:true}]},{childTabId:1,overrides:[{actionId:1,isVisible:'false'}]},{childTabId:1,overrides:[{actionId:1,isVisible:true},{actionId:1,isVisible:false}]},{childTabId:1,overrides:[null]},{childTabId:1,overrides:[{actionId:2147483648,isVisible:true}]}]) assert.throws(() => parseToolbarOverrides(payload,1));
  assert.throws(() => parseToolbarOverrides({childTabId:1,sectionId:'a',overrides:[]},1,'b'));
  assert.deepEqual(parseToolbarOverrides({childTabId:1,overrides:[]},1),[]);
});
test('custom override retains original action identity and handler', () => {
  const run=()=>42; const action=Object.freeze({id:'assign-role',onClick:run}); const refresh={id:'refresh-user-roles',onClick:run};
  const map={'assign-role':10001,'refresh-user-roles':104};
  assert.deepEqual(filterRegisteredCustomActions([action,refresh],map,[104]),[refresh]);
  const actual=filterRegisteredCustomActions([action,refresh],map,[10001]);
  assert.equal(actual[0],action); assert.equal(actual[0].onClick(),42);
  assert.deepEqual(filterRegisteredCustomActions([action,refresh],map,[]),[]);
  assert.deepEqual(filterRegisteredCustomActions([action],map,undefined),[action]);
});
test('registry rejects invalid IDs and duplicate custom mapping',()=>{
  validateToolbarRegistration([1,10001],{'assign-role':10001});
  validateToolbarRegistration([]);
  assert.throws(()=>validateToolbarRegistration([1,1]));
  assert.throws(()=>validateToolbarRegistration([1],{custom:1}));
  assert.throws(()=>validateToolbarRegistration([10001],{a:10001,b:10001}));
  assert.throws(()=>validateToolbarRegistration([1],{custom:10001}));
});
test('transport uses same two routes and section query escaping; malformed data rejected',async()=>{
  const calls=[]; let response={childTabId:42,overrides:[]};
  const load=settingsTestLoader() ; // pure loader with overrides for HTTP seam
  const transportLoader=settingsTestLoader({'../../userContext/accountSession':{accountFetch:async (url,options)=>{calls.push({url,options});return {ok:true,json:async()=>response};}}});
  const {fetchToolbarOverrides}=transportLoader(path.join(toolbar,'toolbarActionSource.ts'));
  const signal=new AbortController().signal;
  assert.deepEqual(await fetchToolbarOverrides('/api',42,signal),[]);
  response={childTabId:42,sectionId:'a & b',overrides:[{actionId:1,isVisible:false}]};
  assert.deepEqual(await fetchToolbarOverrides('/api',42,signal,'a & b'),response.overrides);
  assert.equal(calls[0].url,'/api/toolbar-actions?childTabId=42');
  assert.equal(calls[1].url,'/api/section-toolbar-actions?childTabId=42&sectionId=a+%26+b');
  assert.equal(calls[0].options.signal,signal);
  await assert.rejects(fetchToolbarOverrides('/api',43,signal));
});
test('source contract retains parameterized repository, two endpoints and sparse fresh SQL',()=>{
  const repo=text('server/ptsOffice.Api/Modules/Toolbar/Data/ToolbarRepository.cs');
  const api=text('server/ptsOffice.Api/Modules/Toolbar/Controllers/ToolbarController.cs');
  assert.match(repo,/SELECT ActionId, IsVisible FROM dbo\.ToolbarActions/);
  assert.match(repo,/ChildTabId=@ChildTabId AND SectionId=@SectionId/);
  assert.match(api,/PageToolbarOverridesResponse\(childTabId, actions\)/);
  assert.match(api,/SectionToolbarOverridesResponse\(childTabId, sectionId, actions\)/);
  assert.doesNotMatch(api,/NotFound\(/);
  assert.match(text('database/Tables/ToolbarActions.sql'),/IsVisible\s+BIT\s+NOT NULL/);
  assert.match(text('database/Utilities/Combined_Setup.sql'),/DF_ToolbarActions_IsVisible DEFAULT \(1\)/);
});
test('same hook, account-scoped response guard, denial and no old mode config',()=>{
  const hook=text('client/src/framework/pageFramework/toolbar/useToolbarActionIds.ts');
  assert.match(hook,/getAccountSessionRevision\(\)/); assert.match(hook,/controller\.signal\.aborted/);
  assert.match(hook,/loaded\?\.scope !== scope/); assert.match(hook,/if \(loaded.denied\) return \[\]/);
  assert.match(text('client/src/framework/pageFramework/toolbar/useSectionToolbarActionIds.ts'),/return useToolbarActionIds\(childTabId/);
  assert.doesNotMatch(text('client/src/app/config/envConfig.ts'),/VITE_TOOLBAR_ACTION_SOURCE|toolbarActionSource|toolbarApiUrl/);
  assert.doesNotMatch(text('client/.env.example'),/VITE_TOOLBAR_ACTION_SOURCE/);
});
test('previously implicit list and detail modules explicitly register existing toolbar actions',()=>{
  for(const mod of ['departments','skills','countries','states','cities','phoneNumbers','addresses','appChoices','appChoicesGroups']) {
    const f=text(`client/src/modules/${mod}/module.ts`); assert.match(f,/toolbarActionIds: crudListToolbarActions/); assert.equal((f.match(/toolbarActionIds:/g)||[]).length,2);
  }
});
test('section scopes use the shared hook and render effective actions',()=>{
  for(const file of ['appChoicesGroups/sections/AppChoiceGroupChoicesSection.tsx','roles/sections/RoleUsersSection.tsx','users/hooks/useUserSectionGrid.tsx','users/hooks/useUserRolesSection.tsx','notificationManagement/hooks/useNotificationAdminGrid.tsx','notificationManagement/sections/NotificationDraftsSection.tsx','documents/sections/AttachmentLifecycleGrid.tsx']) assert.match(text('client/src/modules/'+file),/useSectionToolbarActionIds\(/);
  assert.match(text('client/src/modules/users/hooks/useUserRolesSection.tsx'),/filterRegisteredCustomActions\(/);
});
test('page search gating does not remove clear, grid uses same effective set in both projections',()=>{
  const workspace=text('client/src/app/layout/workspace/AppWorkspace.tsx');
  assert.match(workspace,/toolbarActionIds\.includes\(ActionId.Search\)/);
  assert.match(workspace,/onClearCustomSearch=\{app\.customSearch\.applied/);
  const grid=text('client/packages/my-bs-controls/src/components/controls/customcomponent/BsEnterpriseDataGrid/toolbar/BsGridToolbar.tsx');
  assert.match(grid,/bsActionMenuItems\(enabledGridActions\)/); assert.match(grid,/bsQuickAccessActions\(enabledGridActions\)/);
});
