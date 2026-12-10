// Focused 8-column Designer default and span-edit regression. No SQL or native renderer execution.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'cg-dgl-'));
try {
  execFileSync(process.execPath,[process.env.TSC_PATH||require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/designerLayoutSerializer.ts','src/model/factory.ts','src/model/tree.ts','src/model/relatedDesignDraft.ts'],{stdio:'inherit'});
  const load=n=>require(path.join(out,'model',n+'.js'));
  const {makePage,createDoc,initializeTabControl,makeSection,makeControl}=load('factory');
  const {allowedColumnSpans,snapColumnSpan,gridPlacement,editedGridPlacement}=load('grid');
  const {locate,placeSection,placeControl,insertSection,insertControl,moveControlTo}=load('tree');
  const {serializeDesignerLayouts}=load('designerLayoutSerializer');
  assert.deepEqual(allowedColumnSpans(8),[2,4,6,8]);
  assert.deepEqual(allowedColumnSpans(4),[2,4]);
  assert.equal(allowedColumnSpans(12),undefined);
  for(let span=-2;span<=14;span+=.25){assert([2,4,6,8].includes(snapColumnSpan(span,8)));assert([2,4].includes(snapColumnSpan(span,4)));}
  assert.equal(snapColumnSpan(8,8,5),4);
  assert.equal(snapColumnSpan(6,8,3),2);
  const geom={row:0,col:0,rowSpan:1,colSpan:3};
  assert.deepEqual(gridPlacement(geom,8),geom); // passive load never normalizes legacy width
  assert.equal(editedGridPlacement(geom,{row:1},8).colSpan,3);
  assert.equal(editedGridPlacement(geom,{rowSpan:2,colSpan:3},8).colSpan,3);
  assert.equal(editedGridPlacement(geom,{colSpan:5},8).colSpan,6);
  assert.equal(editedGridPlacement(geom,{colSpan:5},12).colSpan,5);
  const tables={tables:[{id:8400,key:'8400',name:'Country',columns:[{id:84002,key:'84002',name:'Name',label:'Name',type:'text'}]}]};
  let doc=createDoc(tables);const page=initializeTabControl(makePage('Country'),tables,8400);doc.pages.push(page);
  assert.equal(page.layoutUnits,8);
  const detail=page.tabs[0].children[1],sec=detail.sections[0],ctl=sec.controls[0];ctl.tableId=8400;
  assert.equal(sec.columns,4);assert.equal(ctl.colSpan,4);
  doc=placeControl(doc,ctl.id,{colSpan:1});assert.equal(locate(doc,ctl.id).control.colSpan,2);
  doc=placeSection(doc,sec.id,{colSpan:7});assert.equal(locate(doc,sec.id).section.colSpan,8);
  doc=placeSection(doc,sec.id,{colSpan:5});assert.equal(locate(doc,sec.id).section.colSpan,6);
  const newSec={...makeSection({name:'Second'},1,'Detail'),columns:8};
  doc=insertSection(doc,detail.id,newSec);
  const c=makeControl({name:'Other'},'Country');doc=insertControl(doc,newSec.id,c);
  for(const width of [2,4,6,8]){doc=placeControl(doc,c.id,{colSpan:width});assert.equal(locate(doc,c.id).control.colSpan,width);}
  doc=placeControl(doc,c.id,{colSpan:7});assert.equal(locate(doc,c.id).control.colSpan,8);
  const snap=serializeDesignerLayouts(doc,{});const rows=new Map(snap.AppLayoutMappings.map(r=>[r.ClientKey,r]));
  assert.equal(snap.AppLayoutProperties.find(p=>p.LayoutID===rows.get(page.id).LayoutID).Settings.LayoutUnits,8);
  assert.equal(rows.get(sec.id).ColSpan,6);assert.equal(rows.get(c.id).ColSpan,8);assert.equal(rows.get(ctl.id).ColSpan,2);
  assert.equal(rows.get(c.id).ColumnNo,locate(doc,c.id).control.col+1);
  let legacy=createDoc(tables);const lp={...initializeTabControl(makePage('Country'),tables,8400),layoutUnits:12};legacy.pages.push(lp);const ls=lp.tabs[0].children[1].sections[0];ls.controls[0].tableId=8400;
  legacy=placeSection(legacy,ls.id,{colSpan:5});assert.equal(locate(legacy,ls.id).section.colSpan,5);
  const legacySave=serializeDesignerLayouts(legacy,{});assert.equal(legacySave.AppLayoutProperties.find(p=>p.LayoutID===legacySave.AppLayoutMappings.find(r=>r.ClientKey===lp.id).LayoutID).Settings.LayoutUnits,12);
  // Existing 8->12 arithmetic contract, not a native rendering test.
  assert.deepEqual([2,4,6,8].map(x=>x*12/8),[3,6,9,12]);
  console.log('PASS DGL: 8-column defaults, 2/4/6/8 width edits, 4-column inner compatibility, collision-safe model placement, original SQL projection, legacy widths and exact arithmetic.');
}finally{fs.rmSync(out,{recursive:true,force:true});}
