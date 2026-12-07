// Static source connectivity only. Native .NET fixture is DeclaredSectionFixtureChecks.cs.
const fs=require('node:fs'), assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const metadata=read('Server/CodeGeneration/Metadata/SectionGridMetadata.cs');
const builder=read('Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs');
const engine=read('Server/CodeGeneration/Engine/ModuleCodeGenerator.cs')+read('Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs');
const token=read('Server/CodeGeneration/TokenBuilders/SectionGridTokenBuilder.cs');
const sql=read('Server/CodeGeneration/Output/CommittedMetadataSql.cs');
for(const s of [metadata,builder,engine,token,sql]) assert.doesNotMatch(s,/AuthoredSectionContract|\.Definition\.Authored|\.Definition\.ContextKey|Authored\{authored/);
assert.match(read('Server/CodeGenerator.Api.csproj'),/Compile Remove="CodeGeneration\/Metadata\/AuthoredSectionContract\.cs"/);
if (!fs.existsSync('Server/CodeGeneration/Metadata/AuthoredSectionContract.cs')) {
  const archived=JSON.parse(read('docs/archived-resources.json'));
  assert.equal(archived.files['Server/CodeGeneration/Metadata/AuthoredSectionContract.cs'], 'bc94d99cc49fb32090e396f38976aa238da5b890da3f60b014a569d762e90ab3');
}
for(const f of ['AuthoredPhoneSection','AuthoredAddressSection','AuthoredPhoneForm','AuthoredAddressForm']) assert.ok(fs.existsSync(`Server/Templates/StandardCrud/React/${f}.sbn`));
assert.match(metadata,/SectionContextBinding\.Read\(settings\)/);assert.match(metadata,/declare the supported numeric context or complete existing dependency contract/);
assert.match(metadata,/contexts\[0\]\.ValueType != "Int32"/);
assert.match(token,/SectionContextBinding\.Render\(bindings\)/);
assert.match(engine,/DeclaredSectionList\.sbn/);assert.match(engine,/DeclaredSectionCrudForm\.sbn/);
assert.match(engine,/Declared numeric context preview only/);assert.match(engine,/Declared section preview only/);
assert.match(sql,/existingSpecialized = grid\.ExecutionMode == "Specialized"/);
const special=sql.slice(sql.indexOf('if (grid.ExecutionMode == "Specialized")'),sql.indexOf('InsertOrVerify("AppGrids", grid,'));
for(const table of ['AppGrids','AppGridSources','AppGridColumns']) assert.match(special,new RegExp(`RequireRow\\("${table}"`));
assert.match(special,/continue;/);assert.doesNotMatch(special,/InsertOrVerify\(/);
assert.match(sql,/PTSOfficeEmployee\.ApplicationMetadata/);assert.match(sql,/1010 and <=1015 or >=1042 and <=1999/);
console.log('PASS static dispatch isolation, declared context routing, preserved technical constants and specialized SQL prerequisites. Native execution not tested.');
