// Independent offline relocation oracle. It transforms prior verified reference files;
// it does NOT execute C# or Scriban. --native checks the actual native ZIP outputs.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const compiler=process.env.TSC_PATH||require.resolve('typescript/bin/tsc');
const ts=require(path.join(path.dirname(compiler),'../lib/typescript.js'));
const read=p=>fs.readFileSync(p,'utf8'), json=p=>JSON.parse(read(p));
const archive=path.join('baseline',fs.readdirSync('baseline').find(x=>x.endsWith('.zip')));
const conventions=json('Server/Templates/SmartOffice/Configuration/path-conventions.json');
const contracts=json('Server/Templates/SmartOffice/react-list-targets.json');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'smartoffice-plan-'));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const target=path.join(tmp,'BTS_Office_Employee');
const slash=p=>p.split(path.sep).join('/');
const kinds=['TypeScriptModel','FormSchema','FormTsx','ReactList','ReactDetail'];
const entries=contracts.flatMap(c=>kinds.map(kind=>{
 const p=conventions.paths[kind].replace('{Name}',c.moduleName).replace('{name}',c.moduleName[0].toLowerCase()+c.moduleName.slice(1));
 return {id:`${c.moduleKey}.${kind}`,module:c.moduleKey,kind,part:p,original:`client/src/modules/${c.moduleKey}/${p}`,reference:`generated/reference-pair/${c.moduleKey}/${path.posix.basename(p)}`};
}));
function relative(from,to){let p=path.posix.relative(path.posix.dirname(from),to).replace(/\.tsx?$/,'');if(!p.startsWith('.'))p='./'+p;return p;}
function resolve(from,spec){return ts.resolveModuleName(spec,path.join(target,from),{moduleResolution:ts.ModuleResolutionKind.Bundler,allowJs:true},ts.sys).resolvedModule?.resolvedFileName;}
function transform(overrides={},modules={}){
 const destinations=new Map(entries.map(e=>[e.original,overrides[e.id]??`${modules[e.module]??conventions.modulesRoot+'/'+e.module}/${e.part}`]));
 const result=[];
 for(const e of entries){
  const from=destinations.get(e.original), text=read(e.reference), sf=ts.createSourceFile(e.original,text,ts.ScriptTarget.Latest,true,e.original.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);assert.equal(sf.parseDiagnostics.length,0,e.id);
  const edits=[];const deps=[];
  for(const stmt of sf.statements){
   if(!ts.isImportDeclaration(stmt))continue;
   const spec=stmt.moduleSpecifier.text;if(!spec.startsWith('.'))continue;
   const resolved=resolve(e.original,spec);assert(resolved,`${e.original} -> ${spec}`);
   // TypeScript may resolve a runtime .mjs import to its declaration .d.mts; retain the actual runtime file.
   const original=spec.endsWith('.mjs')?path.posix.normalize(path.posix.join(path.posix.dirname(e.original),spec)):slash(path.relative(target,resolved));
   assert(fs.existsSync(path.join(target,original)),original);
   const to=destinations.get(original)??original;
   let next=relative(from,to);
   if(spec.endsWith('/topNav')&&original.endsWith('/index.ts'))next=next.replace(/\/index$/,'');
   deps.push({specifier:next,target:to});
   if(spec!==next)edits.push({start:stmt.moduleSpecifier.getStart(sf),end:stmt.moduleSpecifier.getEnd(),value:JSON.stringify(next)});
  }
  let content=text;for(const edit of edits.reverse())content=content.slice(0,edit.start)+edit.value+content.slice(edit.end);
  const parsed=ts.createSourceFile(from,content,ts.ScriptTarget.Latest,true,from.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);assert.equal(parsed.parseDiagnostics.length,0);
  result.push({id:e.id,originalPath:e.original,relativePath:from,content,contentHash:sha(content),dependencies:deps});
 }
 assert.equal(new Set(result.map(x=>x.relativePath.toLowerCase())).size,10);
 return result;
}
function writeReference(out,items){
 fs.mkdirSync(out,{recursive:true});
 for(const x of items){const file=path.join(out,x.relativePath);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,x.content);}
 fs.writeFileSync(path.join(out,'generation-manifest.json'),JSON.stringify({verification:'Offline reference transformation only; native C# + Scriban not executed',baselineHash:sha(fs.readFileSync(archive)),artifacts:items.map(({content,...item})=>item)},null,2)+'\n');
}
function inspectZip(name){
 const zip=path.join('generated/native-project-planner',name+'.zip');const list=execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trim().split('\n');
 assert(list.includes('generation-manifest.json'));
 return {list,read:p=>execFileSync('unzip',['-p',zip,p],{encoding:'utf8'})};
}
function compareSemantics(a,b,filename){
 const sf=text=>ts.createSourceFile(filename,text,ts.ScriptTarget.Latest,true,filename.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 const sa=sf(a),sb=sf(b);assert.equal(sa.parseDiagnostics.length,0);assert.equal(sb.parseDiagnostics.length,0);
 const imports=s=>s.statements.filter(ts.isImportDeclaration).flatMap(i=>{const c=i.importClause;if(!c)return[[i.moduleSpecifier.text,'side-effect']];const r=[];if(c.name)r.push([i.moduleSpecifier.text,c.name.text,c.isTypeOnly?'type':'value','default']);if(c.namedBindings&&ts.isNamedImports(c.namedBindings))for(const e of c.namedBindings.elements)r.push([i.moduleSpecifier.text,e.name.text,c.isTypeOnly||e.isTypeOnly?'type':'value',e.propertyName?.text??e.name.text]);return r;}).map(JSON.stringify).sort();
 assert.deepEqual(imports(sa),imports(sb),filename+' import semantics');
 // Native field/geometry parity is verified by the separate existing schema and form suites.
}
try{
 execFileSync('unzip',['-q',archive,'-d',tmp]);
 const base=transform();assert.deepEqual(transform(),base,'Deterministic offline output');
 for(const e of entries)assert.equal(base.find(x=>x.id===e.id).content,read(e.reference));
 const modelMove={'departments.TypeScriptModel':'client/src/modules/departments/types/DepartmentTypes.ts','departments.ReactDetail':'client/src/modules/departments/pages/detail/DepartmentDetail.tsx'};
 const moved=transform(modelMove,{countries:'client/src/modules/masters/countries'});
 const find=id=>moved.find(x=>x.id===id);
 assert(find('departments.FormSchema').content.includes('../types/DepartmentTypes'));
 assert(find('departments.ReactDetail').content.includes('../../types/DepartmentTypes'));
 assert(find('departments.ReactDetail').content.includes('../../form/DepartmentDetailForm'));
 assert(find('countries.ReactList').content.includes('../../../../../packages/grid-query-core/src/application-grid-ids.mjs'));
 assert(find('countries.ReactList').content.includes('../../../countries/hooks/useCountryListPage'));
 assert.equal(relative('client/src/modules/inventory/form/InventoryForm.tsx','client/src/modules/inventoryGroups/lookups/group.ts'),'../../inventoryGroups/lookups/group');
 const audit=json('docs/PHASE13A_BASELINE_SYMBOL_AUDIT.json');
 for(const e of entries)assert(audit.targetArtifacts.some(a=>a.path===e.original&&a.parseErrors===0));
 for(const m of contracts){const e=entries.find(e=>e.id===m.moduleKey+'.TypeScriptModel');const consumers=audit.impact.find(x=>x.path===e.original).consumers;assert.equal(consumers.length,6);assert.equal(consumers.filter(c=>!entries.some(e=>e.original===c)).length,4);}
 if(process.argv.includes('--native')){
  for(const [name,items] of [['default',base],['relocated',moved]]){const zip=inspectZip(name);assert.equal(zip.list.length,11);for(const item of items){assert(zip.list.includes(item.relativePath));compareSemantics(zip.read(item.relativePath),item.content,item.relativePath);}}
 }else{
  writeReference('generated/SmartOffice',base);writeReference('generated/relocation-reference',moved);
 }
 console.log('PASS offline: 10 target-structured reference artifacts, deterministic output, moved model + consumer + module imports, mjs preservation, cross-module path, authored impact inventory.'+(process.argv.includes('--native')?' Native ZIP import semantics also checked.':' Native engine NOT executed.'));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
