const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.resolve(path.dirname(compiler), '../lib/typescript.js'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-v2-metadata-'));
try {
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', '--outDir', dir, 'src/model/databaseMetadata.ts', 'src/model/metadataChanges.ts'], {stdio:'inherit'});
  const {validateMetadataCatalog,isIncludedInForm}=require(path.join(dir,'model/databaseMetadata.js'));
  const {getColumnChanges}=require(path.join(dir,'model/metadataChanges.js'));
  const table = {tableId:1}; const col={tableId:1,columnId:10,choiceGroupId:null,fieldName:'name',controlType:'TXT'};
  validateMetadataCatalog([table],[col]);
  assert.throws(()=>validateMetadataCatalog([table,table],[col]));
  assert.throws(()=>validateMetadataCatalog([table],[col,col]));
  assert.throws(()=>validateMetadataCatalog([table],[{...col,tableId:2}]));
  assert.throws(()=>validateMetadataCatalog([table],[{...col,choiceGroup:'legacy'}]));
  assert.throws(()=>validateMetadataCatalog([table],[{...col,choiceGroupId:0}]));
  assert.equal(isIncludedInForm(col),true);
  assert.equal(isIncludedInForm({...col,includedInForm:false}),false);
  assert.deepEqual(getColumnChanges([col],[col]),[]);
  assert.equal(getColumnChanges([col],[{...col,columnHeader:'Name'}])[0].original,col);
  console.log('PASS: catalog identity, choice identity, form inheritance, change snapshots.');
  const walk = d => fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(path.join(d,x.name)):[path.join(d,x.name)]);
  const files=walk('src').filter(x=>/\.tsx?$/.test(x));
  for(const file of files){
    const raw=fs.readFileSync(file,'utf8');
    const ast=ts.createSourceFile(file,raw,ts.ScriptTarget.Latest,true);
    assert.equal(ast.parseDiagnostics.length,0,file+' syntax');
    for(const statement of ast.statements){
      if(!(ts.isImportDeclaration(statement)||ts.isExportDeclaration(statement)))continue;
      const spec=statement.moduleSpecifier?.text;
      if(!spec?.startsWith('.'))continue;
      const dest=path.resolve(path.dirname(file),spec);
      assert.ok(['','.ts','.tsx','.js','/index.ts','/index.tsx'].some(s=>fs.existsSync(dest+s)),file+' unresolved '+spec);
    }
  }
  const page=fs.readFileSync('src/App.tsx','utf8');
  assert.match(page,/defaultRoute = '\/app-tables'/);
  assert.doesNotMatch(page,/WorkspaceSession|FreshModelPreviewDialog|generationApi/);
  const metadata=fs.readFileSync('src/metadata/MetadataPages.tsx','utf8');
  assert.match(metadata,/\.\.\.current,\s*tables:/);
  assert.match(fs.readFileSync('src/services/draftService.ts','utf8'),/smartoffice-cg-draft-v2/);
  console.log(`PASS: ${files.length} TypeScript/TSX source parse and relative-import closure; direct metadata entry, independent draft and catalog retention. Not a full dependency typecheck.`);
} finally {fs.rmSync(dir,{recursive:true,force:true});}
