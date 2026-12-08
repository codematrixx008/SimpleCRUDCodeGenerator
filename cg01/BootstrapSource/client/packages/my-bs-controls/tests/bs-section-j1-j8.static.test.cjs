const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../src/components/controls/customcomponent/BsSections');
const get=(name)=>fs.readFileSync(path.join(root,name),'utf8');
const shell=get('BsSectionShell.tsx'), grid=get('BsSectionGrid.tsx'), action=get('BsSectionActionController.ts'), index=get('index.ts');
const toolbar=get('../BsEnterpriseDataGrid/toolbar/BsGridToolbar.tsx');
const ownerAdapter=fs.readFileSync(path.resolve(__dirname,'../../../src/framework/gridById/useOwnerSectionGrid.tsx'),'utf8');
const tests=[
 ['J1 headerless expanded',()=>assert.match(shell,/expanded = hideHeader \|\| !collapsible/)],
 ['J2 shared action resolver',()=>assert.match(action,/resolveBsSectionAction/)],
 ['J2 deny permission by default',()=>assert.match(action,/policy\.permitted === true/)],
 ['J3 explicit accessible label',()=>assert.match(shell,/accessibleLabel/)],
 ['J3 status in headerless panel',()=>assert.match(shell,/hideHeader && status/)],
 ['J4 headerless does not mutate collapse state',()=>assert.match(shell,/if \(hideHeader \|\| !collapsible/)],
 ['J5 header inside outside none',()=>['header','inside','outside','none'].forEach(x=>assert.match(shell,new RegExp("'"+x+"'")))],
 ['J5 missing outside host warning',()=>assert.match(shell,/Toolbar host unavailable/)],
 ['J6 reusable action contract exported',()=>assert.match(index,/BsSectionActionController/)],
 ['J6 grid permissions and action state',()=>{assert.match(grid,/actionPermissions/);assert.match(grid,/actionState/)}],
 ['Section toolbar and row actions honor resolved permissions',()=>{
  for(const key of ['add','edit','delete']){
   assert.ok(ownerAdapter.includes(`view.actionState.${key}.visible`));
   assert.ok(toolbar.includes(`sectionMutationVisibility.${key} !== false`));
  }
  assert.ok(ownerAdapter.includes('view.actionState.edit.enabled ? view.onEdit : undefined'));
  assert.ok(ownerAdapter.includes('view.actionState.delete.enabled ? view.onDelete : undefined'));
 }],
 ['J7 no implicit placement',()=>assert.match(shell,/toolbarPlacement = 'header'/)],
 ['J8 CRUD paths preserved',()=>['crud.commit','confirmDelete','openEditor','inlineEdit','renderGrid(view)'].forEach(x=>assert.ok(grid.includes(x)))],
];
let failures=0;
for(const [name,fn] of tests){try{fn();console.log('PASS',name)}catch(e){failures++;console.error('FAIL',name,e.message)}}
// TypeScript parser check (does not require application npm dependencies).
try {
 const ts=require('typescript');
 for(const name of ['BsSectionShell.tsx','BsSectionGrid.tsx','BsSectionActionController.ts']){
  const file=ts.createSourceFile(name,get(name),ts.ScriptTarget.Latest,true,name.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  assert.equal(file.parseDiagnostics.length,0,`${name} parse diagnostics: ${file.parseDiagnostics.map(d=>d.messageText).join(', ')}`);
  console.log('PASS TypeScript syntax',name);
 }
}catch(e){failures++;console.error('FAIL syntax',e.message)}
console.log(`${tests.length+3-failures}/${tests.length+3} static checks passed`);
process.exitCode=failures?1:0;
// Behavioral policy tests without React runtime: transpile the pure TS policy module.
try {
 const ts=require('typescript');
 const vm=require('node:vm');
 const js=ts.transpileModule(action,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const sandbox={exports:{}};vm.runInNewContext(js,sandbox);
 const resolve=sandbox.exports.resolveBsSectionAction;
 (async()=>{
  let calls=0;
  for(const state of [{permitted:false},{permitted:true,disabled:true},{permitted:true,busy:true},{permitted:true,visible:false}]){
   const a=resolve({id:'add',...state,execute:()=>{calls++}});
   assert.equal(await a.invoke(),false);
  }
  assert.equal(calls,0);
  const enabled=resolve({id:'add',permitted:true,execute:()=>{calls++}});
  assert.equal(await enabled.invoke(),true);assert.equal(calls,1);
  const contextual=resolve({id:'edit',permitted:true});
  assert.equal(await contextual.invoke(),false);
  console.log('PASS permission/disabled/busy/hidden/custom invocation behavior (6 cases)');
 })().catch(e=>{console.error('FAIL behavior',e);process.exitCode=1});
}catch(e){console.error('FAIL policy behavioral test',e);process.exitCode=1}
