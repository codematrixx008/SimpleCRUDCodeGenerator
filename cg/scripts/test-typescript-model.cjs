// Offline contract oracle: does not execute C# or Scriban. --native checks actual native harness outputs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const native = process.argv.includes('--native');
const archive = path.join('baseline',fs.readdirSync('baseline').find(x=>x.endsWith('.zip')));
const contracts = JSON.parse(fs.readFileSync('Server/Templates/SmartOffice/typescript-model-targets.json','utf8'));
const read = p => JSON.parse(fs.readFileSync(p,'utf8'));
const normalize = x => x.replace(/\r\n/g,'\n').trimEnd()+'\n';
const cases = read('tests/fixtures/reference-pair/cases.json');
const output = fs.mkdtempSync(path.join(os.tmpdir(),'model-check-'));
function oracle(contract,snapshot) {
  const columns = snapshot.Columns.filter(c=>c.TableId===contract.tableId);
  const expected = [...contract.formFields,...contract.entityFields];
  assert.deepEqual(columns.map(c=>c.ColumnId).sort(),expected.map(c=>c.columnId).sort());
  const fields = items => items.map(f=>{
    const c=columns.find(c=>c.ColumnId===f.columnId);
    assert.equal(c.ColumnName,f.physicalName); assert.equal(c.DataType,f.dataType);
    if(c.FieldName)assert.equal(c.FieldName,f.fieldName);
    const type={text:'string',integer:'number',boolean:'boolean',datetime:'string'}[c.DataType];
    assert(type); return `  ${f.fieldName}: ${type}${f.nullable?' | null':''};`;
  });
  const n=contract.moduleName, form=fields(contract.formFields), entity=fields(contract.entityFields);
  if(contract.hasRowVersion)entity.push('  rowVersion: string;');
  const defaults=contract.formFields.map(f=>`${f.fieldName}: ${{emptyString:"''",true:'true',null:'null'}[f.defaultKind]}`).join(', ');
  return `export interface ${n}FormValues {\n${form.join('\n')}\n}\n\nexport interface ${n}Entity extends ${n}FormValues {\n${entity.join('\n')}\n}\n\nexport type ${n}CreateRequest = ${n}FormValues;\nexport type ${n}PatchRequest = Partial<${n}FormValues>${contract.hasRowVersion?' & { rowVersion: string }':''};\n\nexport function empty${n}(): ${n}FormValues {\n  return { ${defaults} };\n}\n`;
}
try {
  for(const contract of contracts){
    const key=contract.relativePath.split('/')[3], name=contract.moduleName;
    const filename=path.basename(contract.relativePath);
    const baseline=normalize(execFileSync('unzip',['-p',archive,'BTS_Office_Employee/'+contract.relativePath],{encoding:'utf8'}));
    const fixture=read(`tests/fixtures/form-tsx/${key}.json`);
    const code=oracle(contract,fixture);
    assert.equal(code,baseline,`${name} exact baseline model parity`);
    const changedUi=structuredClone(fixture);
    changedUi.Document.AppLayoutMappings=changedUi.Document.AppLayoutMappings.filter(p=>p.LayoutType!=='Control');
    changedUi.Columns.forEach(c=>{c.IsRequired=!c.IsRequired;c.IncludedInForm=false;});
    assert.equal(oracle(contract,changedUi),code,`${name} UI membership and requiredness independent`);
    const variants=cases.filter(c=>c.key===key||c.key.startsWith(key+'-'));
    for(const variant of variants){
      const snapshot=read(`tests/fixtures/reference-pair/${variant.key===key?'two-page-committed':variant.key}.json`);
      assert.equal(oracle(contract,snapshot),code,`${variant.key} independent of layout`);
      if(native)assert.equal(normalize(fs.readFileSync(`generated/native-typescript-model/${variant.key}/${filename}`,'utf8')),baseline,`native ${variant.key}`);
    }
    const dest=`generated/reference-pair/${key}/${filename}`;
    if(!native){fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,code);}
    fs.writeFileSync(path.join(output,filename),code);
    console.log(`PASS ${name}: exact baseline model parity; ${variants.length} layouts; ${contract.formFields.length} form fields`);
  }
  fs.writeFileSync(path.join(output,'consumer.ts'),`import { emptyCountry, type CountryEntity, type CountryPatchRequest, type CountryCreateRequest } from './CountryModel';
import { emptyDepartment, type DepartmentEntity, type DepartmentPatchRequest, type DepartmentCreateRequest } from './DepartmentModel';
const c: CountryCreateRequest = emptyCountry();
const d: DepartmentCreateRequest = emptyDepartment();
const ce: CountryEntity = {...c, id: 1};
const de: DepartmentEntity = {...d, id: 1, createdUtc: '2026-01-01T00:00:00Z', rowVersion: 'AAAA'};
const cp: CountryPatchRequest = {name: ce.name};
const dp: DepartmentPatchRequest = {rowVersion: de.rowVersion, cityName: null};
// @ts-expect-error PATCH token mandatory
const missingToken: DepartmentPatchRequest = {name: 'IT'};
// @ts-expect-error Country has no concurrency token
const extraToken: CountryPatchRequest = {rowVersion: 'AAAA'};
// @ts-expect-error required string is not nullable
const bad: DepartmentCreateRequest = {...d, code: null};
// @ts-expect-error server fields not accepted by create
const badCreate: DepartmentCreateRequest = {...d, createdUtc: 'x'};
`);
  execFileSync(process.execPath,[compiler,'--strict','--noEmit','--target','ES2022','--module','commonjs',path.join(output,'consumer.ts')],{stdio:'inherit'});
  console.log('PASS strict TypeScript compilation and positive/negative consumer contracts');
  const resolver=fs.readFileSync('Server/Compatibility/Generation/Resolvers/TypeScriptModelResolver.cs','utf8');
  assert(resolver.includes('expectedIds.SetEquals')&&resolver.includes('STALE_REVISION')&&resolver.includes('MODEL_METADATA_MISMATCH'));
  assert(!resolver.includes('schemaResolver.Resolve')&&!resolver.includes('PositionIndex'));
  assert(fs.readFileSync('Server/Compatibility/Repositories/FormSchemaReadRepository.cs','utf8').includes('WHERE c.TableId = @TableId'));
  assert(fs.readFileSync('Server/Compatibility/Generation/Renderers/TypeScriptModelRenderer.cs','utf8').includes('engine.Render("react.typescript-model"'));
  assert(fs.readFileSync('Server/CodeGeneration/Api/GenerationController.cs','utf8').includes('typescript-model/preview'));
  assert(fs.readFileSync('src/api/generationApi.ts','utf8').includes('typescript-model/preview'));
  assert(fs.readFileSync('src/App.tsx','utf8').includes('generateProject: openProjectGeneration'));
  assert(fs.readFileSync('Server/CodeGeneration/Engine/TemplateCatalog.cs','utf8').includes('new("R03", "React/Model.sbn"'));
  console.log('PASS static guards: committed full-table read, independent model contract, shared renderer, API/UI wiring');
} finally {fs.rmSync(output,{recursive:true,force:true});}
