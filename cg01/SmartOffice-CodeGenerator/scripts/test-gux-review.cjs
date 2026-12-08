// Actual production diagnostic projection and approval gate, compiled as TypeScript.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gux-review-'));
try {
 execFileSync('tsc',['--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',dir,'src/model/generationReview.ts'],{stdio:'inherit'});
 const {generationIssues}=require(path.join(dir,'model/generationReview.js'));
 const {selectionReady}=require(path.join(dir,'model/freshWorkspaceApproval.js'));
 const a={changeId:'a',relativePath:'a.ts',status:'Untracked',requiredChangeIds:['b']}, b={changeId:'b',relativePath:'b.ts',status:'Update',requiredChangeIds:['a']};
 const registrations=[{relativePath:'a.ts',status:'Conflict',message:'Ownership conflict',dependencies:[]},{relativePath:'sql.sql',status:'Blocked',message:'Optional SQL blocked',dependencies:[]},{relativePath:'reused.ts',status:'Reused',message:'No change',dependencies:[]}];
 const approval={changes:[a,b],diagnostics:[{code:'REGISTRATION_REVIEW',severity:'error',message:'a.ts: Ownership conflict'},{code:'INFO',severity:'info',message:'Internal success'},{code:'W',severity:'warning',message:'Check runtime'}]};
 const preview={canApply:false,approval,registrations,reviewNotes:['unclassified note']};
 const issues=generationIssues(preview,['a'],{});
 assert.equal(issues.filter(i=>i.severity==='blocking').length,1);
 assert.equal(issues[0].path,'a.ts');
 assert(issues.some(i=>i.path==='sql.sql'&&i.severity==='warning'));
 assert(issues.some(i=>i.id==='deps-a')); assert(issues.some(i=>i.id==='review-a'));
 assert(!issues.some(i=>i.title==='INFO'||i.path==='reused.ts'||i.message==='unclassified note'));
 assert(!selectionReady(approval,['a','b'],{a:'AcceptGenerated'}));
 const ok={...approval,diagnostics:[]};
 assert(!selectionReady(ok,['a'],{a:'AcceptGenerated'}));assert(!selectionReady(ok,['a','b'],{}));
 assert(selectionReady(ok,['a','b'],{a:'AcceptGenerated'}));
 assert(!generationIssues({...preview,canApply:true,approval:ok,registrations:[]},['a','b'],{a:'AcceptGenerated'}).length);
 assert(generationIssues({...preview,approval:ok,registrations:[]},[],{}).some(i=>i.id==='apply-disabled'));
 console.log('PASS diagnostic de-duplication, exact backend severity, optional SQL non-blocking classification, unknown notes not guessed, dependency selection and explicit review gate.');
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
