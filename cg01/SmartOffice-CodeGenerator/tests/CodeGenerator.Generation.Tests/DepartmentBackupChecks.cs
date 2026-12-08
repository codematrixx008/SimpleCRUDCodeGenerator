using System.Text;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class DepartmentBackupChecks
{
    public static async Task RunAsync(string root, ProjectGenerationResult baseProject, DepartmentIntegrationReviewResult review)
    {
        var temporary = Path.Combine(Path.GetTempPath(), "department-backup-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            var target = Path.Combine(temporary, "application");
            foreach (var item in baseProject.Artifacts)
            {
                var path = Path.Combine(target, item.RelativePath);
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                File.WriteAllBytes(path, item.Bytes());
            }
            var environment = new TestEnvironment(Path.Combine(root, "Server"));
            var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workspaces:EnableFilesystem"] = "true", ["Workspaces:EnableLocalSetup"] = "true",
                ["Workspaces:RegistrationDirectory"] = Path.Combine(temporary, "registrations")
            }).Build();
            var store = new WorkspaceStore(environment, config);
            var paths = new WorkspacePathValidator(config, environment, store);
            var workspaces = new WorkspaceService(store, paths, new WorkspaceManifestStore(paths));
            var ws = new LocalWorkspaceSetupService(store, paths, workspaces).Save(new("Backup fixture", target, "Existing"));
            var journals = new WorkspaceTransactionJournal(paths);
            var backups = new WorkspaceBackupService(paths, journals);
            var executor = new WorkspaceTransactionExecutor(journals);
            var rollback = new WorkspaceRollbackService(workspaces, new WorkspaceLockManager(environment), journals, backups, executor);
            var baseHashes = baseProject.Artifacts.ToDictionary(a => a.RelativePath, a => a.ContentHash);
            string Id() => Guid.NewGuid().ToString("N");
            string? Current(string path) => WorkspaceTransactionExecutor.CurrentHash(paths.Source(ws, path));
            DepartmentWorkspaceReviewResult Inspect(DepartmentIntegrationReviewResult r) => Dec01DepartmentWorkspaceReview.Inspect(ws, r, r.Fingerprint, Current, default, DepartmentWorkspaceApplyPolicy.Tracked(journals.List(ws)));
            WorkspaceJournal Apply(DepartmentIntegrationReviewResult r, DepartmentWorkspaceReviewResult p, string[] selected)
            {
                var writes = DepartmentWorkspaceApplyPolicy.SelectWrites(r, p, p.WorkspaceFingerprint, selected);
                var j = backups.Prepare(ws, Id(), "fixture", writes, scope: "Department");
                executor.Apply(ws, j, default);
                executor.Commit(ws, j, new(j.TransactionId, "Committed", 0, writes.Length, 0, 0, "Fixture", DateTimeOffset.UtcNow));
                return journals.Read(ws, j.TransactionId)!;
            }
            async Task Restore(WorkspaceJournal j, string[]? selected = null)
            {
                var p = await rollback.PreviewAsync(ws.WorkspaceId, j.TransactionId, default);
                Require(p.SupportsSelection, "Department rollback selection supported");
                await rollback.ApplyAsync(ws.WorkspaceId, new(j.TransactionId, p.Fingerprint, Id(), selected), default);
            }
            var preview = Inspect(review);
            Require(preview.RequiresCompleteInstall && preview.Entries.All(e => e.CanApply), "Fresh Base: 29 eligible files");
            var selection = preview.Entries.Select(e => e.RelativePath).ToArray();
            Reject(() => DepartmentWorkspaceApplyPolicy.SelectWrites(review, preview, "stale", selection), "STALE_DEPARTMENT_REVIEW");
            Reject(() => DepartmentWorkspaceApplyPolicy.SelectWrites(review, preview, preview.WorkspaceFingerprint, [selection[0]]), "DEPARTMENT_SELECTION");
            Reject(() => DepartmentWorkspaceApplyPolicy.SelectWrites(review, preview, preview.WorkspaceFingerprint, ["client/package.json"]), "DEPARTMENT_SELECTION");
            var shared = review.Artifacts.First(a => a.ArtifactType == "SharedRegistrationReview");
            var sharedPath = paths.Source(ws, shared.RelativePath);
            var sharedBytes = File.ReadAllBytes(sharedPath);
            File.AppendAllText(sharedPath, "\n// developer edit");
            var conflict = Inspect(review);
            Reject(() => DepartmentWorkspaceApplyPolicy.SelectWrites(review, conflict, conflict.WorkspaceFingerprint, selection), "DEPARTMENT_CONFLICT");
            File.WriteAllBytes(sharedPath, sharedBytes);
            var installed = Apply(review, Inspect(review), selection);
            Require(installed.Operations.Length == 29 && installed.Operations.Count(o => o.BackupName is not null) == 3, "Only existing shared files backed up; created files tracked");
            foreach (var op in installed.Operations)
            {
                Require(op.StagedName == "after/" + op.RelativePath && File.Exists(Path.Combine(journals.DirectoryPath(ws, installed.TransactionId), op.StagedName)), "Hierarchical staged bytes");
                if (op.BackupName is not null)
                    Require(op.BackupName == "before/" + op.RelativePath && WorkspaceSourceReader.Hash(journals.ReadBlob(ws, installed.TransactionId, op.BackupName, op.BeforeHash!)) == op.BeforeHash, "Hierarchical original bytes");
            }
            Require(Inspect(review).Entries.All(e => e.Status == "AlreadyMatches"), "No-op regeneration is skipped");
            var schema = review.Artifacts.Single(a => a.RelativePath.EndsWith("/department.schema.ts", StringComparison.Ordinal));
            var modified = schema.Content + "\n// fixture regeneration\n";
            var updated = review with { Fingerprint = "fixture-regenerated", Artifacts = review.Artifacts.Select(a => a.RelativePath == schema.RelativePath ? a with { Content = modified, ContentHash = WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(modified)) } : a).ToArray() };
            var change = Inspect(updated);
            Require(!change.RequiresCompleteInstall && change.Entries.Single(e => e.CanApply).Status == "GeneratedUpdate", "Tracked regeneration only");
            var regen = Apply(updated, change, [schema.RelativePath]);
            Require(Current(schema.RelativePath) != schema.ContentHash, "Regenerated source installed");
            await Restore(regen, [schema.RelativePath]);
            Require(Current(schema.RelativePath) == schema.ContentHash, "File rollback restores exact previous content");
            var schemaPath = paths.Source(ws, schema.RelativePath);
            File.AppendAllText(schemaPath, "\n// user edit");
            var edited = Inspect(updated);
            Reject(() => DepartmentWorkspaceApplyPolicy.SelectWrites(updated, edited, edited.WorkspaceFingerprint, [schema.RelativePath]), "DEPARTMENT_CONFLICT");
            try { await Restore(installed, [schema.RelativePath]); throw new InvalidOperationException("Expected rollback conflict"); }
            catch (WorkspaceException ex) when (ex.Code == "ROLLBACK_CONFLICT") { }
            File.WriteAllBytes(schemaPath, schema.Bytes());
            var group = installed.Operations.Where(o => o.RelativePath.StartsWith("client/src/modules/departments/data/", StringComparison.Ordinal)).Select(o => o.RelativePath).ToArray();
            await Restore(installed, group);
            Require(group.All(p => Current(p) is null) && Current(schema.RelativePath) == schema.ContentHash, "Folder-group rollback touches only selected files");
            var remaining = selection.Except(group, StringComparer.Ordinal).ToArray();
            await Restore(installed, remaining);
            Require(baseHashes.All(x => Current(x.Key) == x.Value) && review.Artifacts.Where(a => !baseHashes.ContainsKey(a.RelativePath)).All(a => Current(a.RelativePath) is null), "Complete restoration to 1707 Base hashes");
            var again = Inspect(review);
            var failed = backups.Prepare(ws, Id(), "fixture-failure", DepartmentWorkspaceApplyPolicy.SelectWrites(review, again, again.WorkspaceFingerprint, selection), scope: "Department");
            try { executor.Apply(ws, failed, default, _ => throw new InvalidOperationException("fixture interruption")); }
            catch (InvalidOperationException ex) when (ex.Message == "fixture interruption") { }
            Require(journals.Read(ws, failed.TransactionId)!.State == "RolledBack" && baseHashes.All(x => Current(x.Key) == x.Value) && review.Artifacts.Where(a => !baseHashes.ContainsKey(a.RelativePath)).All(a => Current(a.RelativePath) is null), "Failed Apply restores all original bytes");
            Console.WriteLine("PASS Department backup hierarchy, installation, selected regeneration, conflict protection, file/folder restore and failed Apply recovery (native fixture, not live metadata/API/SQL)");
        }
        finally { Directory.Delete(temporary, true); }
    }
    private static void Require(bool ok, string message) { if (!ok) throw new InvalidOperationException(message); }
    private static void Reject(Action action, string code)
    {
        try { action(); } catch (WorkspaceException ex) when (ex.Code == code) { return; }
        throw new InvalidOperationException("Expected " + code);
    }
    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "DepartmentBackupChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
