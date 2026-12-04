const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-v2-catalog-'));
try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', '--outDir', out, 'src/model/databaseMetadata.ts'], {stdio:'inherit'});
  const { validateMetadataCatalog, toDesignerSchema } = require(path.join(out, 'model/databaseMetadata.js'));
  const { Columns } = JSON.parse(fs.readFileSync('tests/fixtures/dec01-department/department.snapshot.json','utf8'));
  const columns = Columns.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key[0].toLowerCase()+key.slice(1),value])));
  const table = {tableId:8380, tableName:'Department', primaryKeyColumnId:83801};
  validateMetadataCatalog([table], columns);
  assert.equal(toDesignerSchema(table, columns).tables[0].columns.length,7);
  assert.throws(()=>validateMetadataCatalog([table,table],columns),/table identity/);
  assert.throws(()=>validateMetadataCatalog([table,{...table,tableId:8381}],[...columns,{...columns[0],tableId:8381}]),/column identity/);
  assert.throws(()=>validateMetadataCatalog([table],[...columns,{...columns[0],columnId:99999,tableId:99999}]),/column identity/);
  assert.throws(()=>validateMetadataCatalog([{...table,tableId:0}],[]),/table identity/);
  assert.throws(()=>validateMetadataCatalog([table],[{...columns[0],columnId:-1}]),/column identity/);
  assert.throws(()=>toDesignerSchema(table,columns.filter(c=>c.columnId!==83801)),/primary key/);
  console.log('PASS compiled catalog: valid latest Department, duplicate table, cross-table duplicate ColumnId, orphan, invalid IDs and missing primary key.');
} finally {fs.rmSync(out,{recursive:true,force:true});}
