#!/usr/bin/env python3
"""BPO-02C/03/08/09 source wiring and independent portable evidence oracle.
Native C# and rendered browser execution are intentionally not claimed here.
"""
from pathlib import Path
import json, tempfile, uuid, hashlib
root=Path(__file__).resolve().parents[1]
read=lambda p:(root/p).read_text(encoding='utf-8')
fresh=read('Server/ChangeManagement/Review/FreshWorkspaceLifecycle.cs')
model=read('Server/ChangeManagement/Review/WorkspaceModelPreview.cs')
assert 'advisoryComparison: true' in fresh and 'advisoryComparison: false' in fresh
assert 'advisory ? sources.ReadForPreview' in model and ': sources.Read(' in model
assert 'InvalidatePreviewIndex()' in fresh
assert 'artifact.Ownership != "BaseCopy"' in read('Server/ChangeManagement/History/WorkspaceManifestStore.cs')
receipt=read('Server/Workspace/Bootstrap/BootstrapPortableReceipt.cs')
publication=read('Server/Workspace/Bootstrap/BootstrapPublication.cs')
assert 'plan.WithFirstFile(IntentPath' in receipt
assert 'intent.SequenceEqual(receipt)' in receipt and 'File.Move(temp, path, false)' in receipt
assert 'BootstrapPortableReceipt.Complete(root, operation)' in publication
assert publication.index('BootstrapPortableReceipt.Complete(root, operation)') < publication.index('operations.Transition(operation, "Committed")')
assert 'BootstrapDirectoryIdentity.Hold(stage, operation.DirectoryIdentity)' in publication
assert 'BootstrapDirectoryIdentity.Hold(root, operation.DirectoryIdentity)' in publication
assert 'ReadCommitted' in read('Server/Workspace/Services/WorkspaceService.cs')
assert 'BootstrapImported' in read('Server/Workspace/Api/WorkspacesController.cs')
assert 'RejectImportedBootstrap' in read('Server/ChangeManagement/Apply/WorkspaceRollbackService.cs')
for host in ['FreshModelPreviewDialog','WorkspaceSyncPanel']:
    ui=read('src/components/'+('generation' if host == 'FreshModelPreviewDialog' else 'changeManagement')+'/'+host+'.tsx')
    assert ('<ReviewDockWorkspace' if host == 'FreshModelPreviewDialog' else '<FileReviewWorkspace') in ui and '<FileExplorer' in ui and 'workspaceApi.downloadFile' in ui
assert '<FileComparer' in read('src/components/changeManagement/WorkspaceConflictReview.tsx')
controller=read('Server/ChangeManagement/Api/WorkspaceGenerationController.cs')
assert 'ExactGenerated(preview, change)' in controller and 'change.GeneratedHash' in controller
assert controller.index('if (preview.FreshPageId is not null)') < controller.index('await previews.RevalidateAsync(preview, ct)')
print('PASS advisory-only Fresh comparison, authoritative revalidation, portable commit ordering, imported history, shared review and exact export source wiring.')
# Independent oracle: interrupted portable receipt, matching receipt and tampering.
# This exercise is not execution of BootstrapPortableReceipt.cs.
with tempfile.TemporaryDirectory(prefix='bpo-portable-oracle-') as temp:
    root=Path(temp); state=root/'.codegen'; state.mkdir()
    intent=state/'bootstrap-intent.json'; receipt=state/'bootstrap-receipt.json'
    record={'version':1,'operationId':uuid.uuid4().hex,'projectId':uuid.uuid4().hex,'inventoryHash':hashlib.sha256(b'fixture').hexdigest()}
    payload=json.dumps(record).encode()
    def complete():
        return intent.exists() and receipt.exists() and intent.read_bytes()==receipt.read_bytes()==payload
    intent.write_bytes(payload); assert not complete()
    staged=root/'receipt.tmp'; staged.write_bytes(payload); assert not complete()
    staged.rename(receipt); assert complete()
    receipt.write_bytes(b'changed'); assert not complete()
    assert intent.read_bytes()==payload and receipt.read_bytes()==b'changed'
print('PASS independent portable-evidence oracle: incomplete intent, pre-publication interruption, exact completion and changed receipt rejection.')
