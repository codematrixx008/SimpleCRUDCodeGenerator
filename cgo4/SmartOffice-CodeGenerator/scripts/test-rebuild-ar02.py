"""AR02 source acceptance guard; native C#/Scriban/DB are separate gates."""
from pathlib import Path
import re,json,hashlib,zipfile
from reference_roots import bootstrap_root
r=Path(__file__).resolve().parents[1]; s=r/'Server'; cg=s/'CodeGeneration'; ref=bootstrap_root(); base=ref
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
m=json.loads((ref/'base-project-manifest.json').read_text()); assert sha(ref/'base-project-manifest.json')==re.search(r'ManifestHash = "([a-f0-9]{64})"',(s/'Workspace/Services/BaseProjectProvider.cs').read_text()).group(1)
files={str(p.relative_to(base)).replace('\\','/'):p for p in base.rglob('*') if p.is_file() and p.name != "base-project-manifest.json"}; assert len(files)==m['fileCount']==1870; assert set(files)=={e['relativePath'] for e in m['files']}; assert all(sha(files[e['relativePath']])==e['sha256'] and files[e['relativePath']].stat().st_size==e['sizeBytes'] for e in m['files'])
print('PASS 1870-file AR03 RuntimeMerged reference under BaseProject contract inventory and SHA-256; no overlay')
read=lambda p:(s/p).read_text(); b='Templates/StandardCrud/Backend/'
controller,repoiface,svciface,repo,svc=[read(b+x+'.sbn') for x in ('Controller','RepositoryInterface','ServiceInterface','Repository','Service')]; token=read('CodeGeneration/TokenBuilders/RepositoryServiceTokenBuilder.cs'); composer=read('ChangeManagement/Review/SharedRegistrationComposer.cs')
assert 'queries.GetAsync' not in controller and 'await service.GetAsync' in controller and 'Repository queries' not in controller
assert 'IWriteSession' not in repoiface+svc+repo and 'LockAsync' not in repoiface and 'GetAsync(int id, CancellationToken ct)' in svciface
assert all(x in repo for x in ['DbExecutor db','db.EnsureTransaction(masterData: true)','db.QuerySingleOrDefaultAsync','db.QuerySingleAsync','db.ExecuteAsync','RequireWriteReady()','new { KeyValue = id'])
assert all(x in svc for x in ['IWriteExecutor executor','repository.GetAsync','executor.ExecuteMasterDataAsync','repository.GetForUpdateAsync','service_concurrency_check','WriteRules.Patch','repository.PatchAsync'])
assert svc.index('repository.GetForUpdateAsync')<svc.index('service_concurrency_check')<svc.index('WriteRules.Patch')<svc.index('repository.PatchAsync')
assert all(x in token for x in ['SqlIsIdentity != true','SqlDataType != "int"','SoftDeleteColumnName','SqlIsNullable is null','SqlIsComputed is null','SqlIsRowVersion is null','field.FormCandidate','@KeyValue','WITH (UPDLOCK)','OUTPUT','model.EntityName','f.ColumnId','Convert.ToBase64String','ROW_VERSION_CONFLICT','Repository write preview blocked'])
assert not re.search(r'(?:SqlConnectionFactory|IWriteSession|SqlWriteExecutor)',repo+svc+repoiface)
assert 'WorkspaceTargetContract.IsBaseProject' in composer and 'backend.Length != 9' in composer and 'WriteBlockers(model).Length == 0' in composer and 'AddScoped<IWriteExecutor>' in composer
assert 'Phase 06' in composer and 'AR02_PREVIEW_ONLY' in read('ChangeManagement/Apply/WorkspaceChangeApplyService.cs') and 'AR02_TARGET_REQUIRED' in read('ChangeManagement/Api/FreshModelPreviewController.cs')
assert 'PlanBaseProject' in read('CodeGeneration/Adapters/WorkspaceGenerationSource.cs') and 'Mode == "New" ? WorkspaceTargetContract.BaseProject' in read('Workspace/Services/LocalWorkspaceSetupService.cs') and 'BaseProjectProvider.ReadVerifiedSnapshot' in read('Workspace/Services/ProjectSkeletonProvider.cs')
assert 'WorkspaceTargetContract.IsBaseProject' in read('ChangeManagement/Apply/DepartmentWorkspaceApplyService.cs')
program=(base/'server/ptsOffice.Api/Program.cs').read_text(); assert program.count('builder.Services.AddScoped<DbExecutor>();')==1 and program.count('builder.Services.AddScoped<IWriteExecutor>(sp => sp.GetRequiredService<DbExecutor>());')==1
assert (base/'scripts/check-module-structure.mjs').is_file(), 'AR03 reference includes its actual module structure verification script'
print('PASS actual source guards: service-only controller, no legacy sessions, parameterized repository, readiness guards, captured revision ordering, AR02 copy and DI preview gates')
print('Native C#/Scriban/DB/browser not executed by this script.')
