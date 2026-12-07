#!/usr/bin/env python3
"""Source and pinned-byte guards for the native Base workspace integration.
These assertions do not execute C# or stand in for the native lifecycle test.
"""
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
read = lambda name: (ROOT / name).read_text(encoding='utf-8')
pack = ROOT / 'Server/Templates/SmartOffice/Skeleton/HRMS-Dec01'
manifest = json.loads((pack / 'manifest.json').read_bytes())
provider = read('Server/Workspace/Services/ProjectSkeletonProvider.cs')
policy = read('Server/ChangeManagement/Registry/ArtifactFilePolicy.cs')
preview = read('Server/ChangeManagement/Review/WorkspacePreviewService.cs')
apply = read('Server/ChangeManagement/Apply/WorkspaceChangeApplyService.cs')
writer = read('Server/ChangeManagement/Services/GeneratedProjectZipWriter.cs')
workspace = read('Server/Workspace/Services/WorkspaceService.cs')
assert hashlib.sha256((pack / 'manifest.json').read_bytes()).hexdigest() in provider
assert hashlib.sha256((ROOT / 'baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip').read_bytes()).hexdigest() == manifest['referenceSha256']
assert manifest['referenceSha256'] in provider
print('PASS: independent manifest and exact Dec01 archive hashes pinned')
copy = [x for x in manifest['files'] if x['operation'] != 'MetadataGeneration']
paths = [x['relativePath'] for x in copy]
assert len(paths) == 1707 and len({x.casefold() for x in paths}) == 1707
assert len(manifest['files']) == 1733 and all(not x['generatorWriteAllowed'] for x in manifest['files'])
for x in copy:
    data = (pack/'files'/x['relativePath']).read_bytes()
    assert len(data) == x['sizeBytes'] and hashlib.sha256(data).hexdigest() == x['sha256'], x['relativePath']
    assert len(data) <= 2_000_000
    assert len(x['relativePath']) <= 500 and all(re.fullmatch(r'[A-Za-z0-9_.-]+', p) for p in x['relativePath'].split('/'))
    data.decode('utf-8')
assert len([x for x in copy if (pack/'files'/x['relativePath']).read_bytes().startswith(b'\xef\xbb\xbf')]) == 1
print('PASS: exact 1,707 copied files, size and encoding constraints; 26 excluded artifacts')
# Reconcile all exact exceptions to the closed existing path policy.
extract = lambda name: set(re.findall(r'"([^"]+)"', re.search(name+r' = new\([^;]+?\{([^}]+)\};', policy, re.S).group(1)))
root_files, text_ext, binary_ext, exceptions = map(extract, ['RootFiles', 'TextExtensions', 'BinaryExtensions', 'HrmsCopyPaths'])
expected_exceptions = set()
for name in paths:
    p = Path(name); f = p.name
    normal = ((len(p.parts)>1 and p.parts[0] in ('client','server','scripts','database','assets')) or (len(p.parts)==1 and (f in root_files or p.suffix in ('.sln','.slnx')))) and (f in root_files or p.suffix in text_ext|binary_ext)
    if not normal or f.lower().startswith('.env'): expected_exceptions.add(name)
assert expected_exceptions == exceptions and len(exceptions)==5
assert 'IsHrmsCopyOnlyPath(relative) && !WorkspaceTargetContract.IsHrmsBase' in read('Server/Workspace/Services/WorkspacePathValidator.cs')
assert 'Reviewed HRMS tooling paths are reserved for Base source copy.' in read('Server/ChangeManagement/Registry/ArtifactRegistry.cs')
print('PASS: all 1,707 paths fit policy; five exact exceptions, no general secret or extension allowance')
assert 'Mode == "New" ? WorkspaceTargetContract.HrmsBase' in read('Server/Workspace/Services/LocalWorkspaceSetupService.cs')
assert 'HasHrmsContract' in workspace and 'HRMS_CONTRACT_REVIEW' in workspace
assert 'WorkspaceContract = workspace.TargetContract' in preview and 'PlanHrms' in read('Server/CodeGeneration/Adapters/WorkspaceGenerationSource.cs')
assert 'hrmsCopy && (workspace.Mode != "New" || request.Generation.Scope != "SkeletonOnly"' in preview
assert 'HRMS_BASE_ONLY' in read('Server/ChangeManagement/Registry/WorkspaceRegistryService.cs')
assert 'JsonIgnore' in read('Server/CodeGeneration/Contracts/ProjectGenerationRequest.cs')
print('PASS source guard: native registration and preview route copy-only contract, legacy registry blocked')
assert 'ExactCopyBytes = bytes' in provider
assert 'byte[] Bytes() => ExactCopyBytes ??' in read('Server/CodeGeneration/Contracts/RenderedArtifact.cs')
assert 'binary || hrmsCopy ? artifact.Bytes()' in preview and 'artifact.ContentKind == "Binary" || hrmsCopy ? artifact.Bytes()' in preview
assert 'if (!binary && !hrmsCopy)' in preview and '&& !hrmsCopy) await validator.ValidateAsync' in apply
assert 'HRMS_COPY_ONLY' in preview and 'HRMS_COPY_ONLY' in apply
assert 'hrmsCopy ? "BaseCopy" : "Generated"' in apply and 'artifact.Ownership != "BaseCopy"' in read('Server/ChangeManagement/History/WorkspaceManifestStore.cs')
assert 'backups.Prepare(workspace' in apply and 'executor.Apply(workspace' in apply
assert 'if (!hrmsCopy) pendingSnapshots' in apply
assert 'hrmsCopy ? ProjectSkeletonProvider.HrmsReferenceHash' in writer and '".codegen/project.json"' in writer
print('PASS source guard: exact byte copy, no authored SQL reclassification, no merge, journal/rollback retained, portable ZIP marker')
assert '--hrms-base-workspace' in read('tests/CodeGenerator.Generation.Tests/Program.cs')
print('PASS: native lifecycle test registered (not executed by this script)')
