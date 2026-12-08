const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const sql = require('./fixtures/sql-resource-identities.cjs');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const sources = walk(path.join(root,'src')).filter(p => /\.tsx?$/.test(p));
const source = p => ts.createSourceFile(p, fs.readFileSync(p,'utf8'), ts.ScriptTarget.Latest, true, p.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
function visit(node, fn) { fn(node); ts.forEachChild(node, child => visit(child, fn)); }
const attrs = (node, name) => node.attributes.properties.find(a => ts.isJsxAttribute(a) && a.name.text === name)?.initializer;
const expr = a => a && ts.isJsxExpression(a) ? a.expression : a;
const lib = 'packages/my-bs-controls/src/page-framework/';
const sorted = values => [...values].sort((a,b)=>a-b);

test('AR03 SQL identities and all registered module/child IDs reconcile without runtime layout metadata', () => {
  const pages=[],tabs=[];
  for (const file of sources.filter(p=>p.endsWith('/module.ts'))) {
    const module=source(file), ids=source(path.join(path.dirname(file),'ids.ts'));
    const map=new Map();
    visit(ids, n=>{if(ts.isPropertyAssignment(n)&&ts.isNumericLiteral(n.initializer)) map.set(n.name.getText(ids), Number(n.initializer.text));});
    const definitions=[];
    visit(module,n=>{if(ts.isObjectLiteralExpression(n)&&n.properties.some(p=>p.name?.getText(module)==='children')&&n.properties.some(p=>p.name?.getText(module)==='id')) definitions.push(n);});
    assert.equal(definitions.length,1,file);
    const definition=definitions[0];
    function resolve(n) { assert.ok(ts.isPropertyAccessExpression(n)&&n.expression.getText(module)==='ID',`${file}: unrecognized ID ${n.getText(module)}`); const id=map.get(n.name.text); assert.ok(id,`${file}: unknown ID ${n.name.text}`); return id; }
    const pageId=resolve(definition.properties.find(p=>p.name?.getText(module)==='id').initializer);
    pages.push(pageId);
    const children=definition.properties.find(p=>p.name?.getText(module)==='children').initializer;
    assert.ok(ts.isArrayLiteralExpression(children));
    const pageLayout=sql.pages.find(p=>p.pageId===pageId).layoutId;
    for (const child of children.elements) {
      const id=resolve(ts.isCallExpression(child) ? child.arguments[0] : child.properties.find(p=>p.name?.getText(module)==='id').initializer);
      tabs.push(id);
      assert.equal(sql.tabs.find(t=>t.tabId===id)?.parentLayoutId,pageLayout,`${file} tab ${id}`);
    }
  }
  assert.deepEqual(sorted(pages),sorted(sql.pages.map(p=>p.pageId)));
  assert.deepEqual(sorted(tabs),sorted(sql.tabs.map(t=>t.tabId)));
});

test('AR03 all 59 sections bind directly to the original SQL section identity, including dynamic and owner branches', () => {
  const expected=new Map(sql.sections.map(s=>[s.sectionName,s.sectionId]));
  const actual=new Set();
  // A few wrapper components have a fixed section key internally, not a caller prop.
  const wrappers=new Map([['PhoneNumbersSection','employee-phone-numbers'],['PostalAddressesSection','postal-addresses'],['EmployeeFilesSection','employee-files'],['AppChoiceGroupChoicesSection','group-choices'],['GroupChoicesHost','group-choices']]);
  function verify(key,id,file) { assert.equal(expected.get(key),id,`${file}: ${key}`);actual.add(id); }
  for(const file of sources){const sf=source(file);visit(sf,n=>{
    if(!ts.isJsxOpeningElement(n)&&!ts.isJsxSelfClosingElement(n))return;
    const id=expr(attrs(n,'appSectionId'));if(!id)return;
    const key=expr(attrs(n,'sectionId'));const tag=n.tagName.getText(sf);
    if(ts.isNumericLiteral(id)){const name=key&&ts.isStringLiteral(key)?key.text:wrappers.get(tag);assert.ok(name,`${file}: missing section key on ${tag}`);verify(name,+id.text,file);}
    else if(ts.isConditionalExpression(id)){assert.ok(key&&ts.isConditionalExpression(key));assert.equal(key.condition.getText(sf),id.condition.getText(sf));for(const [k,v] of [[key.whenTrue,id.whenTrue],[key.whenFalse,id.whenFalse]]){assert.ok(ts.isStringLiteral(k)&&ts.isNumericLiteral(v));verify(k.text,+v.text,file);}}
    else { assert.ok(ts.isIdentifier(id)&&id.text==='appSectionId',`${file}: unknown dynamic appSectionId`); }
  });}
  assert.deepEqual(sorted(actual),sorted(expected.values()));
  // Fixed wrapper contracts and branch parity are independently checked at their actual consumers.
  for(const [file,key] of [['src/modules/phoneNumbers/sections/PhoneNumbersSection.tsx','employee-phone-numbers'],['src/modules/addresses/sections/PostalAddressesSection.tsx','postal-addresses'],['src/modules/employee/sections/EmployeeFilesSection.tsx','employee-files'],['src/modules/appChoicesGroups/sections/AppChoiceGroupChoicesSection.tsx','group-choices']]){
    assert.match(read(file),new RegExp(`sectionId="${key}"[\\s\\S]*?appSectionId=\\{appSectionId\\}`));
  }
  for(const [file,id,count] of [['src/modules/employee/form/EmployeeDetailForm.tsx',100204,2],['src/modules/employee/form/EmployeeDetailForm.tsx',100205,2],['src/modules/employee/sections/EmployeeFileVersionsSection.tsx',100210,2],['src/modules/appChoicesGroups/form/AppChoiceGroupDetailForm.tsx',150202,2]])assert.equal(read(file).split(`appSectionId={${id}}`).length-1,count);
});

test('AR03 no active runtime layout metadata, field placement selectors, or copied permission registry', () => {
  for(const f of sources){const text=fs.readFileSync(f,'utf8');assert.doesNotMatch(text,/getSectionMetadata|applicationLayoutIds|app\/metadata\/applicationMetadata|metadataLayoutIds=|\blayoutId=|\bdata-app-layout-id=/,f);}
  assert.equal(fs.existsSync(path.join(root,'src/app/metadata/applicationMetadata.ts')),false);
  assert.equal(fs.existsSync(path.join(root,'src/app/metadata/applicationMetadata.json')),false);
  assert.equal(fs.existsSync(path.join(root,'src/app/styles/employee-personal-layout.css')),false);
  assert.doesNotMatch(read('src/modules/employee/form/EmployeeDetailForm.css'),/\[data-field=|grid-column:|grid-row:/);
});

function loadComponent(file, deps={}) {
 const js=ts.transpileModule(read(file),{fileName:file,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const module={exports:{}};const jsx=(type,props)=>({type,props});
 new Function('require','module','exports',js)(name=>name==='react/jsx-runtime'?{jsx,jsxs:jsx}:name in deps?deps[name]:assert.fail('unexpected dependency '+name),module,module.exports);
 return module.exports;
}
test('AR03 actual page container emits numeric identity with no metadata map and keeps legacy optional mapping',()=>{
 const {BsPageContainer}=loadComponent(lib+'container/BsPageContainer.tsx',{'react':{useState:x=>[x,()=>{}]},'./BsPageTabs':{BsPageTabs:'tabs'},'./BsPageHost':{BsPageHost:'host'},'./BsPageShell':{BsPageShell:'shell'}});
 for(const {pageId,layoutId} of sql.pages){const tab=sql.tabs.find(t=>t.parentLayoutId===layoutId);const context={parentId:pageId,childId:tab.tabId,componentId:'test'};const rendered=BsPageContainer({context,resolvePage:()=>null});assert.equal(rendered.props.pageId,pageId);assert.equal(rendered.props.children[1].props['data-app-tab-id'],tab.tabId);assert.equal(rendered.props.layoutId,undefined);assert.equal(rendered.props.children[1].props['data-app-layout-id'],undefined);}
 const legacy=BsPageContainer({context:{parentId:1000,childId:1002},resolvePage:()=>null,metadataLayoutIds:{pages:{1000:900001},tabs:{1002:910002}}});assert.equal(legacy.props.layoutId,900001);assert.equal(legacy.props.children[1].props['data-app-layout-id'],910002);
});
test('AR03 actual tab renderer identifies parent/child buttons without legacy mapping and retains selection',()=>{
 const {BsPageTabs}=loadComponent(lib+'container/BsPageTabs.tsx',{'../../localization/BsMessagesProvider':{useBsMessages:()=> (_k,v)=>v},'../../navigation/BsTabStrip':{BsTabStrip:'strip'},'../../navigation/registry':{getVisibleTabs:m=>m,canActivateTab:()=>true,defaultAvailableChild:m=>m.children[0]}});
 for(const p of sql.pages){const children=sql.tabs.filter(t=>t.parentLayoutId===p.layoutId).map(t=>({id:t.tabId,label:'tab'}));const modules=[{id:p.pageId,label:'parent',children}];const base={modules,parentId:p.pageId,childId:children[0].id,onSelect:()=>{}};const parent=BsPageTabs({...base,level:'parent'}).props.children[0].props;assert.equal(parent['data-app-page-id'],p.pageId);assert.equal(parent['aria-selected'],true);const tabs=BsPageTabs({...base,level:'child'}).props.children;assert.deepEqual(tabs.map(t=>t.props['data-app-tab-id']),children.map(c=>c.id));assert.ok(tabs.every(t=>t.props['data-app-layout-id']===undefined));}
});
test('AR03 actual grouped layout renderer supports multiple controls, container stacking and explicit spanning label policy',()=>{
 const {BsPageColumns,BsPageColumn}=loadComponent(lib+'layout/BsPageColumns.tsx',{'./BsPageColumns.css':{}});
 const left=BsPageColumn({span:6,children:['a','b','c']});const right=BsPageColumn({span:6,children:['d','e']});const wide=BsPageColumn({span:12,pairedLabel:true,children:'f'});
 const result=BsPageColumns({layout:'grid',responsive:'container',pairedLabels:true,children:[left,right,wide]});assert.equal(result.props['data-bs-page-responsive'],'container');assert.equal(result.props['data-bs-paired-labels'],true);assert.deepEqual(left.props.children,['a','b','c']);assert.equal(left.props.style['--bs-page-column-base'],6);assert.equal(wide.props['data-bs-paired-label'],true);assert.equal(BsPageColumns({layout:'grid',children:[]}).props['data-bs-page-responsive'],undefined);
});
