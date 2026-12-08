// Independent semantic oracle. Does not execute the C# resolver or Scriban.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.join(path.dirname(compiler), '../lib/typescript.js'));
const fixture = 'tests/fixtures/dec01-department';
const snapshot = JSON.parse(fs.readFileSync(`${fixture}/department.snapshot.json`, 'utf8'));
const { Document: doc, Columns: columns } = snapshot;
const source = fs.readFileSync(`${fixture}/department.schema.reference.ts`, 'utf8');
const target = JSON.parse(fs.readFileSync('Server/Templates/SmartOffice/targets.json', 'utf8')).find(t => t.tableId === 8380);
const form = fs.readFileSync(`${fixture}/DepartmentDetailForm.reference.tsx`, 'utf8');
const children = id => doc.AppLayoutMappings.filter(p => p.ParentLayoutID === id).sort((a,b) => a.PositionIndex-b.PositionIndex || a.LayoutID-b.LayoutID);
const root = doc.AppLayoutMappings.find(p => p.PageID === 1100 && p.LayoutType === 'Page');
const parent = children(root.LayoutID).find(p => doc.AppTabs.Tabs.some(t => t.TabID === p.TabID));
assert(parent, 'Explicit Parent Tab required');
assert.equal(doc.AppTabs.Tabs.find(t => t.TabID === parent.TabID).IsVisible, false);
const detail = children(parent.LayoutID).find(p => p.TabID === 1102);
assert(detail, 'Detail must belong to Parent Tab');
assert(!children(root.LayoutID).some(p => p.TabID === 1102), 'No direct detail');
const section = children(detail.LayoutID).find(p => p.SectionID === 110201);
const fields = children(section.LayoutID).map(control => {
  const column = columns.find(c => c.TableId === 8380 && c.ColumnId === control.ColumnID);
  assert(column && column.FieldName && column.IncludedInForm !== false);
  const field = {ColumnName:column.FieldName,TableId:column.TableId,ColumnId:column.ColumnId,PhysicalColumnName:column.ColumnName};
  for (const key of 'ColumnHeader LabelKey ControlType ValueKind IsRequired Length Precision IsReadOnly IsHidden IncludedInForm SourceKey ChoiceGroup ChoiceValueMode ActionKey Placeholder PlaceholderKey HelpText HelpTextKey IsDisabled Clearable Searchable Creatable OptionLoadingMode OptionSearchMode'.split(' '))
    if(column[key] != null) field[key] = column[key];
  if (column.OptionsJson != null) field.Options = JSON.parse(column.OptionsJson);
  if (column.ValidationSettingsJson != null) Object.assign(field, JSON.parse(column.ValidationSettingsJson));
  return field;
});
assert.deepEqual(fields.map(f => f.ColumnName), Array.from(form.matchAll(/fieldName="([^"]+)"/g), m=>m[1]));
assert.deepEqual(fields.map(f => f.ColumnId), [83803,83802,83804,83807,83805]);
assert(fields.every(f=>target.modelFields.includes(f.ColumnName)));
assert.equal(columns.length,7);
function literal(n) {
  if (ts.isStringLiteral(n)) return n.text;
  if (ts.isNumericLiteral(n)) return Number(n.text);
  if (n.kind===ts.SyntaxKind.TrueKeyword) return true;
  if (n.kind===ts.SyntaxKind.FalseKeyword) return false;
  if (n.kind===ts.SyntaxKind.NullKeyword) return null;
  if (ts.isArrayLiteralExpression(n)) return n.elements.map(literal);
  if (ts.isObjectLiteralExpression(n)) return Object.fromEntries(n.properties.map(p=>{assert(ts.isPropertyAssignment(p));return[p.name.text,literal(p.initializer)];}));
  throw new Error('Nonliteral schema expression: '+n.getText());
}
function schema(text) {
  const ast=ts.createSourceFile('schema.ts',text,ts.ScriptTarget.Latest,true);
  assert.equal(ast.parseDiagnostics.length,0);
  const declarations=ast.statements.filter(ts.isVariableStatement).flatMap(s=>s.declarationList.declarations);
  const fields=declarations.find(d=>d.name.getText()===target.schemaExport);
  const companion=declarations.find(d=>d.name.getText()===target.fieldsExport);
  assert(fields && companion && ts.isCallExpression(companion.initializer));
  assert.equal(companion.initializer.expression.getText(),'schemaToFieldDefinitions');
  assert.equal(companion.initializer.arguments[0].getText(),target.schemaExport);
  return literal(fields.initializer);
}
const sort = xs => xs.slice().sort((a,b)=>a.ColumnId-b.ColumnId);
assert.deepEqual(sort(fields),sort(schema(source)));
assert.deepEqual(fields.find(f=>f.ColumnName==='category').Options.map(o=>o.Value),['operations','support','management']);
assert.equal(fields.find(f=>f.ColumnName==='category').EmptyValue,null);
assert.equal(fields.find(f=>f.ColumnName==='cityName').EmptyValue,null);
const sample = `import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';\nimport type { ${target.modelType} } from '${target.modelImport}';\n\nexport const ${target.schemaExport}: readonly SchemaFormFieldInput<${target.modelType}>[] = [\n${fields.map(f=>'  {\n'+Object.entries(f).map(([k,v])=>`    ${k}: ${JSON.stringify(v)},`).join('\n')+'\n  },').join('\n')}\n];\n\nexport const ${target.fieldsExport} = schemaToFieldDefinitions<${target.modelType}>(${target.schemaExport});\n`;
const result=ts.transpileModule(sample,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
assert.deepEqual(schema(sample),fields);
fs.mkdirSync('docs/dec01/evidence',{recursive:true});
fs.writeFileSync('docs/dec01/evidence/department.schema.offline-oracle.ts',sample);
if (process.argv.includes('--native')) {
  assert.deepEqual(schema(fs.readFileSync('generated/dec01-native/department.schema.ts','utf8')),fields);
  console.log('PASS native output field parity against independent latest-reference oracle');
}
console.log('PASS offline: 7 core metadata rows, 5 controls, 5/5 exact reference field objects, options/null parity, JSX order, companion export, TypeScript syntax');
console.log('NOTE: reference schema array order differs from JSX order; saved layout order remains authoritative. No C# compilation or SQL persistence claimed.');
