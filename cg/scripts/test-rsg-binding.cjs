// Execute the actual binding contract, not a replacement implementation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rsg-binding-'));
process.on('exit', () => fs.rmSync(out, {recursive:true,force:true}));
execFileSync(process.execPath, [process.env.TSC_PATH || require.resolve('typescript/bin/tsc'), '--strict', '--skipLibCheck', '--target','ES2020','--module','commonjs','--outDir',out,'src/model/sectionGridBinding.ts'], {stdio:'inherit'});
const { defaultSectionGridBinding, resolveSectionGridBinding } = require(path.join(out,'model','sectionGridBinding.js'));
const doc = { schemas: { tables: { tables: [{id:8370,metadata:{primaryKeyColumnId:83701},columns:[{id:83701,metadata:{sqlDataType:'int'}}]},{id:8320,columns:[{id:83202,metadata:{sqlDataType:'int'}},{id:83203,metadata:{sqlDataType:'nvarchar'}}]},{id:8330,columns:[{id:83302,metadata:{sqlDataType:'nvarchar'}},{id:83402,metadata:{sqlDataType:'int'}}]}] } }, pages: [] };
const parent = { primaryTableId:8370 };
const section = (tableId, overrides = {}) => ({name:'Related',sectionType:'List',gridSettings:{tableId,executionMode:'Specialized'},relatedGrid:{...defaultSectionGridBinding(),ParentColumnID:83701,RelatedColumnID:tableId===8320?83202:83302,AddEditDesignPageID:5002,...(tableId===8330?{OwnerTypeBinding:{RelatedColumnID:83402,EntityTypeCode:'EMP'}}:{}),...overrides}});
const resolve = (s) => resolveSectionGridBinding(doc,parent,s,()=>null);
for(const table of [8320,8330]) for(const mode of ['popup','inline','inline-outside']) {
 const payload=resolve(section(table,{EditorMode:mode}));
 assert.equal(payload.EditorMode,mode); assert.equal(payload.AddEditDesignPageID,5002); assert.equal(payload.ParentColumnID,83701);
 if(table===8330) assert.deepEqual(payload.OwnerTypeBinding,{RelatedColumnID:83402,EntityTypeCode:'EMP'});
}
assert.equal(resolve(section(8320,{EditorMode:undefined})).EditorMode,'popup');
assert.throws(()=>resolve(section(8320,{EditorMode:'drawer'})),/Invalid editor mode/);
assert.throws(()=>resolve(section(8320,{RelatedColumnID:83203})),/Unsupported owner storage type/);
assert.throws(()=>resolve(section(8330,{OwnerTypeBinding:undefined})),/Unsupported owner storage type/);
assert.equal(resolve(section(8330,{OwnerTypeBinding:{RelatedColumnID:83402,EntityTypeCode:'OTHER'}})).OwnerTypeBinding.EntityTypeCode,'OTHER');
assert.throws(()=>resolve({...section(8330),gridSettings:{tableId:8330,executionMode:'Standard'}}),/Unsupported owner storage type/);
assert.throws(()=>resolve(section(8320,{AddEditDesignPageID:undefined})),/Add\/Edit design/);
console.log('PASS: 6 module/mode combinations, legacy default and 5 negative binding cases.');
const checks = {
 'src/components/inspector/editors/RelatedGridEditor.tsx':['generateRelatedSection(section.id)','EditorMode','OwnerTypeBinding'],
 'src/App.tsx':['Link this placement to a valid reusable SectionList design','hasPendingDesignerChanges(doc)','setExplorerGenerationPage(component.PageID)',"setFreshArtifact('SG01')"],
 'src/components/dialogs/FormSchemaDialog.tsx':['relatedSection: selection.relatedSection','WorkspaceSyncPanel'],
 'Server/Designer/Persistence/DesignerRepository.cs':['DesignerRelatedGridWriter.ValidateAsync','DesignerReadbackVerifier'],
 'Server/Compatibility/Repositories/FormSchemaReadRepository.cs':['LoadRelatedAsync','IsolationLevel.Serializable','ReadPageAsync(connection, tx, id'],
 'Server/Compatibility/Generation/Services/DesignComponentGenerationService.cs':['RelatedSectionGeneration.Render','repository.LoadRelatedAsync','RelatedWorkspaceAsync','STALE_PLAN','FileDependencies'],
 'Server/Compatibility/Generation/Services/RelatedSectionGeneration.cs':['FormComponent=','RenderForm(','renderPair(child, childRequest)','SaveEmployeeFirst','RELATED_TARGET_NOT_REVIEWED','GridID 1005 or 1006'],
 'Server/ChangeManagement/Review/WorkspacePreviewService.cs':['RelatedSectionRegistration','RequiredChangeIds','RevalidateAsync'],
 'Server/ChangeManagement/Apply/WorkspaceChangeApplyService.cs':['DEPENDENCY_SELECTION','RevalidateAsync','executor.Apply'],
};
for (const [file,tokens] of Object.entries(checks)) for(const token of tokens) assert(fs.readFileSync(file,'utf8').includes(token),`${file}: ${token}`);
console.log('PASS: 9 source connectivity groups (source inspection only, not native execution).');
