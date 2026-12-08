import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const root=path.resolve(import.meta.dirname,'../..');
const all=[];
function walk(dir){for (const d of fs.readdirSync(dir,{withFileTypes:true})) {const p=path.join(dir,d.name); if(d.isDirectory())walk(p); else if(/\.tsx?$/.test(p))all.push(p);}}
walk(root+'/my-bs-controls/src'); if(fs.existsSync(root+'/../client/BasicCRUD/src'))walk(root+'/../client/BasicCRUD/src');
let importChecks=0;
for(const p of all){
 const content=fs.readFileSync(p,'utf8');
 const output=ts.transpileModule(content,{fileName:p,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX, module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}});
 const diagnostics=(output.diagnostics??[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
 assert.equal(diagnostics.length,0,`TypeScript syntax ${p}: ${diagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' '))}`);
 const ast=ts.createSourceFile(p,content,ts.ScriptTarget.Latest,true,p.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 for (const stmt of ast.statements){if((ts.isImportDeclaration(stmt)||ts.isExportDeclaration(stmt)) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)){
 const spec=stmt.moduleSpecifier.text;
 if(!spec.startsWith('.'))continue;
 const loc=path.resolve(path.dirname(p),spec);
 const options=[loc,loc+'.ts',loc+'.tsx',loc+'.css',path.join(loc,'index.ts'),path.join(loc,'index.tsx')];
 assert.ok(options.some(x=>fs.existsSync(x)),`Broken import/export ${spec} in ${p}`);importChecks++;
 }}
}
async function loadUtil(name){
 const p=`${root}/my-bs-controls/src/components/controls/basecontrol/BsEntityLookupControl/${name}.ts`;
 const out=ts.transpileModule(fs.readFileSync(p,'utf8'),{fileName:p,compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
 return import('data:text/javascript;base64,'+Buffer.from(out).toString('base64'));
}
const u=await loadUtil('lookupUtils');
const availability=await loadUtil('availability');
assert.equal(u.bsLookupFilterKey({stateId:10,typeId:2}),u.bsLookupFilterKey({typeId:2,stateId:10}));
assert.equal(u.bsLookupSelectByString([{id:12,text:'Finance'}],'12'),12);
assert.equal(u.bsLookupSelectByString([{id:'D12',text:'Finance'}],'D12'),'D12');
assert.equal(u.bsLookupSelectByString([],'1'),'');
assert.equal(u.bsLookupSameId(12,'12'),true);
assert.equal(u.bsLookupSameId('', ''),false);
assert.throws(()=>u.bsLookupNormalizeItems([{id:1,text:'a'},{id:'1',text:'b'}]),/duplicate/);
assert.throws(()=>u.bsLookupNormalizeItems([{id:1,text:22}]),/Invalid/);
const def={capabilities:{create:true,edit:true,manage:true},editor:()=>{},managePath:'/department'};
assert.equal(availability.bsLookupActionAvailable('create',def,true),true);
assert.equal(availability.bsLookupActionAvailable('edit',def,true),true);
assert.equal(availability.bsLookupActionAvailable('create',def,false),false);
assert.equal(availability.bsLookupActionAvailable('create',{...def,capabilities:{}},true),false);
assert.equal(availability.bsLookupActionAvailable('manage',{capabilities:{manage:true}},true),false);
assert.equal(availability.bsLookupActionAvailable('manage',def,true),true);
console.log(JSON.stringify({sourceFiles:all.length,relativeImportsChecked:importChecks,lookupUnitAssertions:14,sourceSyntax:'PASS',relativeImports:'PASS',lookupUtilities:'PASS'},null,2));
