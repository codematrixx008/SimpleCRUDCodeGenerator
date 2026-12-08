// Executes production TypeScript selection and diagnostics; no server or filesystem Apply.
const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'pgw-selection-'));
try {
execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/freshWorkspaceApproval.ts','src/model/generationReview.ts'],{stdio:'inherit'});
const {selectionReady,selectProjectChange,selectEligibleProjectChanges}=require(path.join(out,'model/freshWorkspaceApproval.js'));
const {generationIssues}=require(path.join(out,'model/generationReview.js'));
const c=(changeId,groupId,requiredChangeIds=[],status='Create',relativePath='client/'+changeId)=>({changeId,groupId,requiredChangeIds,status,relativePath,operation:'Write'});
const view={scope:'Project',changes:[c('host','g',['component','shared']),c('component','g',['host']),c('shared','g',['host'],'Untracked'),c('blocked','b'),c('independent','i'),c('sql','s',[],'Create','database/Review/GeneratedMetadata/page-1-grid-1.sql'),c('unchanged',null,[],'Unchanged'),c('manual',null,[],'PreserveDeveloperChange')],diagnostics:[{severity:'error',code:'BLOCK',groupId:'b',message:'Fixture blocker'}]};
const sorted=a=>a.slice().sort();
assert.deepEqual(sorted(selectProjectChange(view,[],'component',true)),['component','host','shared']);
assert.deepEqual(selectProjectChange(view,['component','host','shared','independent'],'shared',false),['independent']);
assert.equal(selectionReady(view,['component'],{}),false);
assert.equal(selectionReady(view,['host','component','shared'],{}),false);
assert.equal(selectionReady(view,['host','component','shared'],{shared:'AcceptGenerated'}),true);
assert.equal(selectionReady(view,['blocked'],{}),false);
assert.equal(selectionReady(view,['independent'],{}),true);
assert.equal(selectionReady(view,['sql'],{}),true);
assert.deepEqual(sorted(selectEligibleProjectChanges(view)),['component','host','independent','shared']);
for(const ids of [['fake'],['independent','independent'],['unchanged'],['manual']])assert.equal(selectionReady(view,ids,{}),false);
assert.equal(selectionReady(view,['independent'],{independent:'KeepCurrent'}),false);
const global={...view,diagnostics:[...view.diagnostics,{severity:'error',code:'GLOBAL',message:'Global'}]};
assert.equal(selectionReady(global,['independent'],{}),false);assert.deepEqual(selectEligibleProjectChanges(global),[]);
const preview={canApply:true,approval:view};
assert.equal(generationIssues(preview,['independent'],{}).find(x=>x.title.includes('BLOCK')).severity,'warning');
assert.equal(generationIssues(preview,['blocked'],{}).find(x=>x.title.includes('BLOCK')).severity,'blocking');
console.log('PASS production selection: cyclic closure, reverse deselect, explicit adoption, independent group, scoped/global errors, optional SQL, unknown/duplicate IDs, preserved files, issue severity.');
}finally{fs.rmSync(out,{recursive:true,force:true});}
