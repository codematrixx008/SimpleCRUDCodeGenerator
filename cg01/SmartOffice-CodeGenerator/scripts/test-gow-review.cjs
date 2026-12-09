// Executes the production projection and retained selection gate for unrelated designs.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'gow-review-'));
try {
 execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/generationReview.ts'],{stdio:'inherit'});
 const {generationIssues}=require(path.join(out,'model/generationReview.js'));
 const {selectionReady}=require(path.join(out,'model/freshWorkspaceApproval.js'));
 for(const module of ['Shipment','Enrollment']) {
  const cause='Required declared runtime dependency is not verified.';
  const changes=[{changeId:'a',groupId:'g',status:'New',operation:'Write',relativePath:'client/a.tsx',requiredChangeIds:[]},{changeId:'b',groupId:'independent',status:'New',operation:'Write',relativePath:'client/b.ts',requiredChangeIds:[]}];
  const preview={mode:'GenerationOnly',canApply:false,canPublish:true,canExport:true,approval:{scope:'Project',changes,groups:[{groupId:'g',pageIds:[2,3],changeIds:['a']}],diagnostics:[2,3].map(page=>({code:'OUTPUT_DECLARED_SECTION',message:`Page ${page}: ${cause}`,severity:'error',groupId:'g'}))},projectIssues:[2,3].map(pageId=>({code:'OUTPUT_DECLARED_SECTION',message:cause,pageId})),outputPlan:{roots:[{pageId:2,pageKey:module+'Form'},{pageId:3,pageKey:module+'Section'}]}};
  preview.registrations=[{relativePath:'integration/registrations.json',status:'Review',message:'Routine target integration instructions'},{relativePath:'database/Review/GeneratedMetadata/deployment.sql',status:'Review',message:'Optional SQL instructions'}];
  let issues=generationIssues(preview,[],{});
  assert.equal(issues.length,1); assert.equal(issues[0].severity,'blocking'); assert.equal(issues[0].designs.length,2); assert(issues[0].nextStep);
  assert(!issues.some(i=>i.id==='apply-disabled'));
  assert.equal(generationIssues(preview,['b'],{})[0].severity,'warning');
  assert(!selectionReady(preview.approval,['a'],{})); assert(selectionReady(preview.approval,['b'],{}));
  assert.equal(generationIssues({...preview,projectIssues:[],approval:{...preview.approval,diagnostics:[]}},[],{}).length,0);
  const modelCause='Unsupported exact-number metadata (D009).';
  issues=generationIssues({...preview,approval:{...preview.approval,diagnostics:[{code:'OUTPUT_MODEL',severity:'warning',message:`Page 1 excluded/blocked: ${modelCause}`}]},projectIssues:[{code:'OUTPUT_MODEL',message:modelCause,pageId:1}]},[],{});
  assert.equal(issues.length,1); assert.equal(issues[0].severity,'blocking'); assert(issues[0].message.includes('D009'));
  // Distinct causes remain separate; identical causes combine affected designs.
  issues=generationIssues({...preview,projectIssues:[...preview.projectIssues,{code:'OUTPUT_MODEL',message:'Different cause',pageId:1}]},['a'],{});
  assert.equal(issues.length,2);
 }
 console.log('PASS output diagnostics: two unrelated modules, duplicate approval/project/page causes grouped, clean output has no fake Apply error, excluded-model failure visible, selected groups remain blocked and independent groups remain allowed.');
} finally {fs.rmSync(out,{recursive:true,force:true});}
