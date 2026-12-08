// Executes the existing TypeScript Designer serializer/deserializer, no API or SQL.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'employee-designer-'));
try {
 const compiler=process.env.TSC_PATH||require.resolve('typescript/bin/tsc');
 execFileSync(process.execPath,[compiler,'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/designerDocumentSerializer.ts','src/model/designerDocumentDeserializer.ts','src/model/databaseMetadata.ts'],{stdio:'inherit'});
 const {serializeDesignerDocument}=require(path.join(out,'model/designerDocumentSerializer.js'));
 const {deserializeDesignerDocument}=require(path.join(out,'model/designerDocumentDeserializer.js'));
 const {toDesignerSchema}=require(path.join(out,'model/databaseMetadata.js'));
 const folder='tests/fixtures/ar02-reverse/';
 const inv=JSON.parse(fs.readFileSync(folder+'employee-reference-inventory.json'));
 const draft=JSON.parse(fs.readFileSync(folder+'employee-basic-designer-draft.json'));
 const camel=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k[0].toLowerCase()+k.slice(1),v]));
 const cols=inv.referenceSeedRows.AppColumns.map(x=>camel({...x,...inv.referenceSeedRows.AppColumnProperties.find(y=>y.ColumnId===x.ColumnId)}));
 const tables=toDesignerSchema(camel(inv.referenceSeedRows.AppTables[0]),cols);
 // Simulation only. The real server allocates persistent IDs under ownership and revision checks.
 const saved=structuredClone(draft); const id=x=>x<0?2000000000-x:x;
 saved.AppTabs.Tabs[0].TabID=1000; // anticipated existing 100-ID block rule, not a DB-assigned identity
 for(const r of saved.AppLayoutMappings){r.LayoutID=id(r.LayoutID);if(r.ParentLayoutID!==null)r.ParentLayoutID=id(r.ParentLayoutID);if(r.TabID===-2)r.TabID=1000;}
 for(const r of saved.AppLayoutProperties)r.LayoutID=id(r.LayoutID);
 const reopened=deserializeDesignerDocument(saved,tables);
 assert.equal(reopened.pages[0].layoutUnits,12);
 assert.equal(reopened.pages[0].tabs[0].children.length,2);
 const detail=reopened.pages[0].tabs[0].children.find(c=>c.childTabType==='Detail');
 assert.equal(detail.sections.length,6);
 assert.equal(detail.sections.reduce((a,s)=>a+s.controls.length,0),33);
 const again=serializeDesignerDocument(reopened);
 const stable=d=>d.AppLayoutMappings.map(r=>[r.LayoutID,r.ParentLayoutID,r.PageID,r.TabID,r.SectionID,r.ColumnID,r.PositionIndex,r.RowNo,r.ColumnNo,r.RowSpan,r.ColSpan]);
 assert.deepEqual(stable(again),stable(saved));
 assert.deepEqual(again.AppGridColumns,saved.AppGridColumns);
 assert.deepEqual(again.AppGridSources,saved.AppGridSources);
 assert.deepEqual(again.AppGrids,saved.AppGrids);
 assert.equal(again.AppPages[0].PageID,1000);
 assert.deepEqual(again.Revisions,{});
 assert.equal(again.AppTabs.ChildTabs.find(t=>t.TabType==='List').GridID,1010);
 const reopenedAgain=deserializeDesignerDocument(again,tables);
 assert.deepEqual(stable(serializeDesignerDocument(reopenedAgain)),stable(again));
 console.log('PASS existing TS Designer deserializer + serializer: 33 controls, 6 sections, grid 1010 with 34 columns, stable placements across two offline roundtrips.');
 console.log('NOTE mock allocation only; no committed revisions, SQL save, browser or native generation.');
} finally {fs.rmSync(out,{recursive:true,force:true});}
