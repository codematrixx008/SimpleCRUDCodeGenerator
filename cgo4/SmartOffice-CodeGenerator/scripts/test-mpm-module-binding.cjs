const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {execFileSync} = require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'cg-mpm-'));
try {
  execFileSync(process.execPath,[process.env.TSC_PATH||require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/designerDocumentSerializer.ts','src/model/designerDocumentDeserializer.ts','src/model/designerPendingState.ts'],{stdio:'inherit'});
  const load=n=>require(path.join(out,'model',n+'.js'));
  const {createDoc,makePage,initializeTabControl}=load('factory');
  const {serializeDesignerDocument:serialize}=load('designerDocumentSerializer');
  const {deserializeDesignerDocument:deserialize}=load('designerDocumentDeserializer');
  const {hasPendingDesignerChanges:pending}=load('designerPendingState');
  const tables={tables:[{id:8380,key:'8380',name:'Department',metadata:{tableId:8380,primaryKeyColumnId:83801},columns:['Id','Name','Code'].map((name,i)=>({id:83801+i,key:String(83801+i),name,label:name,type:'text',metadata:{tableId:8380,columnId:83801+i,fieldName:name,controlType:'TXT',includedInForm:i>0}}))}]};
  const doc=createDoc(tables);
  for(const name of ['Department','Department2','Department3']) {const page=initializeTabControl(makePage(name),tables,8380);page.crudModuleId=41;doc.pages.push(page);}
  doc.pages[1].tabs[0].children[1].sections[0].controls.pop();
  doc.pages[2].layoutUnits=12;
  const payload=serialize(doc);
  assert.deepEqual(payload.AppPages.map(p=>p.CrudModuleID),[41,41,41]);
  assert.equal(new Set(payload.AppPages.map(p=>p.PageKey)).size,3);
  assert.equal(new Set(payload.AppGrids.map(g=>g.GridID)).size,3);
  assert.equal(new Set([...payload.AppTabs.Tabs,...payload.AppTabs.ChildTabs].map(t=>t.TabID)).size,9);
  const committed=JSON.parse(JSON.stringify(payload),(k,v)=>/^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId)$/.test(k)&&typeof v==='number'&&v<0?20000-v:v);
  committed.Revisions=Object.fromEntries(committed.AppPages.map(p=>[p.PageID,'revision-'+p.PageID]));
  const loaded=deserialize(committed,tables);
  assert.deepEqual(loaded.pages.map(p=>p.crudModuleId),[41,41,41]);
  assert.deepEqual(loaded.pages.map(p=>p.layoutUnits),[8,8,12]);
  assert.deepEqual(serialize(loaded).AppPages.map(p=>p.CrudModuleID),[41,41,41]);
  assert(!pending(loaded));
  loaded.pages[1].crudModuleId=42;assert(pending(loaded));
  const old=createDoc(tables);old.pages=[initializeTabControl(makePage('Legacy'),tables,8380)];
  assert(!Object.hasOwn(serialize(old).AppPages[0],'CrudModuleID'));
  console.log('PASS MPM strict TypeScript: three independent page keys, grid/tab IDs, shared association, 8/12 widths, roundtrip, pending state, legacy omission. Relational readback is a fixture, not SQL execution.');
} finally {fs.rmSync(out,{recursive:true,force:true});}
