const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const app = 'client/src/framework/dropdowns/dropdownOptions/';
const bs = 'client/packages/my-bs-controls/src/components/controls/basecontrol/';
const api = 'server/ptsOffice.Api/Modules/DropdownOptions/';

test('canonical name: one always-available authenticated controller, no old route or enable switch', () => {
    const controller = read(api + 'Controllers/DropdownOptionsController.cs');
    assert.match(controller, /\[Route\("api\/dropdown-options"\)\]/);
    assert.doesNotMatch(controller, /\[Route\("api\/options"\)\]/);
    assert.equal((controller.match(/\[HttpPost\("query"\)\]/g) || []).length, 1);
    assert.doesNotMatch(controller, /environment\.IsDevelopment\(\)/);
    assert.doesNotMatch(controller, /DropdownOptions:Enabled|OptionSourceV6|IConfiguration|GetValue/);
    assert.equal(Object.hasOwn(JSON.parse(read('server/ptsOffice.Api/appsettings.json')), 'DropdownOptions'), false);
    assert.match(read('server/ptsOffice.Api/Program.cs'), /Modules\.DropdownOptions\.IDropdownOptionsRepository, ptsOffice\.Api\.Modules\.DropdownOptions\.DropdownOptionsRepository/);
    assert.equal(fs.existsSync(path.join(root, 'server/ptsOffice.Api/Modules/Options')), false);
});

test('canonical API route retains notification and session policy', () => {
    const gate = read('server/ptsOffice.Api/Modules/Notifications/Services/NotificationApplicationGate.cs');
    assert.match(gate, /"\/api\/dropdown-options\/query"/);
    assert.doesNotMatch(gate, /"\/api\/options\/query"/);
    assert.match(read(app + 'DropdownOptionsProvider.tsx'), /apiRequest<OptionBatchResult>\('\/dropdown-options\/query'/);
});

test('canonical SP is installed once before final inventory, no new options schema', () => {
    const combined = read('database/Utilities/Combined_Setup.sql');
    assert.equal((combined.match(/CREATE OR ALTER PROCEDURE dbo\.USP_AppDropdownOptions_Get\b/g) || []).length, 1);
    assert.equal((combined.match(/CREATE OR ALTER PROCEDURE dbo\.SP_AppOptions_Get\b/g) || []).length, 0);
    assert.ok(combined.indexOf('CREATE OR ALTER PROCEDURE dbo.USP_AppDropdownOptions_Get') < combined.indexOf("Missing object: USP_AppDropdownOptions_Get"));
    assert.match(read(api + 'Data/DropdownOptionsRepository.cs'), /"dbo\.USP_AppDropdownOptions_Get"/);
    assert.doesNotMatch(combined, /CREATE TABLE (?:dbo\.)?AppOptionSource/i);
});

test('explicit custom inline Lookup provider wins; picker override and existing actions retained', () => {
    const adapter = read(app + 'SchemaDropdownOptionsControls.tsx');
    assert.match(adapter, /const central = !props\.inlineQuerySource;/);
    assert.match(adapter, /inlineQuerySource=\{props\.inlineQuerySource \?\? \(central \? inlineSource : undefined\)\}/);
    assert.match(adapter, /pickerFilters=\{props\.pickerFilters \?\? \{ \.\.\.binding\.filters, \.\.\.props\.filters \}\}/);
    assert.match(adapter, /onLookupClick=\{props\.onLookupClick \?\?/);
    const leaf = read(bs + 'BsEntityLookupControl/BsEntityLookupControl.tsx');
    assert.match(leaf, /useBsLookupPage\(pickerSource, pickerClientItems/);
    assert.match(leaf, /const pageItems = pickerSource \? queryPage\.result\.items/);
    assert.doesNotMatch(leaf, /renderDropdownContent/);
});

test('explicit ComboBox suggestion source bypasses schema routing; custom content does not request normal lists', () => {
    const combo = read(bs + 'BsComboboxControl/BsComboboxControl.tsx');
    assert.match(combo, /props\.options === undefined && !props\.suggestionSearch/);
    const adapter = read(app + 'SchemaDropdownOptionsControls.tsx');
    assert.match(adapter, /const active = !customContent && visible/);
    assert.match(adapter, /!props\.renderDropdownContent && state\.binding\.search === 'server'/);
    assert.match(adapter, /props\.options !== undefined \|\| props\.suggestionSearch/);
});

test('whole custom content uses the existing popup, never the default rows or Lookup action host', () => {
    const dropdown = read(bs + 'BsDropdownControl/BsDropdownControl.tsx');
    const combo = read(bs + 'BsComboboxControl/BsComboboxControl.tsx');
    assert.match(dropdown, /const menu = customContent \? <BsCustomOptionContent/);
    assert.match(combo, /popupOpen && customContent && <FloatingPortal>/);
    assert.match(combo, /popupOpen && !customContent && typeof document/);
    for (const source of [dropdown, combo]) {
        assert.match(source, /renderDropdownContent\?:/);
        assert.match(source, /useBsOptionPopup\(/);
        assert.match(source, /liveSession\.current === customSession/);
        assert.doesNotMatch(source, /import .*GridLookupPopup|import .*OptionActionHost|import .*DropdownOptionsProvider/);
    }
});

test('custom completion is gated by mounted session, eligibility and one-shot completion', () => {
    const content = read(bs + 'BsOptionTable/BsCustomOptionContent.tsx');
    assert.match(content, /!mounted\.current \|\| finished\.current \|\| !isCurrent\(\)/);
    assert.match(content, /finished\.current = true;\s*action\(\)/);
    assert.match(content, /if \(isSelectable\(item\)\) complete/);
    assert.match(content, /mounted\.current = false/);
});

test('seven obsolete public legacy actions retired, internal source test gate removed', () => {
    for (const [module, controller, action] of [
        ['Departments','DepartmentsController','Options'], ['Skills','SkillsController','Options'],
        ['Countries','CountriesController','Options'], ['States','StatesController','Options'],
        ['Cities','CitiesController','Options'], ['Employees','EmployeesController','Catalog'],
        ['PhoneNumbers','PhoneNumbersController','EmployeeOptions'],
    ]) assert.doesNotMatch(read(`server/ptsOffice.Api/Modules/${module}/Controllers/${controller}.cs`), new RegExp(`\\b${action}\\(`));
    assert.equal(fs.existsSync(path.join(root, app + 'activation.ts')), false);
});
