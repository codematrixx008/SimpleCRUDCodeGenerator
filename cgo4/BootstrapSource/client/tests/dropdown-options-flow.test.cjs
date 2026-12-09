const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const app = 'client/src/framework/dropdowns/dropdownOptions/';
const api = 'server/ptsOffice.Api/Modules/DropdownOptions/';
const bs = 'client/packages/my-bs-controls/src/components/controls/basecontrol/';
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
const out = fs.mkdtempSync(path.join(tmpdir(), 'dropdown-flow-'));
after(() => fs.rmSync(out, { recursive: true, force: true }));
execFileSync('tsc', ['--strict', '--noUnusedLocals', '--noUnusedParameters', '--target', 'es2022', '--module', 'commonjs', '--outDir', out, ...['contracts.ts', 'schemaBinding.ts'].map(p => path.join(root, app, p))], { stdio: 'inherit' });
const { OPTION_SOURCES, sourceStoredValues, sourceStoredValue, sourceParentPolicy, isSourceOptionItem } = require(path.join(out, 'contracts.js'));
const { readOptionBinding } = require(path.join(out, 'schemaBinding.js'));
const policy = read(api + 'Infrastructure/DropdownOptionsHttpRequestReader.cs');
const sp = read('database/StoredProcedures/USP_AppDropdownOptions_Get.sql');
const tables = walk(path.join(root, 'database/Tables')).map(p => fs.readFileSync(p, 'utf8'));

test('all 12 frontend source keys, C# policy and SQL dispatch align exactly', () => {
    const server = [...policy.matchAll(/\["(\w+)"\] = \((null|"\w+"), (true|false), (true|false)\)/g)];
    const sql = [...sp.matchAll(/(?:IF|ELSE IF) @source (?:= N'(\w+)'|IN \(([^)]+)\))/g)].flatMap(m => m[1] ? [m[1]] : [...m[2].matchAll(/N'(\w+)'/g)].map(x => x[1]));
    assert.deepEqual(server.map(m => m[1]).sort(), [...OPTION_SOURCES].sort());
    assert.deepEqual(sql.sort(), [...OPTION_SOURCES].sort());
    for (const [, key, parent, required, stringValue] of server) {
        assert.deepEqual(sourceParentPolicy(key), parent === 'null' ? undefined : { key: JSON.parse(parent), required: required === 'true' });
        assert.equal(typeof sourceStoredValue(key, '7'), stringValue === 'true' ? 'string' : 'number');
    }
});

