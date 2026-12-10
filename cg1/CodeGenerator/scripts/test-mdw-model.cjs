// Actual strict TypeScript model, deterministic relational fixture (not SQL).
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'cg-mdw-'));
try{
 execFileSync(process.execPath,[process.env.TSC_PATH||require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/mergeLoadedDesignerDocument.ts','src/model/designerDocumentTabs.ts','src/model/designerPendingState.ts'],{stdio:'inherit'});
 const load=n=>require(path.join(out,'model',n+'.js'));
 const {createDoc,makePage,initializeTabControl}=load('factory');
 const {serializeDesignerDocument:serialize}=load('designerDocumentSerializer');
 const {deserializeDesignerDocument:deserialize}=load('designerDocumentDeserializer');
 const {mergeLoadedDesignerDocument:merge}=load('mergeLoadedDesignerDocument');
 const {hasPendingDesignerChanges:pending,pendingDesignerRoots}=load('designerPendingState');
 const {emptyDesignerTabs,activateDesignTab,closeDesignTabs,reorderDesignTab,pinDesignTab,parseDesignerTabs,remapDesignTabs}=load('designerDocumentTabs');
 const tables={tables:[1,2,3].map(id=>({id,key:String(id),name:['','Department','Employee','Country'][id],metadata:{tableId:id,primaryKeyColumnId:id*10+1},columns:['Id','Name','Code'].map((name,i)=>({id:id*10+i+1,key:String(id*10+i+1),name,label:name,type:'text',metadata:{tableId:id,columnId:id*10+i+1,fieldName:name,controlType:'TXT',includedInForm:i>0}}))}))};
 const draft=(id,name)=>{const d=createDoc(tables);d.pages=[initializeTabControl(makePage(name),tables,id)];return d;};
 const commit=(doc,base)=>{const data=JSON.parse(JSON.stringify(serialize(doc)),(k,v)=>/^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId|ComponentDesignPageID|OwningModulePageID|AddEditDesignPageID)$/.test(k)&&typeof v==='number'&&v<0?base-v:v);data.Revisions=Object.fromEntries(data.AppPages.map(p=>[p.PageID,'revision-'+p.PageID]));return data;};
 const dep=commit(draft(1,'Department'),20000),emp=commit(draft(2,'Employee'),10000);
 // Each GET uses SQL client keys and a one-root PositionIndex; open in reverse SQL order.
 for(const d of [dep,emp])d.AppLayoutMappings.forEach(r=>r.ClientKey='layout-'+r.LayoutID);
 const d=deserialize(dep,tables),e=deserialize(emp,tables);
 const clean=merge(d,e);assert.equal(clean.pages.length,2);assert(!pending(clean),'opening clean roots must not create SQL pending');assert.equal(pendingDesignerRoots(clean).size,0);
 const edited=structuredClone(d);edited.pages[0].tabs[0].children[1].sections[0].controls[0].label='Department unsaved';
 const joined=merge(edited,e);assert.equal(joined.pages.find(p=>p.name==='Department').tabs[0].children[1].sections[0].controls[0].label,'Department unsaved');assert(pending(joined));assert(pendingDesignerRoots(joined).has(d.pages[0].id));
 assert.deepEqual(merge(d,e),clean);assert.equal(merge(joined,e).pages.length,2);
 const changed=structuredClone(dep);changed.Revisions[String(dep.AppPages[0].PageID)]='conflict';assert.throws(()=>merge(joined,deserialize(changed,tables)),/revision/);
 const duplicate=structuredClone(emp);duplicate.AppGrids.push(duplicate.AppGrids[0]);assert.throws(()=>merge(d,deserialize(duplicate,tables)),/Duplicate/);
 const deleted={...d,pages:[],pendingPageDeletes:[dep.AppPages[0].PageID]};assert.throws(()=>merge(deleted,d),/pending deletion/);
 const local=draft(3,'Country');const withDraft=merge(local,d);assert.equal(withDraft.pages.length,2);assert.equal(withDraft.pages.find(p=>p.name==='Country').id,local.pages[0].id);assert(pending(withDraft));
 let tabs=activateDesignTab(activateDesignTab(emptyDesignerTabs(),d.pages[0].id),e.pages[0].id);tabs=activateDesignTab(tabs,d.pages[0].id);assert.equal(tabs.open.length,2);const payload=JSON.stringify(serialize(joined));tabs=pinDesignTab(tabs,d.pages[0].id);tabs=reorderDesignTab(tabs,d.pages[0].id,e.pages[0].id);tabs=closeDesignTabs(tabs,[d.pages[0].id]);assert.equal(tabs.open.length,1);assert(tabs.recentlyClosed.includes(d.pages[0].id));assert.equal(JSON.stringify(serialize(joined)),payload);tabs=activateDesignTab(tabs,d.pages[0].id);assert.equal(tabs.open.length,2);assert.deepEqual(parseDesignerTabs(JSON.stringify(tabs)),tabs);assert.throws(()=>parseDesignerTabs('{bad'));
 const rekeyed=structuredClone(dep);rekeyed.AppLayoutMappings.forEach(r=>r.ClientKey='new-'+r.LayoutID);const after=merge(deserialize(rekeyed,tables),e);const mapped=remapDesignTabs(tabs,joined,after);assert.equal(mapped.open.length,2);assert(mapped.open.some(t=>t.clientKey.startsWith('new-')));
 console.log('PASS MDW strict models: independent load, reverse order, clean merge, edited root, unsaved root, repeat identity, invalid duplicate/revision/delete, tab close/reopen/pin/reorder payload invariance, parse and readback identity mapping.');
}finally{fs.rmSync(out,{recursive:true,force:true});}
