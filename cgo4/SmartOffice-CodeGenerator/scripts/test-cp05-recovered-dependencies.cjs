// Actual TS serialization/deserialization; positive IDs below are synthetic fixture IDs.
// SQL allocation is simulated, not evidence of native Save/Reload or runtime CRUD.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'sectiongrid-v2-'));
try {
  execFileSync(process.execPath,[process.env.TSC_PATH || require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/designerDocumentSerializer.ts','src/model/designerDocumentDeserializer.ts'],{stdio:'inherit'});
  const load=n=>require(path.join(out,'model',n+'.js'));
  const {createDoc,makePage,makeSection,initializeTabControl,makeControl}=load('factory');
  const {serializeDesignerDocument:serialize}=load('designerDocumentSerializer');
  const {deserializeDesignerDocument:deserialize}=load('designerDocumentDeserializer');
  const {defaultSectionComponentName,validSectionComponentName}=load('sectionComponentIdentity');
  const {defaultSectionGridBinding}=load('sectionGridBinding');
  const {newGridSettings}=load('designerGridSettings');
  const table=(id,name,fields)=>({id,name,key:name.toLowerCase(),metadata:{tableId:id,primaryKeyColumnId:fields[0][0]},columns:fields.map(([cid,name],i)=>({id:cid,name,key:String(cid),label:name,type:i===0?'integer':'text',metadata:{tableId:id,columnId:cid,fieldName:name,controlType:'TXT',includedInForm:i>0}}))});
  const {validateContextBindings}=load('sectionContextBinding');
  const {validateSectionDependencies}=load('sectionDependencies');
  const hashSources=()=>{
    const crypto=require('node:crypto');const hash=crypto.createHash('sha256');
    for(const dir of ['src','Server/CodeGeneration','Server/Templates/StandardCrud']) {
      const walk=p=>{for(const ent of fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const f=path.join(p,ent.name); if(ent.isDirectory())walk(f);else if(ent.isFile()){hash.update(f);hash.update(fs.readFileSync(f));}}};walk(dir);
    }return hash.digest('hex');
  };
  const before=hashSources();
  for(const cfg of [{parentId:9100,childId:9110,gridId:1561,base:210000,parentName:'Warehouse',childName:'Shipment',context:'warehouseOwner',poly:false},{parentId:9200,childId:9210,gridId:1661,base:310000,parentName:'Campus',childName:'Enrollment',context:'campusKey',poly:true}]) {
    const pk=cfg.parentId*10+1, childPk=cfg.childId*10+1, related=childPk+1, type=childPk+3;
    const parent=table(cfg.parentId,cfg.parentName,[[pk,'ParentId'],[pk+1,cfg.poly?'CampusCaption':'WarehouseLabel'],[pk+2,'Title']]);
    const child=table(cfg.childId,cfg.childName,[[childPk,'RecordId'],[related,'OwnerKey'],[childPk+2,'Title'],[type,'OwnerType']]);
    parent.columns[0].metadata.sqlDataType='int';parent.columns[1].metadata.sqlDataType='nvarchar';parent.columns[1].metadata.dataType='text';parent.columns[1].metadata.isHidden=true;child.columns[1].metadata.sqlDataType=cfg.poly?'nvarchar':'int';child.columns[3].metadata.sqlDataType='int';
    const tables={tables:[parent,child]},d=createDoc(tables);
    const owner={...initializeTabControl(makePage(cfg.childName+'Module'),tables,cfg.childId),primaryTableId:cfg.childId};
    const form={...makePage(cfg.childName+'Edit'),rootKind:'Popup',primaryTableId:cfg.childId,purpose:'AddEdit',sections:[makeSection({name:'Edit Form'},0,'Detail')],tabs:[],tabControl:false,showInMenu:false};
    form.sections[0].controls=[makeControl(child.columns[2],cfg.childName,0)];
    const grid={...newGridSettings(child),gridId:cfg.gridId,rowIdColumnId:childPk,openTabId:null,schemaVersion:1,executionMode:'Specialized',executionRouteKey:'FixtureOnly'+cfg.childName,referenceOnly:true};
    grid.sources=[{SourceID:cfg.base+1,GridID:cfg.gridId,TableID:cfg.childId,ParentSourceId:null,RelationId:null}];grid.columns=grid.columns.map(c=>({...c,GridID:cfg.gridId}));
    const contexts=[{Name:cfg.context,ValueSource:'ParentKey',ValueType:cfg.poly?'String':'Int32'},...(cfg.poly?[{Name:'campusType',ValueSource:'ResolvedOwnerTypeId',ValueType:'Int32'}]:[])];
    const role=(Role,Path,Export,extra={})=>({Role,Path,Export,...extra});
    const model='model/'+cfg.childName+'Model.ts',hook='hooks/use'+cfg.childName+'Session.ts',query='data/'+cfg.childName.toLowerCase()+'.queries.ts';
    const deps=[role('FormHook',hook,'use'+cfg.childName+'Session'),role('FormSessionProps',hook,cfg.childName+'SessionProps'),role('FormSchema','config/'+cfg.childName.toLowerCase()+'.schema.ts',cfg.childName.toUpperCase()+'_SCHEMA'),{Role:'Stylesheet',Path:'sections/'+cfg.childName+'Section.css',CssPrefix:'bs-'+cfg.childName.toLowerCase()},role('EntityModel',model,cfg.childName+'Entity'),role('FormValues',model,cfg.childName+'Values'),role('EmptyValues',model,'empty'+cfg.childName,{OwnerColumnID:related,...(cfg.poly?{OwnerTypeColumnID:type}:{})}),role('RecordService','data/'+cfg.childName.toLowerCase()+'.service.ts',cfg.childName+'Service'),role('DeleteMutation',query,'useDelete'+cfg.childName+'Mutation',{OwnerArgument:cfg.poly?'owner':'warehouseOwner'}),...(cfg.poly?[role('OwnerHeaders',query,'ownerHeaders')]:[])];
    const def={...makePage(cfg.childName+'SectionDesign'),rootKind:'Component',primaryTableId:cfg.childId,purpose:'Custom',tabs:[],tabControl:false,showInMenu:false,sectionComponent:{ComponentName:defaultSectionComponentName(cfg.childName+' Records'),ownerClientKey:owner.id,addEditClientKey:form.id,ContextBindings:contexts,Dependencies:deps},sections:[{...makeSection({name:'Records'},0,'List'),gridSettings:structuredClone(grid)}]};
    const host={...initializeTabControl(makePage(cfg.parentName+'Page'),tables,cfg.parentId),primaryTableId:cfg.parentId};
    const detail=host.tabs[0].children[1];
    detail.sections.push({...makeSection({name:'Records'},1,'List'),row:detail.sections[0].rowSpan,gridSettings:structuredClone(grid),relatedGrid:{...defaultSectionGridBinding(),ParentColumnID:pk,ParentDisplayColumnID:pk+1,RelatedColumnID:related,designClientKey:form.id,componentDesignClientKey:def.id,...(cfg.poly?{OwnerTypeBinding:{RelatedColumnID:type,EntityTypeCode:'FIXTURE'}}:{})}});
    d.pages=[host,def,form,owner];
    const payload=serialize(d), root=payload.AppLayoutMappings.find(x=>x.ClientKey===def.id);
    assert.deepEqual(payload.AppLayoutProperties.find(x=>x.LayoutID===root.LayoutID).Settings.ContextBindings,contexts);
    assert.deepEqual(payload.AppLayoutProperties.find(x=>x.LayoutID===root.LayoutID).Settings.Dependencies,deps);
    const remap=(v,k='')=>Array.isArray(v)?v.map(x=>remap(x)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([key,value])=>[key,remap(value,key)])):/^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId|ComponentDesignPageID|OwningModulePageID|AddEditDesignPageID)$/.test(k)&&typeof v==='number'&&v<0?cfg.base-v:v;
    const saved=remap(JSON.parse(JSON.stringify(payload)));saved.Revisions=Object.fromEntries(saved.AppPages.map(p=>[p.PageID,'fixture-revision']));
    const reopened=deserialize(saved,tables), again=serialize(reopened);
    assert.deepEqual(reopened.pages.find(p=>p.id===def.id).sectionComponent.ContextBindings,contexts);
    assert.deepEqual(reopened.pages.find(p=>p.id===def.id).sectionComponent.Dependencies,deps);
    assert.deepEqual(again.AppLayoutProperties.find(p=>p.LayoutID===cfg.base-root.LayoutID).Settings.Dependencies,deps);
    assert.deepEqual(again.AppLayoutProperties.find(p=>p.LayoutID===cfg.base-root.LayoutID).Settings.ContextBindings,contexts);
    assert.deepEqual(again.AppLayoutProperties.find(p=>p.Settings.RelatedGrid).Settings.RelatedGrid,saved.AppLayoutProperties.find(p=>p.Settings.RelatedGrid).Settings.RelatedGrid);
    assert.equal(reopened.pages.find(p=>p.id===host.id).tabs[0].children[1].sections[1].relatedGrid.ParentDisplayColumnID,pk+1);
    assert.ok(!detail.sections[0].controls.some(c=>c.columnId===pk+1),'Hidden registered display must not require a form control');
    for(const badId of [pk,childPk+2,9999999,0,-1,1.5]) {
      const bad=structuredClone(d);bad.pages[0].tabs[0].children[1].sections[1].relatedGrid.ParentDisplayColumnID=badId;
      assert.throws(()=>serialize(bad),/parent text display field/);
    }
    const removed=structuredClone(reopened);removed.pages.find(p=>p.id===host.id).tabs[0].children[1].sections[1].relatedGrid.ParentDisplayColumnID=undefined;
    assert.equal(serialize(removed).AppLayoutProperties.find(p=>p.Settings.RelatedGrid).Settings.RelatedGrid.ParentDisplayColumnID,undefined);
    const invalid=structuredClone(d);invalid.pages.find(p=>p.id===def.id).sectionComponent.ContextBindings=[...contexts,contexts[0]];assert.throws(()=>serialize(invalid),/duplicate context/);
    if(cfg.poly){const bad=structuredClone(d);bad.pages[0].tabs[0].children[1].sections[1].relatedGrid.OwnerTypeBinding=undefined;assert.throws(()=>serialize(bad),/owner storage|owner type binding/);}
    const malformed=structuredClone(d);malformed.pages.find(p=>p.id===def.id).sectionComponent.Dependencies[0].Path='../unsafe.ts';assert.throws(()=>serialize(malformed),/dependenc/);
    const duplicate=structuredClone(d);duplicate.pages.find(p=>p.id===def.id).sectionComponent.Dependencies.push(deps[0]);assert.throws(()=>serialize(duplicate),/dependenc/);
    const missing=structuredClone(d);missing.pages.find(p=>p.id===def.id).sectionComponent.Dependencies=deps.filter(x=>x.Role!=='FormHook');assert.throws(()=>serialize(missing),/Missing section dependency/);
    const wrong=structuredClone(d);wrong.pages.find(p=>p.id===def.id).sectionComponent.Dependencies.find(x=>x.Role==='EmptyValues').OwnerColumnID=childPk;assert.throws(()=>serialize(wrong),/Invalid declared owner/);
    const mismatch=structuredClone(d);mismatch.pages.find(p=>p.id===def.id).sectionComponent.Dependencies.find(x=>x.Role==='EmptyValues').OwnerColumnID=childPk+2;assert.throws(()=>serialize(mismatch),/Declared owner column mismatch/);
    const unsafe=structuredClone(d);unsafe.pages.find(p=>p.id===def.id).sectionComponent.Dependencies.find(x=>x.Role==='DeleteMutation').OwnerArgument='id';assert.throws(()=>serialize(unsafe),/Invalid delete owner/);
    reopened.pages.find(p=>p.id===host.id).tabs[0].children[1].sections[1].relatedGrid.ParentDisplayColumnID=undefined;const clearing=reopened.pages.find(p=>p.id===def.id);clearing.sectionComponent.Dependencies=[];clearing.sectionComponent.ContextBindings=[];assert.equal(serialize(reopened).AppLayoutProperties.find(p=>p.LayoutID===cfg.base-root.LayoutID).Settings.ContextBindings,undefined);
    assert.equal(serialize(reopened).AppLayoutProperties.find(p=>p.LayoutID===cfg.base-root.LayoutID).Settings.Dependencies,undefined);
    assert.equal(hashSources(),before);console.log('PASS D10/D11 dependency and display roundtrip, negatives and clearing: '+cfg.parentName+'/'+cfg.childName);
  }
  assert.throws(()=>validateContextBindings([{Name:'__proto__',ValueSource:'ParentKey',ValueType:'Int32'}]),/context binding/);
  assert.throws(()=>validateContextBindings([{Name:'x',ValueSource:'ResolvedOwnerTypeId',ValueType:'String'}]),/context binding/);
  assert.throws(()=>validateContextBindings([{Name:'x',ValueSource:'arbitrary()',ValueType:'Int32'}]),/context binding/);
  console.log('PASS two fixture configurations, unchanged source hash '+before+'; simulated persistence only, not native generation or SQL.');
} finally {fs.rmSync(out,{recursive:true,force:true});}
