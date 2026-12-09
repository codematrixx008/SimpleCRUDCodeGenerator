// Controlled metadata-only fixtures; no SQL/runtime claim.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'rcs-v1-'));
try {
 execFileSync(process.execPath,[process.env.TSC_PATH||require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/relatedDesignDraft.ts','src/model/relatedDesignUsage.ts','src/model/refreshDesignerMetadata.ts','src/model/designerDocumentDeserializer.ts'],{stdio:'inherit'});
 const load=n=>require(path.join(out,'model',n+'.js'));
 const {createDoc,makePage,makeSection,initializeTabControl}=load('factory');
 const {createRelatedBundle,localFormFields}=load('relatedDesignDraft');
 const {designChoices}=load('relatedDesignPlan');
 const {componentSnapshot,linkComponentPatch,synchronizeRelatedPlacements}=load('relatedComponentLink');
 const {defaultSectionGridBinding}=load('sectionGridBinding');
 const {defaultFieldIds,suggestOwnerColumn,confirmedMappings,layoutsForPage}=load('relatedSectionSetup');
 const {serializeDesignerDocument:serialize}=load('designerDocumentSerializer');
 const {deserializeDesignerDocument:deserialize}=load('designerDocumentDeserializer');
 const {refreshDesignerMetadata}=load('refreshDesignerMetadata');
 const {relatedDesignUsages}=load('relatedDesignUsage');
 const table=(id,name,fields,standard=true)=>({id,name,key:name.toLowerCase(),metadata:{tableId:id,primaryKeyColumnId:fields[0][0],isStandardGridSource:standard},columns:fields.map(([cid,name,sql='int'],i)=>({id:cid,name,key:String(cid),label:name,type:sql==='int'?'integer':'text',metadata:{tableId:id,columnId:cid,fieldName:name,controlType:'TXT',sqlDataType:sql,sqlIsNullable:i!==1,sqlIsIdentity:i===0,includedInForm:i>0}}))});
 const profile=JSON.parse(fs.readFileSync('src/catalogs/related-section-contracts.json','utf8'))[0];
 const parent=table(8370,'Employee',[[83701,'EmployeeId'],[83702,'Name','nvarchar']]);
 const child=table(8330,'Addresses',profile.columns.map(c=>[c.id,c.wire,c.sqlType]),false);
 const {newGridSettings}=load('designerGridSettings');
 const {registeredContractMapping,suggestRegisteredEntityType}=load('registeredRelatedContract');
 const grid={...newGridSettings(child),gridId:1006,executionMode:'Specialized',executionRouteKey:'OwnerAddresses',rowIdColumnId:83301,referenceOnly:true};
 grid.sources[0]={...grid.sources[0],SourceID:1006,GridID:1006};grid.columns.forEach(c=>c.GridID=1006);
 const contract={profile,grid};const tables={tables:[parent,child]},base=createDoc(tables);
 const host=name=>{const p={...initializeTabControl(makePage(name),tables,8370),primaryTableId:8370};const d=p.tabs[0].children[1];d.sections.push({...makeSection({name:'Addresses'},1,'List'),row:d.sections[0].rowSpan,gridSettings:grid});return p;};
 base.pages=[host('Employee1'),host('Employee2')];const section=p=>p.tabs[0].children[1].sections[1];
 assert.equal(suggestRegisteredEntityType(parent,[{EntityTypeCode:'EMP',EntityTypeName:'Employee'}]),'EMP');
 const binding=registeredContractMapping(parent,child,contract,'EMP');assert.equal(binding.RelatedColumnID,83302);assert.equal(binding.OwnerTypeBinding.RelatedColumnID,83402);
 const bad=structuredClone(child);delete bad.columns.find(c=>c.id===83402).metadata.sqlDataType;assert.throws(()=>registeredContractMapping(parent,bad,contract,'EMP'),/register SQL Data Type int/);
 assert.throws(()=>registeredContractMapping(parent,child,{profile,grid:{...grid,executionRouteKey:'wrong'}},'EMP'),/registered specialized/);
 assert.throws(()=>registeredContractMapping(parent,child,contract,''),/registered entity type/);
 const request={sectionId:section(base.pages[0]).id,tableId:8330,binding,gridFields:[],formFields:profile.formColumnIds,owner:'new',form:'new',registeredContract:contract};
 const original=JSON.stringify(base),next=createRelatedBundle(base,[],request);assert.equal(JSON.stringify(base),original);assert.equal(next.pages.length,5);
 const owner=next.pages.find(p=>p.primaryTableId===8330&&p.rootKind==='Page'),form=next.pages.find(p=>p.rootKind==='Popup'),component=next.pages.find(p=>p.rootKind==='Component');
 assert.equal(owner.name,'Addresses');assert.equal(owner.showInMenu,true);assert.deepEqual(localFormFields(form).sort(),[...profile.formColumnIds].sort());assert.equal(component.sectionComponent.ComponentName,profile.componentName);assert.equal(component.sections[0].gridSettings.gridId,1006);
 const snapshot=componentSnapshot(next,designChoices(next,[],8330,'Component')[0]);
 const linked=createRelatedBundle(next,[],{...request,sectionId:section(next.pages[1]).id,component:snapshot,registeredContract:undefined});assert.equal(linked.pages.length,5);const payload=serialize(linked);
 assert.equal(payload.AppGrids.filter(g=>g.TableID===8330).every(g=>g.GridID===1006),true);assert.equal(payload.AppGrids.filter(g=>g.GridID===1006).length,1);
 assert.equal(payload.AppSections.filter(s=>s.GridID===1006).length,3);
 assert.equal(payload.AppLayoutProperties.filter(p=>p.Settings.RelatedGrid?.OwnerTypeBinding?.EntityTypeCode==='EMP').length,2);
 assert.throws(()=>createRelatedBundle(next,[],{...request,sectionId:section(next.pages[1]).id}),/already exists/);
 for(const d of profile.dependencies){const text=fs.readFileSync(path.join('../BootstrapSource/client/src/modules',profile.moduleKey,d.Path),'utf8');if(d.Export)assert.ok(text.includes(d.Export),d.Role);else assert.ok(text.includes(d.CssPrefix),d.Role);}
 console.log('PASS: registered Addresses contract, owner type validation, atomic registration and shared GridID reuse, no Standard child grid, reviewed dependency names.');
}finally{fs.rmSync(out,{recursive:true,force:true});}
