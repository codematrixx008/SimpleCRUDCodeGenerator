using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

/// <summary>Recoverable single-write publication. All calls require the shared workspace write lease.
/// The lifecycle API must gate generic Apply until the operation is committed, and integrate history/rollback
/// before exposing this class as the default Initialize Project path.</summary>
public sealed class BootstrapPublication(BootstrapOperationStore operations, WorkspacePathValidator paths)
{
    internal BootstrapOperation Start(BootstrapCopyPlan plan, string operationId, CancellationToken ct, Action<BootstrapCopyProgress>? progress = null)
    {
        var root = paths.Root(plan.Workspace.RootPath);
        var prior = operations.Read(plan.Workspace);
        if (prior is not null && prior.State != "RolledBack")
        {
            if (prior.OperationId != operationId) throw new WorkspaceException("BOOTSTRAP_OPERATION_EXISTS", "Recover the existing operation before starting another.", 409);
            return Resume(plan, prior, ct, progress);
        }
        if (File.Exists(root)) throw Conflict("Target is a file.");
        var exists = Directory.Exists(root);
        if (exists && Directory.EnumerateFileSystemEntries(root).Any()) throw Conflict("New target must be empty.");
        if (!exists && !Directory.Exists(Path.GetDirectoryName(root)))
            throw Conflict("Create the target's parent directory first; bootstrap never creates unapproved ancestor directories.");
        var operation = operations.Create(plan, operationId, exists);
        return Resume(plan, operation, ct, progress);
    }

    internal BootstrapOperation Recover(BootstrapCopyPlan plan, CancellationToken ct, Action<BootstrapCopyProgress>? progress = null)
    {
        var operation = operations.Read(plan.Workspace) ?? throw new WorkspaceException("BOOTSTRAP_OPERATION_NOT_FOUND", "No bootstrap operation exists.", 404);
        return Resume(plan, operation, ct, progress);
    }

    private BootstrapOperation Resume(BootstrapCopyPlan plan, BootstrapOperation operation, CancellationToken ct, Action<BootstrapCopyProgress>? progress)
    {
        if (operation.PlanFingerprint != plan.PlanFingerprint || !operation.Files.SequenceEqual(plan.Files.Select(file => new BootstrapFileDigest(file.RelativePath, file.Sha256, file.Bytes.Length))))
            throw new WorkspaceException("BOOTSTRAP_STALE_PLAN", "Reviewed inventory or portable state changed. Preserve the target; do not resume.", 409);
        if (operation.State is "RollingBack" or "RolledBack") throw new WorkspaceException("BOOTSTRAP_STATE", "This operation belongs to rollback recovery.", 409);
        if (operation.State == "Committed") return operation; // idempotent receipt, not permission to overwrite developer edits
        plan = BootstrapPortableReceipt.BindIntent(plan, operation);
        var root = paths.Root(plan.Workspace.RootPath);
        var stage = operation.TargetExisted ? root : Path.Combine(Path.GetDirectoryName(root)!, ".codegen-bootstrap-" + operation.StageToken);
        BootstrapCopyProgress? lastProgress = null;
        try
        {
            WorkspacePathValidator.CheckAncestors(stage);
            if (operation.State == "Publishing")
                return FinishPublication(plan, operation, root, stage);
            // An existing target is never renamed/deleted, preserving its directory ACL and identity.
            if (operation.TargetExisted && !Directory.Exists(root)) throw Conflict("Existing target directory disappeared.");
            if (!operation.TargetExisted && (Directory.Exists(root) || File.Exists(root))) throw Conflict("Target appeared before publication.");
            // Before the first write, require the original empty destination; do not
            // mistake newly introduced matching files for a completed copy.
            if (!operation.CopyStarted && (operation.TargetExisted ? Directory.EnumerateFileSystemEntries(root).Any() : Directory.Exists(stage) || File.Exists(stage)))
                throw Conflict("Destination or staging directory changed before the first copy.");
            ct.ThrowIfCancellationRequested();
            operation = operations.Transition(operation, "Copying");
            if (!Directory.Exists(stage))
            {
                if (operation.DirectoryIdentity is not null) throw Conflict("Recorded staging directory is missing.");
                Directory.CreateDirectory(stage);
            }
            WorkspacePathValidator.CheckAncestors(stage);
            BootstrapCopyMetrics metrics;
            using (var guard = BootstrapDirectoryIdentity.Hold(stage, operation.DirectoryIdentity))
            {
                if (operation.DirectoryIdentity is null && guard is not null)
                {
                    // A new stage may be created before the journal bind, but it must
                    // still be empty. Do not adopt an unrecorded replacement directory.
                    if (operation.PortableHistory && Directory.EnumerateFileSystemEntries(stage).Any()) throw Conflict("Unbound staging directory is not empty.");
                    operation = operations.BindDirectory(operation, guard.Identity);
                }
                metrics = BootstrapFileWriter.ResumeVerifiedCopy(plan, stage, ct, update => { lastProgress = update; progress?.Invoke(update); });
            }
            operation = operations.Transition(operation, "Verified", metrics: metrics, progress: lastProgress);
            ct.ThrowIfCancellationRequested();
            // From this durable boundary onwards cancellation cannot interrupt publication.
            operation = operations.Transition(operation, "Publishing");
            return FinishPublication(plan, operation, root, stage);
        }
        catch (OperationCanceledException) when (operation.State is not ("Publishing" or "Committed"))
        {
            return operations.Transition(operation, "Cancelled", "Copy stopped before publication. Exact completed files are retained for recovery.", progress: lastProgress);
        }
        catch (Exception ex) when (ex is WorkspaceException or IOException or UnauthorizedAccessException)
        {
            // Preserve the publication boundary. If rename succeeded but a later journal write
            // failed, recovery must inspect both locations rather than start another copy.
            if (operation.State == "Publishing") throw;
            return operations.Transition(operation, "RecoveryRequired", ex is WorkspaceException ? ex.Message : "Filesystem operation failed. Preserve the directory and inspect recovery.", progress: lastProgress);
        }
    }

    private BootstrapOperation FinishPublication(BootstrapCopyPlan plan, BootstrapOperation operation, string root, string stage)
    {
        paths.Root(root);
        if (!operation.TargetExisted)
        {
            WorkspacePathValidator.CheckAncestors(stage);
            var stageExists = Directory.Exists(stage);
            var targetExists = Directory.Exists(root);
            if (File.Exists(root) || stageExists == targetExists) throw Conflict("Publication locations are ambiguous. Preserve both and inspect recovery.");
            if (stageExists)
            {
                using (BootstrapDirectoryIdentity.Hold(stage, operation.DirectoryIdentity))
                    BootstrapFileWriter.VerifyDirectory(plan, stage, CancellationToken.None);
                WorkspacePathValidator.CheckAncestors(root);
                WorkspacePathValidator.CheckAncestors(stage);
                Directory.Move(stage, root); // same-parent, non-overwriting directory publication
            }
        }
        using (BootstrapDirectoryIdentity.Hold(root, operation.DirectoryIdentity))
            BootstrapPortableReceipt.Complete(root, operation);
        return operations.Transition(operation, "Committed");
    }

    private static WorkspaceException Conflict(string message) => new("BOOTSTRAP_PUBLICATION_CONFLICT", message, 409);
}
