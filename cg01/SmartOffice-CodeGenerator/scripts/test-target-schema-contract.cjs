// Pure target-library contract check against the original ZIP. Not a full app build,
// React runtime test, SQL test or proof that the native C# renderer ran.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const ts = require(path.join(path.dirname(process.env.TSC_PATH || require.resolve('typescript/bin/tsc')), '../lib/typescript.js'));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'so-target-contract-'));
try {
  const dec01Department = process.argv.includes('--dec01-department');
  const baseline = dec01Department
    ? path.resolve('baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip')
    : path.resolve('baseline', fs.readdirSync('baseline').find(n=>n.endsWith('.zip')));
  const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  execFileSync(python, ['-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); root="BTS_Office_Employee/client/packages/my-bs-controls/src/"; [z.extract(n,sys.argv[2]) for n in z.namelist() if n.startswith(root) and n.endswith((".ts",".tsx"))]', baseline, temp]);
  const lib = path.join(temp,'BTS_Office_Employee/client/packages/my-bs-controls/src');
  const modules = new Map();
  function load(file) {
    if (modules.has(file)) return modules.get(file).exports;
    const m = {exports:{}}; modules.set(file,m);
    const js = ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const localRequire = name => {
      assert(name.startsWith('.'), `Unexpected runtime dependency ${name}`);
      const base=path.resolve(path.dirname(file),name);
      const next=[base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(f=>fs.existsSync(f));
      assert(next, `Missing original runtime module ${name}`);return load(next);
    };
    new Function('require','module','exports',js)(localRequire,m,m.exports);
    return m.exports;
  }
  const {schemaToFieldDefinitions}=load(path.join(lib,'forms/schemaToFieldDefinitions.ts'));
  const {normalizeSchemaFormField}=load(path.join(lib,'forms/normalizeSchemaFormField.ts'));
  const targets=JSON.parse(fs.readFileSync('Server/Templates/SmartOffice/targets.json')).filter(t=>!dec01Department || t.tableId===8380);
  const native=process.argv.includes('--native');
  const parse = text=>ts.createSourceFile('schema.ts',text,ts.ScriptTarget.Latest,true);
  function fields(file,target){
    const sf=parse(fs.readFileSync(file,'utf8'));assert.equal(sf.parseDiagnostics.length,0);
    const decl=sf.statements.filter(ts.isVariableStatement).flatMap(s=>s.declarationList.declarations).find(d=>d.name.getText()===target.schemaExport);
    const region=target.region;
    function read(n,field,key){
      const expr=region?.expressions.find(e=>e.fieldName===field&&e.property===key);
      if(expr){assert.equal(n.getText(),expr.expression);return region.guards.find(g=>g.fieldName===field).properties[key];}
      if(ts.isStringLiteral(n))return n.text;
      if(ts.isNumericLiteral(n))return Number(n.text);
      if(n.kind===ts.SyntaxKind.TrueKeyword)return true;
      if(n.kind===ts.SyntaxKind.FalseKeyword)return false;
      if(n.kind===ts.SyntaxKind.NullKeyword)return null;
      if(ts.isArrayLiteralExpression(n))return n.elements.map(x=>read(x,field,''));
      if(ts.isObjectLiteralExpression(n))return Object.fromEntries(n.properties.map(p=>[p.name.text,read(p.initializer,field,p.name.text)]));
      if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.AsteriskToken)return read(n.left,field,'')*read(n.right,field,'');
      throw Error(`Unreviewed expression ${n.getText()}`);
    }
    return decl.initializer.elements.map(e=>{const field=e.properties.find(p=>p.name.text==='ColumnName').initializer.text;return read(e,field,'');});
  }
  const sorted=(values,key)=>values.slice().sort((a,b)=>String(a[key]).localeCompare(String(b[key])));
  let count=0;
  for(const t of targets){
    const name=path.basename(t.relativePath), module=t.relativePath.split('/')[3];
    const original=dec01Department?'tests/fixtures/dec01-department/department.schema.reference.ts':`tests/fixtures/generation/${t.region?t.schemaExport:module}.reference.ts`;
    const generated=dec01Department?(native?'generated/dec01-native/department.schema.ts':'docs/dec01/evidence/department.schema.offline-oracle.ts'):native?`generated/native/${t.region?t.schemaExport+'/':''}${name}`:`generated/reference-fixtures/${t.region?'regions/'+t.schemaExport+'/':''}${name}`;
    const originalFields=fields(original,t), generatedFields=fields(generated,t);
    assert.deepEqual(sorted(originalFields.map(normalizeSchemaFormField),'ColumnName'), sorted(generatedFields.map(normalizeSchemaFormField),'ColumnName'), t.schemaExport+' normalization parity');
    assert.deepEqual(sorted(schemaToFieldDefinitions(originalFields),'field'),sorted(schemaToFieldDefinitions(generatedFields),'field'),t.schemaExport+' base validation projection parity');
    count+=generatedFields.length;
    console.log(`PASS target pure runtime: ${t.schemaExport} (${generatedFields.length} fields)`);
  }
  console.log(`PASS ${targets.length} declarations, ${count} fields normalized/projected with selected reference my-bs-controls source (base field rules, not full target build).`);
} finally {fs.rmSync(temp,{recursive:true,force:true});}
