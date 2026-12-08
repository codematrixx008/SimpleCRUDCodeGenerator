// Dependency-free model and actual editor-event probes. No live React DOM or SQL Server.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.resolve(path.dirname(compiler), '../lib/typescript.js'));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-sql-column-'));
try {
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', '--outDir', out, 'src/metadata/columnOptions.ts', 'src/model/validationRules.ts', 'src/model/metadataChanges.ts'], {stdio:'inherit'});
  const props = require(path.join(out, 'model/sqlColumnProperties.js'));
  const {emptyColumn} = require(path.join(out, 'metadata/columnOptions.js'));
  const {upgradeColumnDraft} = require(path.join(out, 'model/validationRules.js'));
  const {getColumnChanges} = require(path.join(out, 'model/metadataChanges.js'));
  const row = {...emptyColumn(1234), columnId:12341, columnName:'Example', isRequired:true};
  assert.equal(props.sqlColumnKeys.length, 8);
  for (const key of props.sqlColumnKeys) assert.equal(row[key], null);
  const explicit = {...row, sqlDataType:'nvarchar', sqlIsNullable:false, sqlIsIdentity:false, sqlIsComputed:false, sqlIsRowVersion:false, sqlDefaultExpression:"(N'')", sqlComputedExpression:null, sqlScale:0};
  const legacy = {...row}; for(const key of props.sqlColumnKeys) delete legacy[key];
  const hydrated = upgradeColumnDraft({original:[legacy],value:[{...legacy,columnHeader:'Edited'}]}, [explicit]);
  for (const key of props.sqlColumnKeys) assert.equal(hydrated.original[0][key], explicit[key]);
  assert.equal(hydrated.value[0].columnHeader, 'Edited');
  const restored = upgradeColumnDraft({original:[explicit],value:[{...explicit,sqlIsNullable:true,sqlDefaultExpression:null}]}, [explicit]);
  assert.equal(restored.value[0].sqlIsNullable,true);
  assert.equal(restored.value[0].sqlDefaultExpression,null);
  assert.equal(restored.value[0].isRequired,true);
  const changes = getColumnChanges(restored.original,restored.value);
  assert.equal(changes.length,1);
  assert.equal(JSON.parse(JSON.stringify(changes))[0].value.sqlDefaultExpression,null);
  assert.equal(changes[0].original.sqlIsNullable,false);
  console.log('PASS AppColumns SQL properties: new row, old draft upgrade, explicit false/zero/null, original-vs-value and JSON payload');
  // Transpile and exercise the actual TSX component with a small JSX element recorder.
  // This checks field wiring, not browser behavior, CSS, or full application type checking.
  const source = fs.readFileSync('src/metadata/SqlColumnProperties.tsx','utf8');
  const transpiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,strict:true},reportDiagnostics:true});
  assert.equal(transpiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  const jsx = (type, props) => ({type,props});
  const mod = {exports:{}};
  vm.runInNewContext(transpiled.outputText,{exports:mod.exports,require(name){
    if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};
    if(name==='../model/sqlColumnProperties')return props;
    if(name==='../workspace/WorkspaceControls')return {Field:'Field',Section:'Section'};
    throw Error(name);
  }});
  const patches=[];
  const tree=mod.exports.SqlColumnProperties({column:explicit,onChange:p=>patches.push(JSON.parse(JSON.stringify(p)))});
  assert.equal(tree.props.title,'SQL Properties');
  const children=tree.props.children;
  assert.equal(children.length,9);
  const trigger=(label,value)=>{
    let node=children.find(c=>c.props.label===label).props.children;
    if(typeof node.type==='function')node=node.type(node.props);
    node.props.onChange({target:{value}});
  };
  trigger('SQL Data Type','varchar'); trigger('Allow SQL NULL','yes'); trigger('SQL Identity','no');
  trigger('SQL Default Expression','(0)'); trigger('SQL Computed','yes'); trigger('SQL Computed Expression','[Amount]*2');
  trigger('SQL RowVersion',''); trigger('SQL Scale','0');
  assert.deepEqual(patches,[{sqlDataType:'varchar'},{sqlIsNullable:true},{sqlIsIdentity:false},{sqlDefaultExpression:'(0)'},{sqlIsComputed:true},{sqlComputedExpression:'[Amount]*2'},{sqlIsRowVersion:null},{sqlScale:0}]);
  assert.match(fs.readFileSync('src/metadata/MetadataPages.tsx','utf8'),/<SqlColumnProperties column=\{target\} onChange=\{updateTarget\}/);
  assert.match(fs.readFileSync('src/metadata/MetadataPages.tsx','utf8'),/appColumnsApi\.saveByTableId\(table\.tableId, changes\)/);
  trigger('Audit Role','CreatedByUserId');
  assert.deepEqual(patches.at(-1),{validationSettingsJson:'{"AuditRole":"CreatedByUserId"}'});
  const configured={...explicit,validationSettingsJson:'{"AuditRole":"CreatedByUserId"}'};
  assert.equal(props.auditRoleSettings(configured).value,'CreatedByUserId');
  assert.deepEqual(props.patchAuditRole(configured,''),{validationSettingsJson:null});
  const conflicting={...explicit,validationSettingsJson:'{"WritePolicy":{"Normalize":"trim"}}'};
  assert.equal(props.auditRoleSettings(conflicting).editable,false);
  assert.throws(()=>props.patchAuditRole(conflicting,'CreatedUtc'),/conflicting/);
  assert.throws(()=>props.patchAuditRole(explicit,'UnknownRole'),/conflicting/);
  assert.deepEqual(getColumnChanges([explicit],[{...explicit,...props.patchAuditRole(explicit,'CreatedUtc')}])[0].value.validationSettingsJson,'{"AuditRole":"CreatedUtc"}');
  console.log('PASS actual TSX editor field-event probe, standalone AuditRole and existing Save path (no DOM or HTTP execution)');
} finally { fs.rmSync(out,{recursive:true,force:true}); }
