// Independent offline semantic oracle. NOT the Scriban runtime or a production renderer.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.join(path.dirname(compiler), '../lib/typescript.js'));
const dir='tests/fixtures/generation';
const targets=JSON.parse(fs.readFileSync('Server/Templates/SmartOffice/targets.json'));
const read=(file)=>JSON.parse(fs.readFileSync(file,'utf8'));
const parse=(text)=>ts.createSourceFile('schema.ts',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
const propName=n=>n.text;
function value(n){
  if(ts.isStringLiteral(n))return n.text;
  if(ts.isNumericLiteral(n))return Number(n.text);
  if(n.kind===ts.SyntaxKind.TrueKeyword)return true;
  if(n.kind===ts.SyntaxKind.FalseKeyword)return false;
  if(n.kind===ts.SyntaxKind.NullKeyword)return null;
  if(ts.isArrayLiteralExpression(n))return n.elements.map(value);
  if(ts.isObjectLiteralExpression(n))return Object.fromEntries(n.properties.map(p=>{assert(ts.isPropertyAssignment(p));return[propName(p.name),value(p.initializer)];}));
  throw Error('Non-literal expression '+n.getText());
}
function vars(source){return source.statements.filter(ts.isVariableStatement).flatMap(s=>s.declarationList.declarations);}
const direct='ColumnHeader LabelKey ControlType ValueKind IsRequired Length Precision IsReadOnly IsHidden IncludedInForm SourceKey ChoiceGroup ChoiceValueMode ActionKey Placeholder PlaceholderKey HelpText HelpTextKey IsDisabled Clearable Searchable Creatable OptionLoadingMode OptionSearchMode'.split(' ');
const output='generated/reference-fixtures';fs.mkdirSync(output,{recursive:true});
for(const t of targets.filter(t=>!t.region)){
  const module=t.relativePath.split('/')[3]; const fixture=read(`${dir}/${module}.json`); const order=read(`${dir}/${module}.order.json`);
  const columns=new Map(fixture.Columns.map(c=>[c.ColumnId,c]));
  const fields=fixture.Document.AppLayoutMappings.filter(x=>x.LayoutType==='Control').sort((a,b)=>a.PositionIndex-b.PositionIndex).map(x=>{
    const c=columns.get(x.ColumnID);const o={ColumnName:c.FieldName,TableId:c.TableId,ColumnId:c.ColumnId,PhysicalColumnName:c.ColumnName};
    for(const k of direct)if(c[k]!=null)o[k]=c[k];
    for(const k of ['Min','Max','Step'])if(c[k]!=null)o[k]=Number(c[k]);
    for(const k of ['Options','OptionColumns','OptionDependsOn','Format'])if(c[k+'Json']!=null)o[k]=JSON.parse(c[k+'Json']);
    if(c.ControlSettingsJson)Object.assign(o,JSON.parse(c.ControlSettingsJson));
    if(c.ValidationSettingsJson)Object.assign(o,JSON.parse(c.ValidationSettingsJson));
    return o;
  });
  assert.deepEqual(fields.map(f=>f.ColumnName),order);
  const orig=parse(fs.readFileSync(`${dir}/${module}.reference.ts`,'utf8'));
  const actual=vars(orig).find(v=>v.name.getText()===t.schemaExport);
  const expected=value(actual.initializer);
  const sort=a=>a.slice().sort((a,b)=>a.ColumnId-b.ColumnId);
  assert.deepEqual(sort(fields),sort(expected),module);
  const adapters=fixture.Columns.filter(c=>c.ValueAdapterKey && order.includes(c.FieldName));
  let imports="import { schemaToFieldDefinitions, type SchemaFormFieldInput"+(adapters.length?', type BsFormFieldAdapters, bsNullableNumericOptionAdapter':'')+" } from 'my-bs-controls/forms';\n";
  if(t.preservedPattern){const r=t.preservedPattern;const originalRule=vars(orig).find(v=>v.name.getText()===t.fieldsExport).initializer.getText();assert(originalRule.includes(`/${r.pattern}/${r.flags}`)&&originalRule.includes(r.message));imports="import { rule } from 'my-bs-controls';\n"+imports;}
  imports+=`import type { ${t.modelType} } from '${t.modelImport}';`;
  const fieldText=fields.map(f=>'  {\n'+Object.entries(f).map(([k,v])=>`    ${k}: ${JSON.stringify(v)},`).join('\n')+'\n  },').join('\n');
  const rule=t.preservedPattern?`, { ${t.preservedPattern.fieldName}: [rule('pattern', { pattern: ${JSON.stringify(t.preservedPattern.pattern)}, flags: ${JSON.stringify(t.preservedPattern.flags)} }, ${JSON.stringify(t.preservedPattern.message)})] }`:'';
  const adapterText=adapters.length?`\n\nexport const ${t.adaptersExport}: BsFormFieldAdapters<${t.modelType}> = {\n${adapters.map(c=>`  ${c.FieldName}: bsNullableNumericOptionAdapter,`).join('\n')}\n};`:'';
  if(adapters.length){const a=vars(orig).find(v=>v.name.getText()===t.adaptersExport);assert.deepEqual(a.initializer.properties.map(p=>p.name.getText()).sort(),adapters.map(c=>c.FieldName).sort());}
  const content=`${imports}\n\nexport const ${t.schemaExport}: readonly SchemaFormFieldInput<${t.modelType}>[] = [\n${fieldText}\n];\n\nexport const ${t.fieldsExport} =\n  schemaToFieldDefinitions<${t.modelType}>(${t.schemaExport}${rule});${adapterText}\n`;
  const syntax=ts.transpileModule(content,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});assert.equal(syntax.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  fs.writeFileSync(`${output}/${path.basename(t.relativePath)}`,content);
  if(process.argv.includes('--native')){
    const native=fs.readFileSync(`generated/native/${path.basename(t.relativePath)}`,'utf8');
    const nativeAst=parse(native);assert.equal(nativeAst.parseDiagnostics.length,0);
    const nativeFields=value(vars(nativeAst).find(v=>v.name.getText()===t.schemaExport).initializer);
    assert.deepEqual(nativeFields,fields,`${module} native field objects/order`);
    const companion=vars(nativeAst).find(v=>v.name.getText()===t.fieldsExport).initializer;
    assert(ts.isCallExpression(companion));assert.equal(companion.expression.getText(),'schemaToFieldDefinitions');assert.equal(companion.arguments[0].getText(),t.schemaExport);
    if(t.preservedPattern){const cfg=companion.arguments[1];const call=cfg.properties[0].initializer.elements[0];assert.equal(call.expression.getText(),'rule');assert.equal(value(call.arguments[0]),'pattern');assert.deepEqual(value(call.arguments[1]),{pattern:t.preservedPattern.pattern,flags:t.preservedPattern.flags});assert.equal(value(call.arguments[2]),t.preservedPattern.message);}
    if(adapters.length){const nativeAdapter=vars(nativeAst).find(v=>v.name.getText()===t.adaptersExport);assert.deepEqual(nativeAdapter.initializer.properties.map(p=>p.name.getText()).sort(),adapters.map(c=>c.FieldName).sort());}
    console.log(`PASS native semantic comparison: ${module}`);
  }

  console.log(`PASS offline oracle: ${module}, ${fields.length} fields, source field-object parity, actual JSX order, TS syntax${adapters.length?', adapter key parity':''}${rule?', authored regex preservation':''}`);
}
const inventory=[];
for(const src of read(`${dir}/inventory-sources.json`)){
  for(const v of vars(parse(src.source))){
    if(!v.type?.getText().includes('SchemaFormFieldInput')||!v.initializer||!ts.isArrayLiteralExpression(v.initializer))continue;
    const name=v.name.getText(), target=targets.find(t=>t.relativePath===src.path&&t.schemaExport===name);
    const properties=new Set(); for(const e of v.initializer.elements)if(ts.isObjectLiteralExpression(e))for(const p of e.properties)if(ts.isPropertyAssignment(p))properties.add(p.name.getText());
    inventory.push({path:src.path,declaration:name,fieldCount:v.initializer.elements.length,properties:[...properties].sort(),classification:target?'Reviewed generation contract; native runtime pending':'Protected: specialized/mixed/authored or unreviewed contract'});
  }
}
assert.equal(inventory.length,17);fs.writeFileSync('docs/PHASE09_SCHEMA_INVENTORY.json',JSON.stringify(inventory,null,2)+'\n');console.log(`PASS inventory: 17 declarations across 16 schema files; ${targets.length} reviewed, ${17-targets.length} protected.`);
