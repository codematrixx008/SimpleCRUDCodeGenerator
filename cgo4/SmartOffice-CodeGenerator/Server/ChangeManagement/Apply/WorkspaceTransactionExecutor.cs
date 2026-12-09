using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Writers;

/// <summary>Same-volume replace per file, with recovery across files. This is not a filesystem-wide atomic transaction.</summary>
public sealed class WorkspaceTransactionExecutor(WorkspaceTransactionJournal journals, WorkspaceFileIndex? fileIndex = null)
{
    public void Apply(WorkspaceContext workspace, WorkspaceJournal journal, CancellationToken ct, Action<int>? afterWrite = null)
    {
        try
        {
            for (var i = 0; i < journal.Operations.Length; i++)
            {
                ct.ThrowIfCancellationRequested();
                var operation = journal.Operations[i];
                var path = journals.ResolveOperation(workspace, operation.RelativePath);
                if (CurrentHash(path) != operation.BeforeHash) throw new WorkspaceException("STALE_SOURCE", "File changed during apply.", 409);
                var bytes = operation.StagedName is null ? null : journals.ReadBlob(workspace, journal.TransactionId, operation.StagedName, operation.AfterHash!);
                Replace(workspace, operation, bytes, operation.BeforeHash);
                afterWrite?.Invoke(i);
            }
        }
        catch
        {
            Recover(workspace, journal);
            throw;
        }
        finally { fileIndex?.InvalidateAll(); }
    }

    public void Commit(WorkspaceContext workspace, WorkspaceJournal journal, WorkspaceReceipt receipt) =>
        journals.Write(workspace, journal with { State = "Committed", Receipt = receipt });

    public void RecoverPending(WorkspaceContext workspace)
    {
        foreach (var journal in journals.List(workspace).Where(j => j.State is "Pending" or "RecoveryConflict")) Recover(workspace, journal);
    }

    public void Recover(WorkspaceContext workspace, WorkspaceJournal journal)
    {
        try { RecoverCore(workspace, journal); }
        finally { fileIndex?.InvalidateAll(); }
    }

    private void RecoverCore(WorkspaceContext workspace, WorkspaceJournal journal)
    {
        // Preflight every file before restoring any of them; never erase an edit made after interruption.
        foreach (var operation in journal.Operations)
        {
            var hash = CurrentHash(journals.ResolveOperation(workspace, operation.RelativePath));
            if (hash != operation.BeforeHash && hash != operation.AfterHash)
            {
                journals.Write(workspace, journal with { State = "RecoveryConflict" });
                throw new WorkspaceException("RECOVERY_CONFLICT", "Recovery encountered a developer edit. Preserve it and review transaction history before continuing.", 409);
            }
        }
        // Validate every required backup before restoring even one file. A corrupt
        // later backup must not leave an otherwise recoverable transaction half restored.
        foreach (var operation in journal.Operations)
            if (operation.BackupName is not null &&
                CurrentHash(journals.ResolveOperation(workspace, operation.RelativePath)) != operation.BeforeHash)
                _ = journals.ReadBlob(workspace, journal.TransactionId, operation.BackupName, operation.BeforeHash!);
        try
        {
            foreach (var operation in journal.Operations.Reverse())
            {
                var path = journals.ResolveOperation(workspace, operation.RelativePath);
                var hash = CurrentHash(path);
                if (hash == operation.BeforeHash) continue;
                if (hash != operation.AfterHash)
                    throw new WorkspaceException("RECOVERY_CONFLICT", "A developer edit appeared during recovery.", 409);
                var bytes = operation.BackupName is null ? null : journals.ReadBlob(workspace, journal.TransactionId, operation.BackupName, operation.BeforeHash!);
                Replace(workspace, operation, bytes, operation.AfterHash);
            }
        }
        catch (WorkspaceException ex) when (ex.Code is "STALE_SOURCE" or "RECOVERY_CONFLICT")
        {
            journals.Write(workspace, journal with { State = "RecoveryConflict" });
            throw new WorkspaceException("RECOVERY_CONFLICT", "A developer edit appeared during recovery. Preserve it before retrying.", 409);
        }
        journals.Write(workspace, journal with { State = "RolledBack" });
    }

    public static string? CurrentHash(string path)
    {
        if (Directory.Exists(path)) throw new WorkspaceException("SOURCE_DIRECTORY", "File path became a directory.");
        if (!File.Exists(path)) return null;
        if (new FileInfo(path).Length > WorkspaceCapacity.MaximumStateBytes) throw new WorkspaceException("SOURCE_SIZE", "File exceeds the transaction limit.");
        return WorkspaceSourceReader.Hash(File.ReadAllBytes(path));
    }

    private void Replace(WorkspaceContext workspace, WorkspaceFileOperation operation, byte[]? bytes, string? expectedHash)
    {
        var path = journals.ResolveOperation(workspace, operation.RelativePath);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        path = journals.ResolveOperation(workspace, operation.RelativePath);
        if (CurrentHash(path) != expectedHash) throw new WorkspaceException("STALE_SOURCE", "Concurrent external edit detected before replace.", 409);
        if (bytes is null)
        {
            if (File.Exists(path)) File.Delete(path);
            var directory = Path.GetDirectoryName(path);
            while (!WorkspaceModes.IsOutput(workspace) && directory is not null && WorkspacePathValidator.IsWithin(directory, workspace.RootPath) &&
                Directory.Exists(directory) && !Directory.EnumerateFileSystemEntries(directory).Any())
            {
                WorkspacePathValidator.CheckAncestors(directory);
                Directory.Delete(directory);
                directory = Path.GetDirectoryName(directory);
            }
        }
        else WorkspaceStore.AtomicBytes(path, bytes);
    }
}
