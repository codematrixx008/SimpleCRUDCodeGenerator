using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using System.Text.Json;

// Native fixture only, no database or network; run under existing --fixture command.
internal static class FreshLifecycleChecks
{
    private static void Check(bool value, string label) { if (!value) throw new Exception(label); Console.WriteLine("PASS native fresh lifecycle: " + label); }
    public static void Run(WorkspacePathValidator paths, WorkspaceContext workspace, IReadOnlyList<GeneratedFile> files, string original, byte[] originalBytes)
    {
        Check(files.All(f => FreshWorkspacePolicy.AllowsSource(f.RelativePath)), "23 catalog paths accepted");
        var sql = "database/Review/GeneratedMetadata/page-3100-grid-1501.sql";
        Check(FreshWorkspacePolicy.AllowsSource(sql) && !FreshWorkspacePolicy.AllowsSource("database/Tables/Department.sql") && !FreshWorkspacePolicy.AllowsSource("client/src/modules/demo/../module.ts") && !FreshWorkspacePolicy.AllowsSource("server/ptsOffice.Api/Infrastructure/DbExecutor.cs"), "narrow SQL and module policy");
        using (var host = new HostBuilder().UseEnvironment("Development").Build())
        {
            var environment = host.Services.GetRequiredService<IHostEnvironment>();
            var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workspaces:EnableFilesystem"] = "true", ["Workspaces:EnableLocalSetup"] = "true",
                ["Workspaces:FreshApplyTestRoot"] = workspace.RootPath
            }).Build();
            var locallyApproved = workspace with { LocalApproval = true };
            Check(!FreshWorkspacePolicy.TestApplyEnabled(locallyApproved, config, environment), "default off even on local clone");
            config["Workspaces:EnableFreshTestApply"] = "true";
            Check(FreshWorkspacePolicy.TestApplyEnabled(locallyApproved, config, environment), "explicit exact disposable root gate");
            Check(!FreshWorkspacePolicy.TestApplyEnabled(workspace, config, environment) && !FreshWorkspacePolicy.TestApplyEnabled(locallyApproved with { RootPath = workspace.RootPath + "-other" }, config, environment), "unapproved and different roots denied");
        }
        var relative = files[0].RelativePath;
        var journalStore = new WorkspaceTransactionJournal(paths);
        var backup = new WorkspaceBackupService(paths, journalStore);
        var executor = new WorkspaceTransactionExecutor(journalStore);
        var tx = Guid.NewGuid().ToString("N");
        var originalHash = WorkspaceSourceReader.Hash(originalBytes);
        var next = WorkspaceSourceReader.Encode(files[0].Content + "// lifecycle probe\n", WorkspaceSourceReader.Decode(originalBytes));
        var script = System.Text.Encoding.UTF8.GetBytes("-- reviewed SQL file, never execute\n");
        var manifestPath = ".codegen/manifest.json";
        var id = FreshWorkspacePolicy.ArtifactId(3100, "SQL01", sql);
        var scriptHash = WorkspaceSourceReader.Hash(script);
        var manifest = new WorkspaceManifest(2, workspace.WorkspaceId, workspace.TargetContract, new()
        {
            [id] = new(id, sql, scriptHash, scriptHash, "Generated", originalHash)
        }, ProjectId: workspace.EffectiveProjectId);
        var manifestBytes = JsonSerializer.SerializeToUtf8Bytes(manifest, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        var writes = new[] { new WorkspaceWrite(relative, next, originalHash), new WorkspaceWrite(sql, script, null), new WorkspaceWrite(manifestPath, manifestBytes, null) };
        var journal = backup.Prepare(workspace, tx, originalHash, writes, scope: FreshWorkspacePolicy.Scope);
        Check(journalStore.Read(workspace, tx)?.Operations[0].BackupName == "before/" + relative, "hierarchical original backup and new scope journal roundtrip");
        try { executor.Apply(workspace, journal, default, i => { if (i == 0) throw new InvalidOperationException("Injected failure"); }); throw new Exception("Expected injected failure"); }
        catch (InvalidOperationException ex) when (ex.Message == "Injected failure") { }
        Check(File.ReadAllBytes(original).SequenceEqual(originalBytes) && !File.Exists(paths.Source(workspace, sql)), "interrupted file replacement restores exact BOM/CRLF bytes, SQL absent");
        Check(journalStore.Read(workspace, tx)?.State == "RolledBack", "interrupted journal marked rolled back");
        tx = Guid.NewGuid().ToString("N");
        journal = backup.Prepare(workspace, tx, originalHash, writes, scope: FreshWorkspacePolicy.Scope);
        executor.Apply(workspace, journal, default);
        executor.Commit(workspace, journal, new WorkspaceReceipt(tx, "Committed", 1, 1, 0, 0, "NotRequested", DateTimeOffset.UtcNow));
        Check(File.ReadAllBytes(original).SequenceEqual(next) && File.ReadAllBytes(paths.Source(workspace, sql)).SequenceEqual(script), "source and review SQL copied as exact bytes");
        Check(new WorkspaceManifestStore(paths).Read(workspace).Artifacts.ContainsKey(id), "fresh SQL ownership manifest accepted");
        // Exercise the same backup/executor path used by full rollback. API/manifest/selection acceptance remains separate.
        var rollbackId = Guid.NewGuid().ToString("N");
        var restore = journal.Operations.Reverse().Select(op => new WorkspaceWrite(op.RelativePath,
            op.BackupName is null ? null : journalStore.ReadBlob(workspace, tx, op.BackupName, op.BeforeHash!), op.AfterHash)).ToArray();
        var reversed = backup.Prepare(workspace, rollbackId, originalHash, restore, tx, FreshWorkspacePolicy.Scope);
        executor.Apply(workspace, reversed, default);
        executor.Commit(workspace, reversed, new WorkspaceReceipt(rollbackId, "Committed", 0, 2, 0, 0, "NotRequested", DateTimeOffset.UtcNow));
        Check(File.ReadAllBytes(original).SequenceEqual(originalBytes) && !File.Exists(paths.Source(workspace, sql)) && !File.Exists(paths.State(workspace, manifestPath)), "exact-byte reverse operation restores original, removes newly copied SQL file and restores absent manifest");
    }
}
