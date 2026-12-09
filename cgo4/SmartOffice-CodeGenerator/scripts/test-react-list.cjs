// Offline template substitution for the limited list template; not native Scriban execution.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.join(path.dirname(compiler), '../lib/typescript.js'));
const native = process.argv.includes('--native');
const read = p => fs.readFileSync(p, 'utf8');
const json = p => JSON.parse(read(p));
const archive = path.join('baseline',fs.readdirSync('baseline').find(x=>x.endsWith('.zip')));
const original = p => execFileSync('unzip',['-p',archive,'BTS_Office_Employee/'+p],{encoding:'utf8'}).replace(/\r\n/g,'\n').trimEnd()+'\n';
const contracts = json('Server/Templates/SmartOffice/react-list-targets.json');
const template = read('Server/Templates/SmartOffice/React/Pages/list-page.tsx.sbn');
const gridConstants = original('client/packages/grid-query-core/src/application-grid-ids.mjs');
const sql = original('database/Utilities/Combined_Setup.sql');
function render(c, d) {
  const page = d.AppPages.find(p=>p.PageID===c.pageId);
  assert.equal(page?.PageKey,c.moduleKey); assert.equal(page.PrimaryTableID,c.tableId);
  const root=d.AppLayoutMappings.find(l=>l.PageID===page.PageID && l.LayoutType==='Page');
  const list=d.AppTabs.ChildTabs.find(t=>t.TabID===c.listTabId && t.TabType==='List');
  assert.equal(list?.GridID,c.gridId);
  const placement=d.AppLayoutMappings.find(l=>l.TabID===list.TabID);
  const parent=d.AppLayoutMappings.find(l=>l.LayoutID===placement.ParentLayoutID);
  assert.equal(parent.ParentLayoutID,root.LayoutID);
  assert(d.AppTabs.Tabs.some(t=>t.TabID===parent.TabID));
  assert(d.AppLayoutMappings.some(l=>l.TabID===c.detailTabId && l.ParentLayoutID===parent.LayoutID));
  const grid=d.AppGrids.find(g=>g.GridID===list.GridID);
  assert.equal(grid?.TableID,c.tableId); assert.equal(grid.RowIdColumnId,c.rowIdColumnId); assert.equal(grid.OpenTabId,c.detailTabId);
  const sources=d.AppGridSources.filter(s=>s.GridID===grid.GridID);
  assert.equal(sources.length,1); assert.equal(sources[0].TableID,c.tableId); assert.equal(sources[0].ParentSourceId,null);
  const cols=d.AppGridColumns.filter(v=>v.GridID===grid.GridID); assert(cols.some(v=>v.ColumnID===c.rowIdColumnId));
  const imports = ["import { BsDataGrid } from 'my-bs-controls/enterprise-grid';", "import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';", "import { useListSearchBridge } from '../../../framework/search/topNav';", `import { ${c.idsExport} } from '../ids';`, `import { use${c.moduleName}ListPage } from '../hooks/use${c.moduleName}ListPage';`].join('\n');
  const values={imports,module_name:c.moduleName,ids_export:c.idsExport,grid_key:c.gridKey,detail_key:c.detailKey,config_literal:`{{ mode: 'server-pagination', title: '${c.title}', pageSize: 25, showToolbar: false }}`};
  return template.replace(/\{\{ model\.([a-z_]+) \}\}/g,(_,k)=>{assert(Object.hasOwn(values,k),k);return values[k];}).trimEnd()+'\n';
}
assert.equal(contracts.length,2);
for(const c of contracts){
  const d=json(`tests/fixtures/react-list/${c.moduleKey}.json`).Document;
  assert.match(gridConstants,new RegExp(`\\b${c.gridKey}:\\s*${c.gridId}\\b`));
  assert(sql.includes(`(${c.gridId},${c.tableId},${c.rowIdColumnId},${c.detailTabId},1)`));
  const ids=original(`client/src/modules/${c.moduleKey}/ids.ts`);
  assert.match(ids,new RegExp(`\\b${c.detailKey}:\\s*${c.detailTabId}\\b`));
  assert.match(ids,new RegExp(`\\b${c.gridKey}:\\s*${c.listTabId}\\b`));
  assert(original(`client/src/modules/${c.moduleKey}/hooks/use${c.moduleName}ListPage.ts`).includes(`export function use${c.moduleName}ListPage()`));
  const code=render(c,d), baseline=original(c.relativePath);
  assert.equal(code,baseline,`${c.moduleName} baseline exact parity`);
  const parsed=ts.createSourceFile(c.relativePath,code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  assert.equal(parsed.parseDiagnostics.length,0);
  const changed=structuredClone(d);changed.AppGridColumns.reverse();changed.AppGridColumns.forEach(col=>{col.ColumnHeader='Updated';col.IsHidden=!col.IsHidden;});
  assert.equal(render(c,changed),code,'Runtime grid columns must not affect generated TSX');
  const broken=structuredClone(d);broken.AppTabs.ChildTabs.find(t=>t.TabID===c.listTabId).GridID=1500;
  assert.throws(()=>render(c,broken));
  // Execute reference component using instrumented dependencies (not real target React runtime).
  const calls=[];const page={gridRef:{},gridState:{},onGridStateChange(){},setColumns(){},open(...a){calls.push(['open',...a]);},startAdd(){calls.push(['add']);},deleteRows(...a){calls.push(['delete',...a]);}};
  const search={appliedGridSearch:'test',onClearAppliedFilters(){},mapRemoteQuery(){},onPageAccepted(){},onPageError(){},onSchemaFailure(){}};
  let bridge;const grid=()=>{};
  const deps={'my-bs-controls/enterprise-grid':{BsDataGrid:grid},'../../../../packages/grid-query-core/src/application-grid-ids.mjs':{APPLICATION_GRID_IDS:{[c.gridKey]:c.gridId}},'../../../framework/search/topNav':{useListSearchBridge:fn=>{bridge=fn;return search;}},'../ids':{[c.idsExport]:{[c.detailKey]:c.detailTabId}},[`../hooks/use${c.moduleName}ListPage`]:{[`use${c.moduleName}ListPage`]:()=>page},'react/jsx-runtime':{jsx:(type,props)=>({type,props})}};
  const transpiled=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
  assert.equal(transpiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  const module={exports:{}};new Function('require','module','exports',transpiled.outputText)(name=>{assert(Object.hasOwn(deps,name),name);return deps[name];},module,module.exports);
  const {type,props}=module.exports.default();assert.equal(type,grid);assert.equal(props.mode,'gridId');assert.equal(props.gridId,c.gridId);
  assert.deepEqual(props.config,{mode:'server-pagination',title:c.title,pageSize:25,showToolbar:false});
  for(const [k,v] of Object.entries({gridRef:page.gridRef,gridState:page.gridState,onStateChange:page.onGridStateChange,onColumnsReady:page.setColumns,...search}))assert.equal(props[k],v,k);
  props.onAdd();props.onDelete(['5']);props.onOpenRecord('6',undefined);props.onOpenRecord('7',String(c.detailTabId));bridge('8');
  assert.deepEqual(calls,[['add'],['delete',['5'],true],['open','6',c.detailTabId],['open','7',c.detailTabId],['open','8']]);
  const dest=`generated/reference-pair/${c.moduleKey}/${path.basename(c.relativePath)}`;
  if(native)assert.equal(read(`generated/native-react-list/${c.moduleKey}/${path.basename(c.relativePath)}`).replace(/\r\n/g,'\n').trimEnd()+'\n',baseline);
  else {fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,code);}
  console.log(`PASS ${c.moduleName}: original exact text, registered GridID ${c.gridId}, TSX parsing, mocked callbacks and runtime schema independence`);
}
for(const [file,needle] of [['Server/Compatibility/Generation/Resolvers/ReactListResolver.cs','LIST_REGISTRATION_MISMATCH'],['Server/Compatibility/Generation/Resolvers/ReactListResolver.cs','LIST_GRID_SOURCE'],['Server/Compatibility/Generation/Renderers/ReactListRenderer.cs','engine.Render("react.list-page"'],['Server/CodeGeneration/Api/GenerationController.cs','react-list/preview'],['Server/Program.cs','AddScoped<ReactListGenerationService>'],['src/App.tsx','generateProject: openProjectGeneration'],['Server/CodeGeneration/Engine/TemplateCatalog.cs','new("R06", "React/ListPage.sbn"'],['src/api/generationApi.ts','react-list/preview']])assert(read(file).includes(needle));
assert(!template.includes('columns=')&&!template.includes('schema='));
console.log('PASS source guards: committed GridID contract, shared renderer, API/UI selection, no static schema');
