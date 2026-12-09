#!/usr/bin/env python3
"""Source contract + independent rollback filesystem oracle; not native C# execution."""
from pathlib import Path
import tempfile, hashlib, json, shutil
root=Path(__file__).resolve().parents[1]
read=lambda p:(root/p).read_text(encoding='utf-8')
service=read('Server/Workspace/Bootstrap/BootstrapLifecycleService.cs')
runner=read('Server/Workspace/Bootstrap/BootstrapOperationRunner.cs')
controller=read('Server/Workspace/Api/WorkspaceBootstrapController.cs')
store=read('Server/Workspace/Bootstrap/BootstrapOperationStore.cs')
publication=read('Server/Workspace/Bootstrap/BootstrapPublication.cs')
rollback=read('Server/Workspace/Bootstrap/BootstrapRollback.cs')
workspace=read('Server/Workspace/Services/WorkspaceService.cs')
rollbackService=read('Server/ChangeManagement/Apply/WorkspaceRollbackService.cs')
program=read('Server/Program.cs') + '\n'.join(p.read_text() for p in sorted(root.glob('Server/**/*Registration.cs')))
assert '[ServiceFilter(typeof(WorkspaceAccessFilter))]' in controller
for path in ['prepare','plans/{planId}/files','plans/{planId}/files/{fileId:int}','plans/{planId}/files/{fileId:int}/download','plans/{planId}/download','start','active','operations/{operationId}','operations/{operationId}/cancel','recover']:
    assert f'"{path}"' in controller, path
assert 'operations.Create(plan, request.OperationId, targetExists, request.Fingerprint, directoryIdentity)' in service
assert service.index('operations.Create(plan, request.OperationId') < service.index('runner.Enqueue(plan, operation, lease)') < service.index('lease = null')
assert 'Channel.CreateBounded' in runner and 'BackgroundService' in runner and 'job.Lease.Dispose()' in runner
assert 'publication.Recover(job.Plan' in runner and 'ProgressKnown' in service
assert workspace.index('bootstrap?.Read(workspace)') < workspace.index('var identity = ReadPortableIdentity(workspace.RootPath)')
assert 'GetForSession' in read('Server/Workspace/Services/LocalWorkspaceSetupService.cs')
assert 'BOOTSTRAP_PENDING' in workspace and 'if (!allowPending)' in workspace
assert 'WorkspaceAccessFilter' in controller and 'registrations.ReadActiveId() != id' in service
assert 'Fingerprint(plan, targetExists, directoryIdentity) != request.Fingerprint' in service and 'SequenceEqual(plan.Files.Select' in publication
assert 'File.Move(from, to, false)' in rollback and 'File.Delete(' not in rollback and 'Directory.Delete(root, false)' in rollback
assert rollback.index('operations.BeginRollback') < rollback.index('File.Move(from, to, false)')
assert 'source.Overlaps(saved)' in rollback and 'InspectDigests(files, archive' in rollback
assert 'bootstrapRollback.Apply' in rollbackService and 'bootstrapRollback.Resume' in rollbackService
assert 'BootstrapCopy' in read('Server/Workspace/Api/WorkspacesController.cs') and 'BootstrapRollback' in read('Server/Workspace/Api/WorkspacesController.cs')
assert 'AddHostedService<CodeGenerator.Api.Bootstrap.BootstrapOperationRunner>' in program
assert 'AddSingleton<CodeGenerator.Api.Bootstrap.BootstrapLifecycleService>' in program
assert 'WorkspaceStore.AtomicBytes' in store and 'CopyStarted' in store
print('PASS bootstrap API/DI, durable intent before enqueue, shared lease, pending gate, reviewed rollback dispatch and history projection source contracts.')
# Independent filesystem oracle: use actual trusted payload, simulate interrupted moves, exact
# archive recovery, refusal to adopt unexpected content. This is not C# implementation execution.
from reference_roots import bootstrap_root
base=bootstrap_root(); entries=json.loads((base/'base-project-manifest.json').read_text())['files']
expected={e['relativePath']:e['sha256'] for e in entries}
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def inventory(directory):
    result={}
    for p in directory.rglob('*'):
        if p.is_symlink(): raise ValueError('link')
        if p.is_file():
            rel=p.relative_to(directory).as_posix()
            if expected.get(rel)!=sha(p): raise ValueError('conflict '+rel)
            result[rel]=p
    return result
with tempfile.TemporaryDirectory(prefix='bpo-rollback-oracle-') as temp:
    target=Path(temp)/'target'; archive=Path(temp)/'archive'; target.mkdir(); archive.mkdir(); inode=target.stat().st_ino
    for rel in expected:
        out=target/rel;out.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(base/rel,out)
    sentinel=target/'developer.txt';sentinel.write_text('keep')
    try: inventory(target); raise AssertionError('developer file must block rollback')
    except ValueError: assert sentinel.read_text()=='keep' and not list(archive.iterdir())
    sentinel.unlink() # disposable fixture only
    for rel in list(expected)[:100]:
        out=archive/rel;out.parent.mkdir(parents=True,exist_ok=True);(target/rel).rename(out)
    src=inventory(target);saved=inventory(archive);assert len(src)==1770 and len(saved)==100 and not src.keys() & saved.keys()
    for rel,path in src.items():
        out=archive/rel;out.parent.mkdir(parents=True,exist_ok=True);assert not out.exists();path.rename(out)
    assert len(inventory(archive))==1870 and not inventory(target)
    for d in sorted([p for p in target.rglob('*') if p.is_dir()],key=lambda p:len(p.parts),reverse=True):d.rmdir()
    assert target.stat().st_ino==inode and not list(target.iterdir())
    print('PASS independent rollback oracle: 100 + 1770 resumed moves; exact archive, original empty target identity, developer file protected.')
