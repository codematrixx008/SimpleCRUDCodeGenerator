using System.Text.Json;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Writers;

public sealed record WorkspaceFileOperation(string RelativePath, string? BeforeHash, string? AfterHash,
    string? BackupName, string? StagedName);
public sealed record WorkspaceJournal(string TransactionId, string RequestHash, string State,
    DateTimeOffset StartedUtc, WorkspaceFileOperation[] Operations, WorkspaceReceipt? Receipt = null,
    string? RollbackOf = null, string? Scope = null);

/// <summary>Pending journals are durable before the first source mutation.</summary>
public sealed class WorkspaceTransactionJournal(WorkspacePathValidator paths)
{
    public string DirectoryPath(WorkspaceContext workspace, string transactionId)
    {
        if (!Guid.TryParseExact(transactionId, "N", out _)) throw new WorkspaceException("TRANSACTION_ID", "Use a UUID without dashes as the transaction ID.");
        return paths.State(workspace, ".codegen/history/" + transactionId);
    }

    public WorkspaceJournal? Read(WorkspaceContext workspace, string transactionId)
    {
        var path = Path.Combine(DirectoryPath(workspace, transactionId), "journal.json");
        WorkspacePathValidator.CheckAncestors(path);
        if (!File.Exists(path)) return null;
        if (new FileInfo(path).Length > WorkspaceCapacity.MaximumStateBytes) throw new WorkspaceException("JOURNAL_SIZE", "Journal exceeds size limit.");
        try
        {
            var journal = JsonSerializer.Deserialize<WorkspaceJournal>(File.ReadAllBytes(path), WorkspaceStore.Json);
            if (journal is null || journal.TransactionId != transactionId || journal.Operations is null || journal.Operations.Length > WorkspaceCapacity.MaximumOperations ||
                journal.State is not ("Pending" or "Committed" or "RolledBack" or "RecoveryConflict") ||
                journal.Scope is not (null or "Department" or "GMG" or "FreshAR02" or "GenerationOnly") ||
                WorkspaceModes.IsOutput(workspace) != (journal.Scope == "GenerationOnly") ||
                (journal.Scope == "FreshAR02" && !WorkspaceTargetContract.IsBaseProject(workspace.TargetContract)) ||
                (journal.Scope is "Department" or "GMG" && !WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract)))
                throw new WorkspaceException("JOURNAL_CORRUPT", "Invalid transaction journal.");
            var destinations = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var blobs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var operation in journal.Operations)
            {
                if (operation is null || !destinations.Add(operation.RelativePath) ||
                    (operation.BeforeHash is null) != (operation.BackupName is null) ||
                    (operation.AfterHash is null) != (operation.StagedName is null) ||
                    (operation.BackupName is not null && (!ValidOperationBlob(operation.BackupName, operation.RelativePath, "before", journal.Scope) || !blobs.Add(operation.BackupName))) ||
                    (operation.StagedName is not null && (!ValidOperationBlob(operation.StagedName, operation.RelativePath, "after", journal.Scope) || !blobs.Add(operation.StagedName))) ||
                    (journal.Scope == "GenerationOnly" && !CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.AllowsOutputOperation(operation.RelativePath)) ||
                    (journal.Scope == "Department" && !DepartmentWorkspaceApplyPolicy.AllowsPath(operation.RelativePath)) ||
                    (journal.Scope == "GMG" && !StandardModuleWorkspaceIntegration.AllowsPath(operation.RelativePath)) ||
                    (journal.Scope == "FreshAR02" && !CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.AllowsOperation(operation.RelativePath)))
                    throw new WorkspaceException("JOURNAL_CORRUPT", "Journal has inconsistent or duplicate operation data.");
                ResolveOperation(workspace, operation.RelativePath);
                if ((operation.BeforeHash is not null && !WorkspaceManifestStore.ValidHash(operation.BeforeHash)) ||
                    (operation.AfterHash is not null && !WorkspaceManifestStore.ValidHash(operation.AfterHash)))
                    throw new WorkspaceException("JOURNAL_CORRUPT", "Journal contains an invalid hash.");
            }
            return journal;
        }
        catch (JsonException) { throw new WorkspaceException("JOURNAL_CORRUPT", "Journal is not valid JSON."); }
    }

    public IReadOnlyList<WorkspaceJournal> List(WorkspaceContext workspace)
    {
        var directory = paths.State(workspace, ".codegen/history");
        if (!Directory.Exists(directory)) return [];
        var entries = Directory.EnumerateDirectories(directory).Take(51).ToArray();
        if (entries.Length > 50) throw new WorkspaceException("HISTORY_RETENTION", "History limit reached. Archive reviewed history before continuing.");
        return entries.Select(p => Read(workspace, Path.GetFileName(p)))
            .Where(j => j is not null).Select(j => j!).OrderByDescending(j => j.StartedUtc).ToArray();
    }

    public void ValidateNewTransaction(WorkspaceContext workspace, string transactionId)
    {
        var target = DirectoryPath(workspace, transactionId);
        var directory = paths.State(workspace, ".codegen/history");
        if (!Directory.Exists(directory)) return;
        // Include incomplete staging directories; readers also count them.
        var entries = Directory.EnumerateDirectories(directory).Take(51).ToArray();
        if (entries.Length > 50 || (entries.Length == 50 && !Directory.Exists(target)))
            throw new WorkspaceException("HISTORY_RETENTION", "Archive reviewed history before creating another transaction.");
        if (Read(workspace, transactionId) is not null)
            throw new WorkspaceException("TRANSACTION_REPLAY", "Transaction journal already exists.", 409);
        _ = List(workspace);
    }

    public void Write(WorkspaceContext workspace, WorkspaceJournal journal)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(journal, WorkspaceStore.Json);
        if (journal.Operations.Length > WorkspaceCapacity.MaximumOperations || bytes.Length > WorkspaceCapacity.MaximumStateBytes)
            throw new WorkspaceException("JOURNAL_SIZE", "Journal exceeds supported reader capacity.");
        var directory = DirectoryPath(workspace, journal.TransactionId);
        Directory.CreateDirectory(directory);
        if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(directory, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        WorkspacePathValidator.CheckAncestors(directory);
        WorkspaceStore.AtomicBytes(Path.Combine(directory, "journal.json"), bytes);
    }

    public string ResolveOperation(WorkspaceContext workspace, string relative) => relative.StartsWith(".codegen/", StringComparison.Ordinal)
        ? (WorkspaceModes.IsOutput(workspace) ? relative is ".codegen/manifest.json" or ".codegen/output-membership.json" : relative is ".codegen/manifest.json" or ".codegen/project.json") ? paths.State(workspace, relative)
            : throw new WorkspaceException("JOURNAL_PATH", "Invalid state operation.")
        : paths.Source(workspace, relative);

    public byte[] ReadBlob(WorkspaceContext workspace, string transaction, string name, string expectedHash)
    {
        var path = BlobPath(workspace, transaction, name);
        if (!File.Exists(path) || new FileInfo(path).Length > WorkspaceCapacity.MaximumStateBytes) throw new WorkspaceException("BACKUP_MISSING", "Transaction data is missing or too large.");
        var bytes = File.ReadAllBytes(path);
        if (WorkspaceSourceReader.Hash(bytes) != expectedHash) throw new WorkspaceException("BACKUP_CORRUPT", "Transaction data hash does not match.");
        return bytes;
    }

    internal void WriteBlob(WorkspaceContext workspace, string transaction, string name, byte[] bytes)
    {
        var path = BlobPath(workspace, transaction, name);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        WorkspacePathValidator.CheckAncestors(path);
        WorkspaceStore.AtomicBytes(path, bytes);
    }

    private string BlobPath(WorkspaceContext workspace, string transaction, string name)
    {
        var directory = DirectoryPath(workspace, transaction);
        if (!LegacyBlob(name, "before") && !LegacyBlob(name, "after"))
        {
            if (!(name.StartsWith("before/", StringComparison.Ordinal) || name.StartsWith("after/", StringComparison.Ordinal)) ||
                !(DepartmentWorkspaceApplyPolicy.AllowsPath(name[(name.IndexOf('/') + 1)..]) ||
                  StandardModuleWorkspaceIntegration.AllowsPath(name[(name.IndexOf('/') + 1)..]) ||
                  CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.AllowsOperation(name[(name.IndexOf('/') + 1)..])))
                throw new WorkspaceException("JOURNAL_BLOB", "Invalid transaction data name.");
        }
        return WorkspacePathValidator.ResolveCandidate(directory, name);
    }

    private static bool ValidOperationBlob(string name, string relative, string side, string? scope) =>
        scope is "Department" or "GMG" or "FreshAR02" ? name == side + "/" + relative : LegacyBlob(name, side);

    private static bool LegacyBlob(string name, string side) =>
        System.Text.RegularExpressions.Regex.IsMatch(name, $"^[0-9]{{3,6}}-{side}[.]bin$");
}
