using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

/// <summary>Reviewed initialization rollback, distinct from incremental Apply. Move exact files
/// into a same-parent recovery archive instead of destroying them. The shared write lease must
/// be held for every call. Pending rollback can resume only when both inventories are exact.</summary>
public sealed class BootstrapRollback(BootstrapOperationStore operations, WorkspacePathValidator paths)
{
    internal WorkspaceRollbackPreview Preview(WorkspaceContext workspace, BootstrapOperation operation)
    {
        if (operation.State != "Committed") throw Conflict("Only committed initialization can be rolled back.");
        var files = BootstrapPortableReceipt.Expected(operation);
        var root = paths.Root(workspace.RootPath);
        var archive = Archive(root, operation);
        var conflicts = new List<string>();
        try
        {
            WorkspacePathValidator.CheckAncestors(archive);
            if (Directory.Exists(archive) || File.Exists(archive)) throw Conflict("Recovery archive already exists.");
            using var guard = BootstrapDirectoryIdentity.Hold(root, operation.DirectoryIdentity);
            BootstrapFileWriter.InspectDigests(files, root, default, requireComplete: true);
        }
        catch (WorkspaceException ex) { conflicts.Add(ex.Message); }
        catch (IOException) { conflicts.Add("Target is missing or unavailable."); }
        catch (UnauthorizedAccessException) { conflicts.Add("Target cannot be accessed."); }
        var fingerprint = GenerationPlanner.Fingerprint(new { operation.OperationId, operation.PlanFingerprint, files, workspace.Revision, conflicts });
        return new(operation.OperationId, fingerprint, files.Select(file => file.RelativePath).ToArray(), conflicts.ToArray(), false);
    }

    internal WorkspaceReceipt Apply(WorkspaceContext workspace, BootstrapOperation operation, WorkspaceRollbackRequest request)
    {
        var files = BootstrapPortableReceipt.Expected(operation);
        if (request.TransactionId != operation.OperationId || request.SelectedPaths is not null &&
            (request.SelectedPaths.Length != files.Length || !request.SelectedPaths.ToHashSet(StringComparer.Ordinal).SetEquals(files.Select(f => f.RelativePath))))
            throw Conflict("Initialization rollback requires complete reviewed inventory.");
        if (operation.State is "RollingBack" or "RolledBack")
        {
            if (request.RollbackId != operation.RollbackId || request.Fingerprint != operation.RollbackFingerprint) throw Conflict("Rollback request differs from the durable operation.");
            return operation.State == "RolledBack" ? Receipt(operation) : Resume(workspace, operation);
        }
        var preview = Preview(workspace, operation);
        if (preview.Fingerprint != request.Fingerprint || preview.Conflicts.Length != 0) throw Conflict("Workspace changed, or contains developer files or later generation history. Preserve it and review again.");
        operation = operations.BeginRollback(operation, request.RollbackId, request.Fingerprint);
        return Resume(workspace, operation);
    }

    internal WorkspaceReceipt Resume(WorkspaceContext workspace, BootstrapOperation operation)
    {
        if (operation.State != "RollingBack") throw Conflict("No pending initialization rollback.");
        var files = BootstrapPortableReceipt.Expected(operation);
        var root = paths.Root(workspace.RootPath);
        var archive = Archive(root, operation);
        WorkspacePathValidator.CheckAncestors(archive);
        if (File.Exists(root) || File.Exists(archive) || operation.TargetExisted && !Directory.Exists(root)) throw Conflict("Rollback directory identity is unavailable.");
        using var rootGuard = Directory.Exists(root) ? BootstrapDirectoryIdentity.Hold(root, operation.DirectoryIdentity) : null;
        // Before moving anything, inspect both locations and require every expected file exactly once.
        var source = Directory.Exists(root) ? BootstrapFileWriter.InspectDigests(files, root, default, false) : new HashSet<string>(StringComparer.Ordinal);
        var saved = Directory.Exists(archive) ? BootstrapFileWriter.InspectDigests(files, archive, default, false) : new HashSet<string>(StringComparer.Ordinal);
        if (source.Overlaps(saved) || source.Count + saved.Count != files.Length) throw Conflict("Rollback inventories are incomplete or ambiguous. Preserve both locations.");
        if (!Directory.Exists(archive)) Directory.CreateDirectory(archive);
        foreach (var file in files.Reverse())
        {
            if (!source.Contains(file.RelativePath)) continue;
            var from = WorkspacePathValidator.ResolveCandidate(root, file.RelativePath);
            var to = WorkspacePathValidator.ResolveCandidate(archive, file.RelativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(to)!);
            to = WorkspacePathValidator.ResolveCandidate(archive, file.RelativePath);
            from = WorkspacePathValidator.ResolveCandidate(root, file.RelativePath);
            if (CodeGenerator.Api.Output.Writers.WorkspaceTransactionExecutor.CurrentHash(from) != file.Sha256) throw Conflict("Developer change detected during rollback: " + file.RelativePath);
            File.Move(from, to, false); // never overwrite, never discard edited bytes
            if (CodeGenerator.Api.Output.Writers.WorkspaceTransactionExecutor.CurrentHash(to) != file.Sha256) throw Conflict("File changed during move; preserve it in the recovery archive: " + file.RelativePath);
        }
        BootstrapFileWriter.InspectDigests(files, archive, default, true);
        if (Directory.Exists(root))
        {
            // Only known, now-empty directories may be removed. Unexpected entries are preserved.
            if (BootstrapFileWriter.InspectDigests(files, root, default, false).Count != 0) throw Conflict("Unexpected source remains after rollback.");
            var parents = new HashSet<string>(StringComparer.Ordinal);
            foreach (var file in files)
            {
                var relative = file.RelativePath;
                int index;
                while ((index = relative.LastIndexOf('/')) >= 0)
                { relative = relative[..index]; parents.Add(relative); }
            }
            foreach (var parent in parents.OrderByDescending(p => p.Length))
            {
                var directory = WorkspacePathValidator.ResolveCandidate(root, parent);
                if (Directory.Exists(directory) && !Directory.EnumerateFileSystemEntries(directory).Any()) Directory.Delete(directory, false);
            }
            if (Directory.EnumerateFileSystemEntries(root).Any()) throw Conflict("Unexpected entries remain; preserve the target.");
            if (!operation.TargetExisted)
            {
                rootGuard?.Dispose(); // Windows directory cannot be deleted while its guard denies delete sharing.
                BootstrapDirectoryIdentity.Capture(root, operation.DirectoryIdentity);
                Directory.Delete(root, false);
            }
        }
        return Receipt(operations.Transition(operation, "RolledBack"));
    }

    internal static WorkspaceReceipt Receipt(BootstrapOperation operation) => new(operation.RollbackId!, "Committed", 0, BootstrapPortableReceipt.Expected(operation).Length, 0, 0,
        "NotRequested: initialization moved to recovery archive", operation.UpdatedUtc);
    private static string Archive(string root, BootstrapOperation operation) => Path.Combine(Path.GetDirectoryName(root)!, ".codegen-bootstrap-rollback-" + operation.StageToken);
    private static WorkspaceException Conflict(string message) => new("BOOTSTRAP_ROLLBACK_CONFLICT", message, 409);
}
