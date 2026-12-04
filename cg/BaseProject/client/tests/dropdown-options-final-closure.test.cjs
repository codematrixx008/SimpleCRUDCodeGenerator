const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const src='client/src/';
const a=src+'framework/dropdowns/actions/';
const d=src+'framework/dropdowns/dropdownOptions/';
const c=src+'framework/dropdowns/choices/';
const bs='client/packages/my-bs-controls/src/components/controls/basecontrol/';
function walk(p){return fs.readdirSync(p,{withFileTypes:true}).flatMap(f=>f.isDirectory()?walk(path.join(p,f.name)):[path.join(p,f.name)]);}
test('server search uses explicit ownership, default local matching and custom content remain independent',()=>{
  const leaf=read(bs+'BsDropdownControl/BsDropdownControl.tsx');
  assert.match(leaf,/searchMode\?: "local" \| "external"/);
  assert.match(leaf,/if \(props\.searchMode === "external" \|\| !searchQuery\.trim\(\)\)/);
  assert.match(read(d+'SchemaDropdownOptionsControls.tsx'),/state\.binding\.search === 'server' \? 'external' : props\.searchMode/);
  assert.match(read(d+'SchemaDropdownOptionsControls.tsx'),/suggestionSearch=\{!props\.renderDropdownContent/);
});
test('all five management adapters reuse registered grids, module forms and existing CRUD mutations',()=>{
  const registry=read(src+'app/providers/AppOptionActions.tsx');
  for(const [module,entity] of [['countries','Country'],['states','State'],['cities','City'],['departments','Department'],['roles','Role']]){
    assert.match(registry,new RegExp(`register\\('manage\\.${entity.toLowerCase()}', \\{ kind: 'manage', manageDomain: 'entity'`));
    const adapter=read(`${src}modules/${module}/popups/${entity}ManagePopup.tsx`);
    for(const token of [`${entity}DetailForm`,`useAdd${entity}Mutation`,`useSave${entity}Mutation`,`useDelete${entity}Mutation`,'EntityManagementPopup','APPLICATION_GRID_IDS']) assert.ok(adapter.includes(token),token);
  }
  const manager=read(a+'EntityManagementPopup.tsx');
  for(const token of ['useBsEntityCreate','useBsEntityDetails','BsFormProvider','useDataCapabilities','confirmApp','onDataChanged','definition.parent','managementActions']) assert.ok(manager.includes(token),token);
  assert.match(read(src+'modules/roles/popups/RoleManagePopup.tsx'),/useUserManagementWriteAccess/);
  assert.match(read(src+'modules/states/config/state.schema.ts'),/ManageActionKey: 'manage.country'/);
  assert.match(read(src+'modules/cities/config/city.schema.ts'),/ManageActionKey: 'manage.state'/);
});
test('AppChoices management retains manager, provider CRUD and usage, single presentation dispatch',()=>{
  const provider=read(c+'AppChoicesProvider.tsx');
  for(const x of ['saveAppChoice','deleteAppChoice','refreshGroup','watchGroupUsage','referenceStatus','optionsForGroup','choiceLabelsForGroup']) assert.ok(provider.includes(x),x);
  const manager=read(src+'app/layout/overlays/AppChoiceManager.tsx');
  for(const x of ['BsChoiceManagerDialog','view.edit','view.toggle','view.remove','view.select','watchGroupUsage','groupChoices']) assert.ok(manager.includes(x),x);
  const popup=read(src+'app/layout/overlays/AppChoiceActionPopup.tsx');
  for(const x of ['saveAppChoice','deleteAppChoice','notify.success(','dataChanged','onDataChanged','groupId','commonOptionsForGroup','refreshGroup']) assert.ok(popup.includes(x),x);
  assert.match(read(c+'AppChoiceManageButton.tsx'),/actions\.open\(binding\.actionKey, 'manage'/);
  assert.doesNotMatch(read(src+'app/layout/overlays/AppOverlays.tsx'),/AppChoiceManager/);
});
test('retired standard lookup definitions, old choice presentation, flags and production fixture absent',()=>{
  for(const file of walk(path.join(root,src)).filter(p=>/\.(tsx?|json)$/.test(p))){
    const text=fs.readFileSync(file,'utf8');
    assert.doesNotMatch(text,/\b(?:ManageChoiceRequest|managedGroup|setManagedGroup|manageChoices|closeChoices|selectChoice|choiceGroupBeingManaged|lookupActionsEnabled|choiceActionsEnabled|DepartmentOptionPilot|employeeLookupDefinitions|userRoleLookupDefinitions)\b|VITE_OPTIONS_V6_TEST_/,file);
  }
  assert.equal(fs.existsSync(path.join(root,d+'activation.ts')),false);
  assert.match(read(src+'app/providers/AppProviders.tsx'),/BsEntityLookupProvider definitions=\{emptyLookupDefinitions\}/);
  assert.match(read(src+'modules/employee/search/employeeSearchForm2.config.ts'),/SourceKey: 'Department', ActionKey: 'lookup.department'/);
  assert.match(read(d+'SchemaDropdownOptionsControls.tsx'),/props\.onLookupClick \?\? \(binding\.actionKey/);
  assert.match(read(d+'SchemaDropdownOptionsControls.tsx'),/props\.inlineQuerySource \?\?/);
  assert.ok(fs.existsSync(path.join(root,'client/tests/browser-fixtures/DropdownOptionsSchemaFixture.tsx')));
});
