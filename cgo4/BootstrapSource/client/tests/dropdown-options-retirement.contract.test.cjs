const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(target) : [target];
});
const server = 'server/ptsOffice.Api/';
const modules = server + 'Modules/';
const chains = [
    ['Departments', 'Department', 'Options', 'OptionsAsync'],
    ['Skills', 'Skill', 'Options', 'OptionsAsync'],
    ['Countries', 'Country', 'Options', 'OptionsAsync'],
    ['States', 'State', 'Options', 'OptionsAsync'],
    ['Cities', 'City', 'Options', 'OptionsAsync'],
    ['Employees', 'Employee', 'Catalog', 'CatalogAsync'],
    ['PhoneNumbers', 'Phone', 'EmployeeOptions', 'EmployeeOptionsAsync'],
];

test('all seven ordinary legacy action, query port and repository chains are absent; CRUD remains', () => {
    for (const [module, entity, action, method] of chains) {
        const controller = read(`${modules}${module}/Controllers/${module}Controller.cs`);
        const port = read(`${modules}${module}/Data/I${entity}Repository.cs`);
        const repository = read(`${modules}${module}/Data/${entity}Repository.cs`);
        assert.doesNotMatch(controller, new RegExp(`\\b${action}\\s*\\(`));
        assert.doesNotMatch(port, new RegExp(`\\b${method}\\s*\\(`));
        assert.doesNotMatch(repository, new RegExp(`\\b${method}\\s*\\(`));
        assert.match(port, /\bGetAsync\s*\(/);
        for (const name of ['GetAsync', 'CreateAsync', 'PatchAsync']) {
            assert.match(repository, new RegExp(`\\b${name}\\s*\\(`));
        }
        assert.match(controller, /\[HttpPost\]/);
        assert.match(controller, /\[HttpPatch\(/);
    }
});

test('obsolete DTOs, shared owner interface, helper, DI and old central flags are absent from production source', () => {
    const removed = /\b(?:(?:Department|Skill|Country|State|City)Options(?:Request|Result|Item|Dto)|IEmployeeOwnerOptions|EmployeeOwnerChoice|CatalogOption|IAppOptionsQueries|CatalogAsync|EmployeeOptionsAsync|OptionSourceV6)\b/;
    const files = walk(path.join(root, server)).filter(p => /\.(cs|json|csproj)$/.test(p));
    for (const file of files) {
        const text = fs.readFileSync(file, 'utf8');
        assert.doesNotMatch(text, removed, file);
        assert.doesNotMatch(text, /DropdownOptions(?::|__)Enabled|"DropdownOptions"\s*:\s*\{\s*"Enabled"/, file);
    }
    const shared = read(server + 'Infrastructure/RelatedRecords/RelatedRecordRepository.cs');
    assert.doesNotMatch(shared, /\bEmployeeOptions\s*\(/);
    for (const name of ['Get', 'Create', 'Patch', 'ValidateOwner']) assert.match(shared, new RegExp(`\\b${name}\\b`));
    assert.equal(fs.existsSync(path.join(root, server + 'Infrastructure/RelatedRecords/IEmployeeOwnerOptions.cs')), false);
    assert.match(read(server + 'Program.cs'), /AddScoped<IRelatedRecordRepository, RelatedRecordRepository>\(\)/);
});

test('normal source has one canonical entity option route and no old retrieval URLs', () => {
    const retired = /["'`](?:\/api)?\/(?:options\/query|(?:departments|skills|countries|states|cities)\/options|employees\/catalog(?:\/|["'`])|phones\/employee-options)/;
    for (const dir of ['client/src', server]) {
        for (const file of walk(path.join(root, dir)).filter(p => /\.(cs|ts|tsx|js|json)$/.test(p))) {
            assert.doesNotMatch(fs.readFileSync(file, 'utf8'), retired, file);
        }
    }
    const controller = read(modules + 'DropdownOptions/Controllers/DropdownOptionsController.cs');
    assert.equal((controller.match(/\[Route\(/g) || []).length, 1);
    assert.match(controller, /\[Route\("api\/dropdown-options"\)\]/);
    assert.doesNotMatch(controller, /IConfiguration|GetValue|\bEnabled\b/);
    assert.match(controller, /\[RequestSizeLimit\(262144\)\]/);
    assert.match(controller, /service\.QueryAsync\(DropdownOptionsHttpRequestReader\.Read\(input\), User, ct\)/);
});

test('independent choice, specialized audience/owner, and full Lookup paths remain available', () => {
    assert.match(read(modules + 'AppChoices/Controllers/AppChoicesController.cs'), /\[HttpGet\("options"\)\]/);
    assert.match(read(modules + 'AppChoices/Data/IAppChoiceRepository.cs'), /OptionsAsync/);
    assert.match(read(modules + 'Notifications/Controllers/NotificationPublishingController.cs'), /\[HttpGet\("options\/\{kind\}"\)\]/);
    assert.match(read(modules + 'EntityTypes/Controllers/EntityTypesController.cs'), /owners\.Options\(User, id, ct\)/);
    assert.match(read('client/src/framework/dropdowns/dropdownOptions/SchemaDropdownOptionsControls.tsx'), /pickerFilters=\{props\.pickerFilters/);
    assert.match(read('client/src/framework/dropdowns/actions/GridLookupPopup.tsx'), /<BsDataGrid/);
    assert.match(read(server + 'Program.cs'), /FallbackPolicy = new AuthorizationPolicyBuilder\(AuthSession\.Scheme\)\.RequireAuthenticatedUser\(\)/);
});
