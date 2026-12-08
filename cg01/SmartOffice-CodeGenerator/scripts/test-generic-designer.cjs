// Fresh tests for the generic Designer. Identity remapping simulates SQL response, not SQL execution.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'gud-v1-'));
try {
  const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [compiler, '--strict', '--skipLibCheck', '--target', 'ES2020', '--module', 'commonjs', '--outDir', out,
    'src/model/designerDocumentSerializer.ts','src/model/designerDocumentDeserializer.ts','src/model/designerPendingState.ts'], {stdio:'inherit'});
  const load = name => require(path.join(out, 'model', name + '.js'));
  const {createDoc,makePage,makeSection,makeControl} = load('factory');
  const {insertSection,insertControl,moveControlTo} = load('tree');
  const {serializeDesignerDocument: serialize} = load('designerDocumentSerializer');
  const {deserializeDesignerDocument: deserialize} = load('designerDocumentDeserializer');
  const {hasPendingDesignerChanges} = load('designerPendingState');
  const columns = [[83303,'addressType'],[83304,'completeAddress'],[83305,'map']].map(([id,name]) => ({id,key:String(id),name,label:name,type:'text',metadata:{tableId:8330,columnId:id,fieldName:name,controlType:'TXT'}}));
  const tables = {tables:[{id:8330,name:'Addresses',key:'addresses',metadata:{tableId:8330,primaryKeyColumnId:83301},columns}]};
  const blank = createDoc(tables);
  blank.pages.push({...makePage('AddressAddEdit'),rootKind:null,primaryTableId:null,tabs:[],sections:[],tabControl:false});
  assert.throws(() => serialize(blank), /root component/i);
  console.log('PASS blank design cannot Final Save');
  for (const kind of ['Popup','Component','Drawer']) {
    let doc = createDoc(tables);
    const root = {...makePage('AddressAddEdit'),rootKind:kind,primaryTableId:8330,purpose:'AddEdit',tabs:[],sections:[],tabControl:false,layoutUnits:12,showInMenu:false,presentation:{Width:800}};
    doc.pages.push(root);
    const a=makeSection({name:'Address Information'},0,'Detail');
    const b=makeSection({name:'Other Information'},1,'Detail');
    doc=insertSection(doc,root.id,a); doc=insertSection(doc,root.id,b);
    doc=insertControl(doc,a.id,makeControl(columns[0],'Addresses',0));
    doc=insertControl(doc,a.id,makeControl(columns[1],'Addresses',1));
    doc=insertControl(doc,b.id,makeControl(columns[2],'Addresses',0));
    const payload=serialize(doc);
    assert.equal(payload.AppPages[0].PrimaryTableID,8330);
    assert.equal(payload.AppPages[0].ShowInMenu,false);
    assert.equal(payload.AppTabs.Tabs.length+payload.AppTabs.ChildTabs.length,0);
    assert.equal(payload.AppLayoutMappings.length,6);
    const top=payload.AppLayoutMappings.find(r=>r.LayoutType===kind);
    assert(top && top.ParentLayoutID===null);
    assert.equal(payload.AppLayoutMappings.filter(r=>r.LayoutType==='Section'&&r.ParentLayoutID===top.LayoutID).length,2);
    assert.deepEqual(payload.AppLayoutMappings.filter(r=>r.LayoutType==='Control').map(r=>r.ColumnID).sort(),[83303,83304,83305]);
    assert(payload.AppSections.every(r=>r.FormID===null));
    function remap(value,key='') {
      if(Array.isArray(value)) return value.map(v=>remap(v));
      if(value&&typeof value==='object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,remap(v,k)]));
      return /^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId)$/.test(key)&&typeof value==='number'&&value<0?200000-value:value;
    }
    const saved=remap(JSON.parse(JSON.stringify(payload)));
    saved.Revisions={[saved.AppPages[0].PageID]:'fresh-fixture-revision'};
    const reopened=deserialize(saved,tables);
    assert.equal(reopened.pages[0].rootKind,kind);
    assert.deepEqual(serialize(reopened).AppLayoutMappings,saved.AppLayoutMappings);
    assert.equal(hasPendingDesignerChanges(reopened),false);
    const first=reopened.pages[0].sections[0], second=reopened.pages[0].sections[1];
    const moveId=first.controls[0].id;
    const before=serialize(reopened).AppLayoutMappings.find(r=>r.ColumnID===83303);
    const moved=moveControlTo(reopened,moveId,second.id,1,0);
    const after=serialize(moved).AppLayoutMappings.find(r=>r.ColumnID===83303);
    assert.equal(after.LayoutID,before.LayoutID);
    assert.notEqual(after.ParentLayoutID,before.ParentLayoutID);
    assert.equal(moved.pages[0].sections[1].controls.length,2);
    assert(hasPendingDesignerChanges(moved));
    const invalid=structuredClone(reopened); invalid.pages[0].primaryTableId=null;
    assert.throws(()=>serialize(invalid),/primary table/i);
    console.log(`PASS ${kind}: root, direct sections, real ColumnIDs, no fake tabs/FormID, simulated readback, move, pending state, binding rejection`);
  }
} finally {fs.rmSync(out,{recursive:true,force:true});}
