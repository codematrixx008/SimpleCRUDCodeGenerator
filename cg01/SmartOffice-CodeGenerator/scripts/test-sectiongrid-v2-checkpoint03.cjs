// Executable binding tests and source-link assertions only; no native C# execution.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const tsc=process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts=require(path.resolve(path.dirname(tsc),'../lib/typescript.js'));
const out=fs.mkdtempSync(path.join(os.tmpdir(),'sgv2-cp03-'));
try {
 execFileSync(process.execPath,[tsc,'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/sectionGridBinding.ts'],{stdio:'inherit'});
 const {defaultSectionGridBinding,resolveSectionGridBinding}=require(path.join(out,'model/sectionGridBinding.js'));
 const doc={schemas:{tables:{tables:[{id:9000,metadata:{primaryKeyColumnId:90001},name:'Parent',columns:[{id:90001,metadata:{sqlDataType:'int'}}]},{id:9001,columns:[{id:90011,metadata:{sqlDataType:'int'}},{id:90012,metadata:{sqlDataType:'int'}},{id:90013,metadata:{sqlDataType:'nvarchar'}}]}]}},pages:[]};
 const page={primaryTableId:9000};
 const draft={name:'Generic',sectionType:'List',gridSettings:{tableId:9001,gridId:1200,executionMode:'Standard',columns:[{ColumnID:90011},{ColumnID:90012}]},relatedGrid:{...defaultSectionGridBinding(),ParentColumnID:90001,RelatedColumnID:90011,AddEditDesignPageID:6001,ComponentDesignPageID:6002,OwnerTypeBinding:{RelatedColumnID:90012,EntityTypeCode:'TEST'}}};
 const resolve=(d)=>resolveSectionGridBinding(doc,page,d,()=>null);
 assert.deepEqual(resolve(draft).OwnerTypeBinding,{RelatedColumnID:90012,EntityTypeCode:'TEST'});
 for(const [binding,pattern] of [[{RelatedColumnID:90011,EntityTypeCode:'TEST'},/distinct owner type field/],[{RelatedColumnID:90012,EntityTypeCode:''},/valid entity type/],[{RelatedColumnID:90012,EntityTypeCode:'A'.repeat(31)},/valid entity type/],[{RelatedColumnID:90012,EntityTypeCode:' TEST'},/valid entity type/]]) {
   assert.throws(()=>resolve({...draft,relatedGrid:{...draft.relatedGrid,OwnerTypeBinding:binding}}),pattern);
 }
 const bad={...draft,gridSettings:{...draft.gridSettings,columns:[...draft.gridSettings.columns,{ColumnID:90013}]},relatedGrid:{...draft.relatedGrid,OwnerTypeBinding:{RelatedColumnID:90013,EntityTypeCode:'TEST'}}};
 assert.throws(()=>resolve(bad),/requires SQL Data Type int/);
 assert.throws(()=>resolve({...draft,gridSettings:{...draft.gridSettings,columns:[{ColumnID:90011}]}}),/filter columns/);
 console.log('PASS: generic owner type roundtrip, invalid field, duplicate field, missing filter and invalid code cases.');
}finally{fs.rmSync(out,{recursive:true,force:true});}
for(const f of ['src/components/inspector/editors/RelatedGridEditor.tsx','src/api/designerApi.ts']){
 const result=ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
 assert.deepEqual(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).map(d=>d.messageText),[],f);
}
const checks={
 'Server/Designer/Api/DesignerController.cs':['HttpGet("entity-types")','reader.ListEntityTypesAsync'],
 'Server/Designer/Persistence/DesignerReadRepository.cs':['FROM dbo.EntityTypes WHERE isActive=1'],
 'Server/Designer/Persistence/DesignerRelatedGridWriter.cs':['entityTypeCode=@Code AND isActive=1','typeColumn == relatedId','SectionOwnerBindingTypes.IsCompatible'],
 'Server/CodeGeneration/Metadata/GenerationMetadataReader.cs':['linkedComponents.Length == 0','owners.Length != 1','pending.Add(owners[0])'],
 'Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs':['BuildOwnerModel(snapshot,owner)','BuildFormPlan(snapshot,definition,ownerModel)','IndependentFormOnly=true','Specialized SectionGrid requires a declared compatible context/dependency contract'],
 'Server/ChangeManagement/Review/WorkspaceGenerationPreview.cs':['RenderWorkspaceFilesAsync(model,workspace,sources,ct)','OrdinaryPaths(owner,ct)','RenderAsync(owner with','OwnerDesignPageId=owner.PageId','SharedRegistrationComposer.Compose(module,workspace,sources,own,serverRoot,ct,combined)','ReadHash(path,source.Hash)'],
 'Server/ChangeManagement/Review/SharedRegistrationComposer.cs':['priorShared.TryGetValue(path','FreshWorkspacePolicy.IsShared(path)'],
 'Server/ChangeManagement/Review/FreshWorkspacePolicy.cs':['ArtifactId(ownerDesignPageId.Value, templateId, path)','fresh.design.'],
 'Server/Templates/StandardCrud/React/SectionCrudForm.sbn':['useAdd{{ entity_name }}Mutation','useSave{{ entity_name }}Mutation','.unwrap()','matchesOwner'],
 'Server/Templates/StandardCrud/React/SectionList.sbn':['useDelete{{ entity_name }}Mutation','await remove(id).unwrap()','criteriaAdvanced','Object.entries(owner)'],
};
for(const [f,needles] of Object.entries(checks)){const s=fs.readFileSync(f,'utf8');for(const n of needles)assert(s.includes(n),`${f}: ${n}`);}
console.log('PASS: 10 source connectivity groups; two modified UI files syntax checked. C# and runtime behavior are not executed.');
