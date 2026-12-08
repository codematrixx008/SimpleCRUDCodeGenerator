using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Writers;

public sealed record WorkspaceWrite(string RelativePath, byte[]? Content, string? ExpectedHash);

public sealed class WorkspaceBackupService(WorkspacePathValidator paths, WorkspaceTransactionJournal journals, WorkspaceCapacityLimits? limits = null)
{
    /// <summary>Check the configured transaction limits and current files before any staging writes.</summary>
    public void Preflight(WorkspaceContext workspace, string transaction, IReadOnlyList<WorkspaceWrite> writes)
    {
        var capacity = limits ?? new();
        capacity.Validate(writes.Count, writes.Sum(write => (long)(write.Content?.Length ?? 0)));
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long backupBytes = 0;
        foreach (var write in writes)
        {
            if (!seen.Add(write.RelativePath))
                throw new WorkspaceException("TRANSACTION_COLLISION", "Duplicate transaction destination.");
            var source = journals.ResolveOperation(workspace, write.RelativePath);
            var maximum = write.RelativePath.StartsWith(".codegen/", StringComparison.Ordinal)
                ? WorkspaceCapacity.MaximumStateBytes : WorkspaceSourceReader.MaximumFileBytes;
            if (write.Content?.Length > maximum || (File.Exists(source) && new FileInfo(source).Length > maximum))
                throw new WorkspaceException("BACKUP_SIZE", "Transaction file exceeds the supported reader capacity.");
            if (WorkspaceTransactionExecutor.CurrentHash(source) != write.ExpectedHash)
                throw new WorkspaceException("STALE_SOURCE", "File changed before backup; no source writes occurred.", 409);
            backupBytes += File.Exists(source) ? new FileInfo(source).Length : 0;
        }
        capacity.Validate(writes.Count, backupBytes);
        journals.ValidateNewTransaction(workspace, transaction);
    }

    public WorkspaceJournal Prepare(WorkspaceContext workspace, string transaction, string requestHash,
        IReadOnlyList<WorkspaceWrite> writes, string? rollbackOf = null, string? scope = null)
    {
        if (WorkspaceModes.IsOutput(workspace) != (scope == "GenerationOnly") || (scope == "GenerationOnly" && writes.Any(w => !CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.AllowsOutputOperation(w.RelativePath))) || scope is not (null or "Department" or "GMG" or "FreshAR02" or "GenerationOnly") || (scope == "FreshAR02" && (!WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) || writes.Any(w => !CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.AllowsOperation(w.RelativePath)))) || (scope == "GMG" &&
            (!WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract) || writes.Any(w => !CodeGenerator.Api.Generation.Services.StandardModuleWorkspaceIntegration.AllowsPath(w.RelativePath)))) || (scope == "Department" &&
            (!WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract) || writes.Count == 0 ||
             writes.Any(w => !CodeGenerator.Api.Generation.Services.DepartmentWorkspaceApplyPolicy.AllowsPath(w.RelativePath)))))
            throw new WorkspaceException("DEPARTMENT_SELECTION", "Invalid Department backup scope.");
        Preflight(workspace, transaction, writes);
        var operations = new List<WorkspaceFileOperation>();
        var directory = journals.DirectoryPath(workspace, transaction);
        Directory.CreateDirectory(directory);
        if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(directory, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        for (var i = 0; i < writes.Count; i++)
        {
            var write = writes[i];
            var path = journals.ResolveOperation(workspace, write.RelativePath);
            if (File.Exists(path) && new FileInfo(path).Length > WorkspaceCapacity.MaximumStateBytes) throw new WorkspaceException("BACKUP_SIZE", "Original source exceeds the backup limit.");
            var before = File.Exists(path) ? File.ReadAllBytes(path) : null;
            var hash = before is null ? null : WorkspaceSourceReader.Hash(before);
            if (hash != write.ExpectedHash) throw new WorkspaceException("STALE_SOURCE", "File changed before backup; no source writes occurred.", 409);
            var beforeName = before is null ? null : scope is "Department" or "GMG" or "FreshAR02" ? "before/" + write.RelativePath : $"{i:000000}-before.bin";
            var afterName = write.Content is null ? null : scope is "Department" or "GMG" or "FreshAR02" ? "after/" + write.RelativePath : $"{i:000000}-after.bin";
            if (beforeName is not null) journals.WriteBlob(workspace, transaction, beforeName, before!);
            if (afterName is not null) journals.WriteBlob(workspace, transaction, afterName, write.Content!);
            operations.Add(new(write.RelativePath, hash, write.Content is null ? null : WorkspaceSourceReader.Hash(write.Content), beforeName, afterName));
        }
        var journal = new WorkspaceJournal(transaction, requestHash, "Pending", DateTimeOffset.UtcNow, operations.ToArray(), RollbackOf: rollbackOf, Scope: scope);
        journals.Write(workspace, journal);
        return journal;
    }
}
