// Runs actual Designer model functions used by App.tsx. No SQL or native render.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const dir = 'tests/fixtures/designation-manual-flow';
const out = fs.mkdtempSync(path.join(os.tmpdir(),'designation-designer-'));
try {
  execFileSync('tsc', ['--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,
    'src/model/factory.ts','src/model/designerDocumentSerializer.ts','src/model/designerDocumentDeserializer.ts','src/model/standardModuleCandidates.ts'],{stdio:'inherit'});
  const load = n=>require(path.join(out,'model',n+'.js'));
  const {createDoc,makePage,initializeTabControl}=load('factory');
  const {toDesignerSchema,validateMetadataCatalog}=load('databaseMetadata');
  const {newGridSettings}=load('designerGridSettings');
  const {defaultMenuButtons,ActionId}=load('menuActions');
  const {serializeDesignerDocument:serialize}=load('designerDocumentSerializer');
  const {deserializeDesignerDocument:deserialize}=load('designerDocumentDeserializer');
  const {selectStandardModuleCandidates}=load('standardModuleCandidates');
  const {Table,Columns}=JSON.parse(fs.readFileSync(dir+'/02-appcolumns-additional-metadata.json','utf8'));
  const camel=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k[0].toLowerCase()+k.slice(1),v]));
  const table=camel(Table),cols=Columns.map(camel);
  validateMetadataCatalog([table],cols);
  const schemas=toDesignerSchema(table,cols), doc=createDoc(schemas);
  // Same factory as Designer: Add Page -> select primary table -> add TabControl.
  // Set List/Detail toolbar and grid via existing grid-settings contract.
  const page=initializeTabControl({...makePage('Designations'),rootKind:'Page',purpose:'Main',primaryTableId:Table.TableId,layoutUnits:8,showInMenu:true},schemas,Table.TableId);
  const [list,detail]=page.tabs[0].children;
  list.gridSettings=newGridSettings(schemas.tables[0]);
  for(const c of list.gridSettings.columns){c.IsHidden=c.ColumnID===97001;c.IsLink=c.ColumnID===97003;c.Searchable=[97002,97003,97004].includes(c.ColumnID);}
  list.menuButtons=defaultMenuButtons('List').map(b=>({...b,visible:[ActionId.Add,ActionId.Edit,ActionId.Delete,ActionId.Refresh].includes(b.actionId)}));
  detail.menuButtons=defaultMenuButtons('Detail').map(b=>({...b,visible:[ActionId.Save,ActionId.BackToList].includes(b.actionId)}));
  doc.pages.push(page);
  const draft=serialize(doc);
  assert.equal(draft.SchemaVersion,3);
  assert.equal(draft.AppPages.length,1);assert.equal(draft.AppPages[0].PrimaryTableID,9700);
  assert.equal(draft.AppTabs.Tabs.length,1);assert.equal(draft.AppTabs.ChildTabs.length,2);
  assert.equal(draft.AppSections.length,1);
  assert.deepEqual(draft.AppLayoutMappings.filter(r=>r.LayoutType==='Control').map(r=>r.ColumnID),[97002,97003,97004,97005]);
  assert.equal(draft.AppGrids.length,1);assert.equal(draft.AppGridColumns.length,5);
  assert.equal(draft.AppGrids[0].ExecutionMode,'Standard');
  assert.equal(draft.AppGrids[0].OpenTabId,draft.AppTabs.ChildTabs.find(t=>t.TabType==='Detail').TabID);
  assert.equal(draft.AppGridColumns.find(c=>c.ColumnID===97001).IsHidden,true);
  assert.equal(draft.AppGridColumns.find(c=>c.ColumnID===97003).IsLink,true);
  assert(draft.AppPages[0].PageID<0&&draft.AppGrids[0].GridID<0);
  fs.writeFileSync(dir+'/03-designer-new-page-draft.json',JSON.stringify(draft,null,2)+'\n');
  console.log('PASS actual Designer factory: new Designations Page, parent, List + Detail, 1 section, 4 controls, 5 grid columns.');
  // Offline readback simulation: production IDs must be allocated by the actual server.
  const saved=structuredClone(draft);
  const maps={PageID:new Map([[draft.AppPages[0].PageID,9700]]),TabID:new Map([[draft.AppTabs.Tabs[0].TabID,9700],[draft.AppTabs.ChildTabs[0].TabID,9701],[draft.AppTabs.ChildTabs[1].TabID,9702]]),SectionID:new Map([[draft.AppSections[0].SectionID,970201]]),LayoutID:new Map(draft.AppLayoutMappings.map((r,i)=>[r.LayoutID,970000+i])),GridID:new Map([[draft.AppGrids[0].GridID,1998]]),SourceID:new Map([[draft.AppGridSources[0].SourceID,9700]])};
  const aliases={ParentLayoutID:'LayoutID',OpenTabId:'TabID',ChildTabId:'TabID',ParentSourceId:'SourceID'};
  function remap(v,k){if(Array.isArray(v))return v.map(x=>remap(x,k));if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([a,b])=>[a,remap(b,a)]));return maps[aliases[k]||k]?.get(v)??v;}
  const simulated=remap(saved);simulated.Revisions={'9700':'offline-basic-scaffold-not-db-revision'};
  const reopened=deserialize(simulated,schemas),again=serialize(reopened);
  const geometry=d=>d.AppLayoutMappings.map(r=>[r.LayoutID,r.LayoutType,r.ParentLayoutID,r.PageID,r.TabID,r.SectionID,r.ColumnID,r.PositionIndex,r.RowNo,r.ColumnNo,r.RowSpan,r.ColSpan]);
  assert.deepEqual(geometry(again),geometry(simulated));assert.deepEqual(again.AppGridColumns,simulated.AppGridColumns);assert.deepEqual(again.AppGrids,simulated.AppGrids);assert.deepEqual(again.AppGridSources,simulated.AppGridSources);
  assert.equal(selectStandardModuleCandidates([{...simulated.AppPages[0],LayoutType:'Page'}],[table],['departments','countries','states','cities','skills','employees']).length,1);
  console.log('PASS offline Designer reload: geometry, grid, and new-module discovery; simulated IDs, NOT SQL Save/Reload.');
  fs.writeFileSync(dir+'/04-offline-scaffold-snapshot.json',JSON.stringify({Layout:{Document:simulated,Columns},Table,RegisteredTables:[]},null,2)+'\n');
  const catalog=fs.readFileSync('Server/CodeGeneration/Engine/TemplateCatalog.cs','utf8');
  const templates=[...catalog.matchAll(/new\("([BR]\d+)", "([^"]+)", "([^"]+)"\)/g)].map(m=>({templateId:m[1],template:m[2],path:m[3].replaceAll('{{ server_module_namespace }}','Designations').replaceAll('{{ module_key }}','designations').replaceAll('{{ entity_name }}','Designation').replaceAll('{{ entity_key }}','designation')}));
  assert.equal(templates.length,23);assert.equal(templates.filter(t=>t.templateId.startsWith('R')).length,14);assert.equal(templates.filter(t=>t.templateId.startsWith('B')).length,9);
  for(const t of templates)assert(fs.existsSync('Server/Templates/StandardCrud/'+t.template));
  fs.writeFileSync(dir+'/05-expected-file-inventory.json',JSON.stringify({status:'Expected from catalog; not generated',templates},null,2)+'\n');
  console.log('PASS catalog inventory: 14 React + 9 backend existing template files; actual native rendering not executed.');
}finally{fs.rmSync(out,{recursive:true,force:true});}
