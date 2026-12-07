// Executes the actual TS selection predicate; static guards for server code are NOT native execution.
const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {execFileSync}=require('node:child_process');
const compiler=process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'cg-fresh-approval-'));
try {
 execFileSync(process.execPath,[compiler,'--strict','--skipLibCheck','--target','ES2020','--module','commonjs','--outDir',out,'src/model/freshWorkspaceApproval.ts'],{stdio:'inherit'});
 const {selectionReady}=require(path.join(out,'model/freshWorkspaceApproval.js'));
 const c=(changeId,status,requiredChangeIds=[],operation='Write')=>({changeId,status,requiredChangeIds,operation});
 const view={changes:[c('a','Create',['b','s']),c('b','Untracked',['a','s']),c('s','Untracked',['a','b']),c('sql','Create'),c('u','Unchanged'),c('p','PreserveDeveloperChange'),c('m','Merge'),c('d','DeletedExternally'),c('x','Conflict'),c('r','Update',[],'Retire')],diagnostics:[]};
 assert(!selectionReady(view,[],{})); assert(!selectionReady(view,['a'],{})); assert(!selectionReady(view,['a','b','s'],{}));
 assert(selectionReady(view,['a','b','s'],{b:'AcceptGenerated',s:'AcceptGenerated'}));
 assert(!selectionReady(view,['a','b','s'],{b:'KeepCurrent',s:'AcceptGenerated'}));
 assert(selectionReady(view,['sql'],{})); assert(!selectionReady(view,['sql','sql'],{})); assert(!selectionReady(view,['unknown'],{}));
 for(const id of ['u','p','r']) assert(!selectionReady(view,[id],{[id]:'AcceptGenerated'}));
 const renameView={changes:[c('old','Retire',['new'],'Retire'),c('new','Create',['old'])],diagnostics:[]};
 assert(!selectionReady(renameView,['old'],{})); assert(selectionReady(renameView,['old','new'],{}));
 assert(!selectionReady(view,['m'],{})); assert(selectionReady(view,['m'],{m:'UseMerged'}));
 for(const id of ['d','x']) {assert(!selectionReady(view,[id],{})); assert(selectionReady(view,[id],{[id]:'AcceptGenerated'}));}
 assert(!selectionReady({...view,diagnostics:[{severity:'error'}]},['sql'],{}));
 console.log('PASS actual strict-compiled TypeScript selection predicate: dependencies, explicit adoption/merge, no unscoped retirement, coherent section rename, SQL independent, diagnostics');
 const read=p=>fs.readFileSync(p,'utf8');
 const policy=read('Server/ChangeManagement/Review/FreshWorkspacePolicy.cs'), life=read('Server/ChangeManagement/Review/FreshWorkspaceLifecycle.cs');
 const apply=read('Server/ChangeManagement/Apply/WorkspaceChangeApplyService.cs'), backup=read('Server/ChangeManagement/Apply/WorkspaceBackupService.cs'), journal=read('Server/ChangeManagement/Apply/WorkspaceTransactionJournal.cs'), rollback=read('Server/ChangeManagement/Apply/WorkspaceRollbackService.cs');
 const preview=read('Server/ChangeManagement/Review/WorkspacePreviewService.cs');
 for(const token of ['EnableFreshTestApply','FreshApplyTestRoot','IsDevelopment()','LocalApproval','WorkspaceTargetContract.IsBaseProject','FreshAR02']) assert(policy.includes(token),token);
 for(const token of ['manifests.Read','snapshots.Read','comparison.Compare','cache.AddFresh','FreshPageId: pageId','stage: false','preview.ManifestHash','preview.DependencyHashes','RequireActive','ValidateBatchAsync','RequiredChangeIds']) assert(life.includes(token),token);
 for(const token of ['freshApply != freshOnly','PREVIEW_DIAGNOSTICS','FRESH_SELECTION','DEPENDENCY_SELECTION','CONFLICT_UNRESOLVED','executor.RecoverPending','backups.Preflight','snapshots.ValidatePending','backups.Prepare','executor.Apply','executor.Commit','FreshWorkspacePolicy.Scope']) assert(apply.includes(token),token);
 assert(apply.indexOf('await previews.RevalidateAsync')<apply.indexOf('backups.Prepare'));
 assert(backup.includes('FreshAR02')&&backup.includes('"before/" + write.RelativePath'));
 assert(journal.includes('FreshAR02')&&journal.includes('FreshWorkspacePolicy.AllowsOperation'));
 assert(rollback.includes('FreshWorkspacePolicy.Scope')&&rollback.includes('!preview.SupportsSelection'));
 assert(preview.includes('await fresh.RevalidateAsync')&&preview.includes('SQL_MERGE')&&preview.includes('FRESH_MERGE'));
 assert(!/SqlConnection|ExecuteNonQuery|ExecuteSql|Process\.Start/.test(life+apply));
 console.log('PASS server source guards: gated fresh route, no legacy rendering, retained bytes, state checks, scope and complete rollback; native not executed');
} finally {fs.rmSync(out,{recursive:true,force:true});}