test('source projection, search, resolve, physical column names and scalar types are consistent', () => {
    const required = {
        Department: ['Id','Name','Code','CityName','IsActive'], Country: ['Id','Name','IsoCode','IsActive'], Skill: ['Id','Name','Code','IsActive'],
        State: ['Id','Name','Code','CountryId','IsActive'], City: ['Id','Name','Code','StateId','IsActive'],
        Currency: ['Id','DisplayName','IsoCode','IsActive'], TimeZoneCatalog: ['Id','DisplayName','IanaId','IsActive'],
        Employee: ['EmployeeId','FullName','EmployeeCode','IsActive'], Roles: ['Id','Name','Code','Description','IsActive'],
    };
    for (const [table, columns] of Object.entries(required)) {
        const ddl = tables.find(s => new RegExp(`CREATE TABLE dbo\\.${table}\\s*\\(`, 'i').test(s));
        assert.ok(ddl, `Missing physical table ${table}`);
        for (const col of columns) assert.match(ddl, new RegExp(`^\\s*${col}\\s+`, 'im'), `${table}.${col}`);
    }
    const branches = [...sp.matchAll(/(?:IF|ELSE IF) @source [^\n]+\n\s+SELECT @items = \(([\s\S]*?)FOR JSON PATH\);/g)];
    assert.equal(branches.length, 10);
    for (const [, body] of branches) {
        assert.match(body, /TOP \(@limit\+1\)/);
        assert.match(body, /AS \[id\]/); assert.match(body, /AS \[value\]/); assert.match(body, /AS \[displayText\]/);
        assert.match(body, /@mode <> N'search'/); assert.match(body, /@mode <> N'resolve'/);
        assert.match(body, /ORDER BY [\w]+, (Id|EmployeeId)/);
    }
    assert.match(sp, /CONVERT\(nvarchar\(64\),EmployeeId\) AS \[value\]/);
    assert.match(sp, /CountryId AS \[cells\.countryId\]/);
    assert.match(sp, /StateId AS \[cells\.stateId\]/);
    assert.match(sp, /IsoCode AS \[cells\.code\]/);
    assert.match(sp, /IanaId AS \[cells\.code\]/);
    assert.doesNotMatch(sp, /\b(?:sp_executesql|EXECUTE\s*\()/i);
});

test('typed selected-value arrays deduplicate without losing PhoneOwner string identity', () => {
    assert.deepEqual(sourceStoredValues('Department', [3,'2',3,null,0,'bad']), [3,2]);
    assert.deepEqual(sourceStoredValues('PhoneOwner', [3,'2','3',null]), ['3','2']);
    assert.deepEqual(sourceStoredValues('State', undefined), []);
    assert.equal(isSourceOptionItem({id:7,value:7,displayText:'State',cells:{countryId:3}}, {sourceKey:'StateByCountry', mode:'resolve', filters:{countryId:2}, selectedValues:[7]}), false);
    assert.equal(isSourceOptionItem({id:7,value:'7',displayText:'Phone'}, {sourceKey:'PhoneOwner',mode:'resolve',selectedValues:['7']}), true);
});

test('all actual authored entity fields have a registered source, valid parent and form binding', () => {
    const files = walk(path.join(root, 'client/src/modules')).filter(p => /\.tsx?$/.test(p));
    const bindings = [];
    // Inspect each authored object literal, not text spanning unrelated fields.
    let ts;
    try { ts = require('typescript'); }
    catch { ts = require(path.join(execFileSync('npm', ['root', '-g'], {encoding:'utf8'}).trim(), 'typescript')); }
    for (const file of files) {
        const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
        const visit = node => {
            if (ts.isObjectLiteralExpression(node)) {
                const props = new Map(node.properties.filter(ts.isPropertyAssignment).map(p => [p.name.getText(source), p.initializer]));
                const field = props.get('ColumnName'); const key = props.get('SourceKey');
                if (field && key && ts.isStringLiteral(field) && ts.isStringLiteral(key)) {
                    assert.ok(OPTION_SOURCES.includes(key.text), `${file}: ${key.text}`);
                    const type = props.get('ControlType');
                    const depends = props.get('OptionDependsOn');
                    const dependencies = depends && ts.isObjectLiteralExpression(depends) ? Object.fromEntries(depends.properties.filter(ts.isPropertyAssignment).map(p => [p.name.getText(source), p.initializer.text])) : undefined;
                    const schema = { ColumnName: field.text, SourceKey: key.text, ControlType: type?.text, OptionDependsOn: dependencies, OptionLoadingMode: props.get('OptionLoadingMode')?.text, OptionSearchMode: props.get('OptionSearchMode')?.text };
                    assert.equal(readOptionBinding(schema, {}).kind, 'entity');
                    bindings.push(`${path.basename(file)}:${field.text}:${key.text}`);
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(source);
    }
    assert.equal(bindings.length, 12, bindings.join('\n'));
    for (const [key, parent] of [['StateByCountry','countryId'], ['CityByState','stateId']]) {
        const schema = {ColumnName:'childId',ControlType:'LKP',SourceKey:key,OptionDependsOn:{[parent]:parent}};
        assert.equal(readOptionBinding(schema, {}).ready, false);
        assert.deepEqual(readOptionBinding(schema, {[parent]:1}).filters, {[parent]:1});
    }
    const state = read('client/src/modules/states/form/StateDetailForm.tsx');
    const city = read('client/src/modules/cities/form/CityDetailForm.tsx');
    const phone = read('client/src/modules/phoneNumbers/form/PhoneDetailForm.tsx');
    assert.match(state, /<BsDropdownControl fieldName="countryId"/);
    assert.match(city, /<BsDropdownControl fieldName="stateId"/);
    assert.match(phone, /<BsComboboxControl\s+fieldName="employeeId"/);
    assert.match(read('client/src/modules/employee/form/EmployeeDetailForm.tsx'), /useDropdownOptionQuery\(Number\(values\.salaryCurrencyId\) > 0/);
});

test('normal app source has no legacy Options transport or business-module imports in central adapters', () => {
    const files = walk(path.join(root, 'client/src')).filter(p => /\.(ts|tsx|js|mjs)$/.test(p));
    for (const file of files) {
        const text = fs.readFileSync(file,'utf8');
        assert.doesNotMatch(text, /\b(?:useLegacyEmployeeCatalog|loadCountryOptions|loadStateOptions|loadPhoneEmployeeOptions|useGetEmployeeCatalogQuery|isCentralSourceEnabled|optionSourceTestSources)\b/, file);
        assert.doesNotMatch(text, /['"`](?:\/api)?\/(?:countries\/options|states\/options|phones\/employee-options|employees\/catalog\/)/, file);
    }
    assert.doesNotMatch(read(app+'SchemaDropdownOptionsControls.tsx'), /from ['"].*\/modules\//);
    assert.match(read(app+'SchemaDropdownOptionsControls.tsx'), /return <CentralDropdown/);
    assert.match(read(app+'SchemaDropdownOptionsControls.tsx'), /return <CentralCombobox/);
    assert.match(read(app+'selectionBindings.tsx'), /schema\?\.ChoiceGroupId \? <SchemaChoiceDropdown/);
});

test('authentication, CSRF, connectivity, DI, cancellation, SQL and wire response are chained', () => {
    const program = read('server/ptsOffice.Api/Program.cs');
    assert.match(program, /FallbackPolicy = new AuthorizationPolicyBuilder\(AuthSession\.Scheme\)\.RequireAuthenticatedUser\(\)/);
    assert.ok(program.indexOf('app.UseAuthentication()') < program.indexOf('app.UseAuthorization()'));
    assert.ok(program.indexOf('ValidateRequestAsync(context)') < program.indexOf('app.MapControllers()'));
    assert.match(program, /AddScoped<ptsOffice\.Api\.Modules\.DropdownOptions\.IDropdownOptionsRepository, ptsOffice\.Api\.Modules\.DropdownOptions\.DropdownOptionsRepository>/);
    assert.match(program, /AddScoped<ptsOffice\.Api\.Modules\.DropdownOptions\.DropdownOptionsQueryService>/);
    assert.match(read('client/src/framework/userContext/accountSession.ts'), /headers\.set\('X-CSRF-Token'/);
    assert.match(read('client/src/framework/userContext/accountSession.ts'), /apiConnectivityMonitor\.observe/);
    assert.match(read('client/src/framework/data/api/crudApi.ts'), /await accountFetch/);
    const service = read(api+'Services/DropdownOptionsQueryService.cs');
    assert.match(service, /LocalizedAccount\.UserId\(user\)/); assert.match(service, /management\.CanManage\(user\)/);
    assert.match(service, /repository\.QueryAsync\(representative, actorId, canManage, ct\)/);
    assert.match(service, /items\.Take\(q\.Limit\)/);
    assert.match(read(api+'Data/DropdownOptionsRepository.cs'), /timeoutSeconds: 15/);
    assert.match(read(api+'Models/DropdownOptionContracts.cs'), /record OptionItem\(JsonElement Id, JsonElement Value, string DisplayText/);
    assert.match(read(api+'Models/DropdownOptionContracts.cs'), /record OptionBatchResult\(OptionSourceResult\[\] Sources\)/);
});

test('full picker owns actual count; central inline results never fabricate a total or replace picker', () => {
    const adapter = read(app+'SchemaDropdownOptionsControls.tsx');
    assert.match(adapter,/totalCount: result\.items\.length\s*}/);
    assert.doesNotMatch(adapter,/totalCount: result\.items\.length\s*\+/);
    const leaf = read(bs+'BsEntityLookupControl/BsEntityLookupControl.tsx');
    assert.match(leaf,/const dialogPicker = Boolean\(pickerSource\)/);
    assert.match(leaf,/props\.pickerFilters \?\? filters\)\[cascade\.filterName\]/);
    assert.match(leaf,/queryPage\.result\.totalCount/);
    assert.match(leaf,/const querySource = props\.inlineQuerySource \?\? pickerSource/);
});

test('unbounded State legacy catalog uses bounded lazy server search and separate selected hydration', () => {
    const field = read('client/src/modules/cities/config/city.schema.ts');
    assert.match(field, /SourceKey: 'State', ManageActionKey: 'manage.state', OptionLoadingMode: 'lazy', OptionSearchMode: 'server'/);
    assert.equal(readOptionBinding({ColumnName:'stateId',ControlType:'DRP',SourceKey:'State',OptionLoadingMode:'lazy',OptionSearchMode:'server'}, {}).search,'server');
    const adapter = read(app + 'SchemaDropdownOptionsControls.tsx');
    assert.match(adapter, /resolvedOptions=\{state.binding.search === 'server'/);
    const leaf = read(bs + 'BsDropdownControl/BsDropdownControl.tsx');
    assert.match(leaf, /props.resolvedOptions/);
    assert.match(adapter, /Showing a limited set of options/);
});
