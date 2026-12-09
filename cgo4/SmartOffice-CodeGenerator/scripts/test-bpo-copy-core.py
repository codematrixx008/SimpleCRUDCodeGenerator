#!/usr/bin/env python3
"""Independent filesystem/contract oracle for BPO-01–03 foundation.
Does not execute the C# implementation; native checks are --bpo-copy-core.
"""
from pathlib import Path
import hashlib
import json
import os
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
from reference_roots import bootstrap_root
BASE = bootstrap_root()
read = lambda name: (ROOT / name).read_text(encoding='utf-8')
sha = lambda data: hashlib.sha256(data).hexdigest()
manifest = json.loads((BASE / 'base-project-manifest.json').read_bytes())
entries = manifest['files']
assert len(entries) == 1870
expected = {entry['relativePath']: entry for entry in entries}
assert len(expected) == 1870
assert len({path.casefold() for path in expected}) == 1870
assert all(sha((BASE / path).read_bytes()) == e['sha256'] for path, e in expected.items())
assert all((BASE / path).stat().st_size == e['sizeBytes'] for path, e in expected.items())

# Verify the implementation connections and critical boundaries, without claiming a C# run.
provider = read('Server/Workspace/Services/BaseProjectProvider.cs')
skeleton = read('Server/Workspace/Services/ProjectSkeletonProvider.cs').split('public ProjectGenerationResult PlanBaseProject', 1)[1].split('public ProjectGenerationResult Plan(', 1)[0]
plan = read('Server/Workspace/Bootstrap/BootstrapCopyPlan.cs')
writer = read('Server/Workspace/Bootstrap/BootstrapFileWriter.cs')
publication = read('Server/Workspace/Bootstrap/BootstrapPublication.cs')
journal = read('Server/Workspace/Bootstrap/BootstrapOperationStore.cs')
preview = read('Server/ChangeManagement/Review/WorkspacePreviewService.cs')
revalidate = preview.split('public async Task RevalidateAsync', 1)[1]
apply = read('Server/ChangeManagement/Apply/WorkspaceChangeApplyService.cs')
index = read('Server/Workspace/FileInventory/WorkspaceFileIndex.cs')
source = read('Server/Workspace/FileInventory/WorkspaceSourceReader.cs')
assert 'ReadVerifiedSnapshot' in provider and 'ReadVerifiedSnapshot' in skeleton and 'ReadVerifiedSnapshot' in plan
assert 'ReadVerifiedFile(' not in skeleton and 'BaseProjectProvider.Verify(' not in skeleton
assert '"skeleton." + GenerationPlanner.Fingerprint(entry.RelativePath)' in plan and '"BaseCopy"' in plan
for call in ['WorkspacePortableState.ProjectBytes', 'WorkspacePortableState.ManifestBytes']:
    assert call in plan and call in apply
assert 'FileMode.CreateNew' in writer and 'FileOptions.WriteThrough' in writer and 'stream.Flush(true)' in writer
assert 'File.Delete(' not in writer and 'Directory.Delete(' not in writer
assert 'ResumeVerifiedCopy' in publication and 'Directory.Move(stage, root)' in publication
assert publication.index('operations.Transition(operation, "Publishing")') < publication.index('Directory.Move(stage, root)')
assert 'WorkspaceStore.AtomicBytes(path, bytes)' in journal
assert 'ReadForPreview' in preview and 'ReadForPreview' not in revalidate and 'sources.Read(workspace, change.RelativePath)' in revalidate
assert 'ReadForPreview' not in apply and apply.count('await previews.RevalidateAsync(preview, ct)') == 2
assert 'FileSystemWatcher' in index and 'watcher.Error' in index and 'Clear()' in index and 'MaxBytes' in index
assert 'paths.Source(workspace, relative)' in source and 'index.Read(workspace.RootPath, path' in source
assert 'AddSingleton<WorkspaceFileIndex>()' in read('Server/Workspace/WorkspaceRegistration.cs')
assert read('Server/ChangeManagement/Apply/WorkspaceTransactionExecutor.cs').count('finally { fileIndex?.InvalidateAll(); }') == 2
assert '--bpo-copy-core' in read('tests/CodeGenerator.Generation.Tests/Program.cs')
assert 'BaseProjectProvider.ManifestHash' in plan and 'BaseProjectProvider.ManifestHash' in skeleton
print('PASS source connectivity: trusted snapshot, portable-state parity, single-write copy, durable intent, no-overwrite publication, cache boundaries, two authoritative Apply revalidations.')

# Actual disposable filesystem exercise of the intended copy/resume invariant.
# The Python implementation is an independent oracle, not a C# benchmark.

def scan(directory):
    found = {}
    for path in directory.rglob('*'):
        if path.is_symlink():
            raise ValueError('link')
        if path.is_file():
            rel = path.relative_to(directory).as_posix()
            if rel not in expected or sha(path.read_bytes()) != expected[rel]['sha256']:
                raise ValueError('unexpected or modified: ' + rel)
            found[rel] = path
    return found

def copy_missing(directory, count=None):
    found = scan(directory)
    writes = 0
    for rel in expected:
        if rel in found:
            continue
        if count is not None and writes == count:
            break
        dest = directory / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open('xb') as stream:
            stream.write((BASE / rel).read_bytes())
            stream.flush()
            os.fsync(stream.fileno())
        writes += 1
    return writes

with tempfile.TemporaryDirectory(prefix='bpo-oracle-') as temp:
    root = Path(temp)
    stage = root / 'stage'
    target = root / 'target'
    stage.mkdir()
    start = time.perf_counter()
    assert copy_missing(stage, 100) == 100 and not target.exists()
    sentinel = stage / 'unexpected.txt'
    sentinel.write_text('developer content')
    try:
        copy_missing(stage)
        raise AssertionError('unexpected entry must block recovery')
    except ValueError:
        assert sentinel.read_text() == 'developer content'
    sentinel.unlink()  # disposable fixture only
    assert copy_missing(stage) == 1770
    assert len(scan(stage)) == 1870
    stage.rename(target)
    assert not stage.exists() and len(scan(target)) == 1870
    assert copy_missing(target) == 0
    print(f'PASS disposable single-copy/resume/rename oracle: 100 + 1770 writes, 1870 exact files, unexpected file preserved, {time.perf_counter()-start:.3f}s (Python filesystem proxy).')
    direct = root / 'existing'
    direct.mkdir()
    identity = direct.stat().st_ino
    assert copy_missing(direct) == 1870
    assert len(scan(direct)) == 1870 and direct.stat().st_ino == identity
    sample = direct / next(iter(expected))
    sample.write_bytes(sample.read_bytes() + b'changed')
    try:
        copy_missing(direct)
        raise AssertionError('edited file must block recovery')
    except ValueError:
        assert sample.read_bytes().endswith(b'changed')
    print('PASS existing-directory oracle: 1870 exact files, directory inode retained on Linux, edited content preserved. Windows ACL verification remains separate.')
