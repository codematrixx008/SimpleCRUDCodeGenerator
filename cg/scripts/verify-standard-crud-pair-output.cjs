// SCR-B02: inspect actual output files, not template substitutions. Historical mode
// is explicitly separate and cannot satisfy current native generation acceptance.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
function loadTypeScript() {
    if (process.env.TSC_PATH) return require(path.resolve(path.dirname(fs.realpathSync(process.env.TSC_PATH)), '../lib/typescript.js'));
    try { return require('typescript'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
    const globalRoot = cp.execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['root','-g'], {encoding:'utf8', shell:process.platform === 'win32'}).trim();
    return require(path.join(globalRoot,'typescript'));
}
const ts = loadTypeScript();
const [mode, outputArg, targetArg, includeState] = process.argv.slice(2);
assert(includeState === undefined || includeState === "--include-state", "Unknown option");
const modules = includeState ? ["departments","countries","states"] : ["departments","countries"];
assert(['--historical','--native'].includes(mode) && outputArg && targetArg,
    'Usage: node scripts/verify-standard-crud-pair-output.cjs --historical|--native <pair-output-root> <read-only-target> [--include-state]');
const historical = mode === '--historical';
const output = path.resolve(outputArg), target = path.resolve(targetArg);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const readJson = p => JSON.parse(fs.readFileSync(p,'utf8'));
const catalog = fs.readFileSync(path.join(root,'Server/CodeGeneration/Engine/TemplateCatalog.cs'),'utf8');
const definitions = [...catalog.matchAll(/new\("([BR]\d{2})", "([^"\n]+)", "([^"\n]+)"\)/g)];
assert.equal(definitions.length,23);
const templateTokens = new Set(definitions.flatMap(([,id,file,out]) => [...(fs.readFileSync(path.join(root,"Server/Templates/StandardCrud",file),"utf8")+out).matchAll(/{{\s*(\w+)\s*}}/g)].map(m=>m[1])));
const paths = new Set();
const summary = [];
for (const name of modules) {
    const dir = path.join(output,name), stage = historical ? path.join(dir,'generated') : dir;
    const report = readJson(path.join(dir,historical ? 'comparison.json' : 'generation-review.json'));
    const fixture = readJson(path.join(root,'tests/fixtures/ar02-reverse',name+'.json'));
    const page = fixture.Layout.Document.AppPages[0], entity = fixture.Table.TableName;
    const key = page.PageKey, tokens = {entity_name:entity,entity_key:entity[0].toLowerCase()+entity.slice(1),module_key:key,server_module_namespace:key[0].toUpperCase()+key.slice(1)};
    const expected = new Map(definitions.map(([,id,,out])=>[id,out.replace(/{{\s*(\w+)\s*}}/g,(_,k)=>{assert(k in tokens);return tokens[k];})]));
    assert.equal(report.PageId,page.PageID);
    assert.equal(report.ModuleKey,key);
    const rows = report.Files.filter(r=>expected.has(r.TemplateId));
    assert.equal(rows.length,23);
    assert.equal(new Set(rows.map(r=>r.TemplateId)).size,23);
    let tsFiles = 0, csFiles = 0, relativeImports = 0;
    const exists = p => fs.existsSync(p) && fs.statSync(p).isFile();
    const candidates = p => [p,...['.ts','.tsx','.mts','.js','.jsx','.mjs','.json','.css','.d.ts','.d.mts'].map(e=>p+e),...['index.ts','index.tsx','index.js'].map(e=>path.join(p,e)),...(p.endsWith('.js')?[p.slice(0,-3)+'.ts',p.slice(0,-3)+'.tsx']:[])];
    for(const row of rows){
        const rel = row.RelativePath;
        assert.equal(rel,expected.get(row.TemplateId));
        assert(!paths.has(rel),'duplicate pilot output: '+rel); paths.add(rel);
        const file = path.join(stage,rel), bytes = fs.readFileSync(file), text = bytes.toString('utf8');
        if(historical) assert.equal(hash(bytes),row.GeneratedSha256,rel+' historical output hash');
        else assert.equal(hash(bytes),row.StagedSha256,rel+' staged bytes');
        assert(text.trim(),rel+' empty');
        assert(![...text.matchAll(/{{\s*(\w+)\s*}}/g)].some(m=>templateTokens.has(m[1])),rel+' unresolved declared template token');
        if(/\.tsx?$/.test(rel)){
            tsFiles++;
            const result = ts.transpileModule(text,{fileName:rel,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});
            const errors=(result.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error);
            assert.equal(errors.length,0,rel+': '+errors.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join('; '));
            for(const i of ts.preProcessFile(text,true,true).importedFiles){
                if(!i.fileName.startsWith('.')) continue;
                relativeImports++;
                const candidate=path.posix.normalize(path.posix.join(path.posix.dirname(rel),i.fileName));
                assert(!candidate.startsWith('../') && !path.isAbsolute(candidate),rel+' import escapes staging root');
                const fromStage=candidates(path.join(stage,candidate)).some(exists);
                // Do not silently satisfy a missing generated module file using an old target copy.
                const own=candidate.startsWith(`client/src/modules/${key}/`);
                assert(fromStage || (!own && candidates(path.join(target,candidate)).some(exists)),rel+' missing relative dependency '+i.fileName);
            }
        } else if(rel.endsWith('.cs')) csFiles++;
    }
    assert.equal(tsFiles,14); assert.equal(csFiles,9);
    const actual=report.ActualFields ?? report.GeneratedFormFields;
    const declared=report.ExpectedFields ?? report.ExpectedFormFields;
    assert.deepEqual(actual,declared,'metadata form order');
    const form=fs.readFileSync(path.join(stage,expected.get('R05')),'utf8');
    assert.deepEqual([...form.matchAll(/fieldName=\{\"([^\"]+)\"\}/g)].map(m=>m[1]),declared,'form file order');
    // Check the lookup wiring and SQL policy emitted from actual fixture metadata.
    // These are generated-source checks, not application behavior tests.
    const artifact = id => fs.readFileSync(path.join(stage,expected.get(id)), 'utf8');
    const schema = artifact('R04'), hook = artifact('R09'), detail = artifact('R07'), repo = artifact('B05'), service = artifact('B07');
    const policyColumns = fixture.Layout.Columns.filter(c => c.ValidationSettingsJson && JSON.parse(c.ValidationSettingsJson).WritePolicy?.Parent);
    for (const c of policyColumns) {
        const p = JSON.parse(c.ValidationSettingsJson).WritePolicy.Parent;
        const parent = fixture.RegisteredTables.find(t=>t.Table.TableId===p.TableId);
        assert(parent, 'missing registered parent');
        const schemaRow = schema.split('\n').map(s=>s.trim()).filter(s=>s.startsWith('{"ColumnName":')).map(s=>JSON.parse(s.replace(/,$/,''))).find(s=>s.ColumnId===c.ColumnId);
        assert(schemaRow && schemaRow.ColumnName===c.FieldName && schemaRow.SourceKey===c.SourceKey && schemaRow.ControlType===c.ControlType, 'lookup schema binding');
        for(const k of ['OptionLoadingMode','OptionSearchMode']) assert.equal(schemaRow[k],c[k]);
        assert.equal(schemaRow.ManageActionKey,JSON.parse(c.ControlSettingsJson).ManageActionKey);
        assert(schema.includes(`${c.FieldName}: numericOptionAdapter`));
        const adapters = entity.toUpperCase()+'_FIELD_ADAPTERS';
        assert(hook.includes('fieldAdapters: '+adapters) && detail.includes('fieldAdapters={'+adapters+'}'),'edit and create adapter wiring');
        assert(form.includes(`fieldName={${JSON.stringify(c.FieldName)}}`) && form.includes('disabled={disabled || lockParent}'));
        assert(repo.includes('[dbo].['+parent.Table.TableName+']') && repo.includes('ParentId=values.'+c.ColumnName));
        assert(service.includes('ValidateReferencesAsync(values,null,token)') && service.includes('ValidateReferencesAsync(values,current,token)'));
        for(const scope of fixture.Layout.Columns.filter(x=>x.ValidationSettingsJson && JSON.parse(x.ValidationSettingsJson).WritePolicy?.UniqueScopeColumnIds)) {
            const ids=JSON.parse(scope.ValidationSettingsJson).WritePolicy.UniqueScopeColumnIds;
            for(const id of [scope.ColumnId,...ids]) {
                const col=fixture.Layout.Columns.find(x=>x.ColumnId===id);
                assert(col && repo.includes(`[${col.ColumnName}]=@v${id}`), 'scope parameter');
            }
        }
        console.log(`PASS ${name}: metadata-derived lookup schema, adapters, parent and scoped uniqueness source wiring`);
    }
    if(!historical){
        const sql = report.Files.filter(r=>r.TemplateId==='SQL01');
        assert.equal(sql.length,1,'SQL01 required');
        for(const row of report.Files) {
            const staged = path.resolve(stage,row.RelativePath);
            assert(staged.startsWith(stage+path.sep) && exists(staged),row.RelativePath+' missing or unsafe staged file');
            assert.equal(hash(fs.readFileSync(staged)),row.StagedSha256,row.RelativePath+' staged bytes');
        }
        assert(!report.RegistrationDecisions.some(d=>['Blocked','Conflict'].includes(d.Status)),'registration blocker; review without Apply');
    }
    summary.push({module:name,artifacts:rows.length,tsSyntax:tsFiles,csInventory:csFiles,relativeImports,fields:actual});
}
assert.equal(paths.size,23*modules.length);
console.log(JSON.stringify({mode:historical?'HISTORICAL EVIDENCE ONLY':'NATIVE STAGED OUTPUT REVIEW',modules:summary,limitations:'No C# compilation, TypeScript semantic type-check, external package resolution, live SQL or Apply in this script.'},null,2));
