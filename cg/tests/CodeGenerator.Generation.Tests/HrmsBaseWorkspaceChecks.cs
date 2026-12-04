using System.IO.Compression;
using System.Text.Json;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class HrmsBaseWorkspaceChecks
{
    public static async Task RunAsync(string projectRoot)
    {
        var temporary = Path.Combine(Path.GetTempPath(), "hrms-base-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            var environment = new TestEnvironment(Path.Combine(projectRoot, "Server"));
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workspaces:EnableFilesystem"] = "true",
                ["Workspaces:EnableLocalSetup"] = "true",
                ["Workspaces:RegistrationDirectory"] = Path.Combine(temporary, "registrations")
            }).Build();
            var store = new WorkspaceStore(environment, configuration);
            var paths = new WorkspacePathValidator(configuration, environment, store);
            var manifests = new WorkspaceManifestStore(paths);
            var workspaces = new WorkspaceService(store, paths, manifests);
            var setup = new LocalWorkspaceSetupService(store, paths, workspaces);
            var target = Path.Combine(temporary, "application");
            var workspace = setup.Save(new("HRMS pilot", target, "New"));
            Require(workspace.TargetContract == WorkspaceTargetContract.HrmsBase, "Local New selects reviewed HRMS contract");
            Require(!Directory.Exists(target), "Registration writes no source");

            var provider = new ProjectSkeletonProvider(environment);
            // Only the copy-only branch is exercised: no database or module renderer is needed.
            var reader = new WorkspaceSourceReader(paths);
            var snapshots = new GeneratedSnapshotStore(paths);
            var source = new WorkspaceGenerationSource(null!, configuration, provider, null!, reader, manifests, snapshots);
            var cache = new WorkspacePreviewCache();
            var validator = new WorkspaceSourceValidator(environment);
            var previewService = new WorkspacePreviewService(workspaces, source, reader, manifests, snapshots, new ThreeWayComparisonService(), cache, validator);
            var locks = new WorkspaceLockManager(environment);
            var journals = new WorkspaceTransactionJournal(paths);
            var backups = new WorkspaceBackupService(paths, journals);
            var executor = new WorkspaceTransactionExecutor(journals);
            var apply = new WorkspaceChangeApplyService(workspaces, locks, cache, previewService, manifests, snapshots, paths, validator, journals, backups, executor);
            var rollback = new WorkspaceRollbackService(workspaces, locks, journals, backups, executor);
            var generation = new ProjectGenerationRequest([], [], Scope: "SkeletonOnly");
            var request = new WorkspacePreviewRequest(workspace.WorkspaceId, workspace.Revision, generation);
            await RejectAsync(() => previewService.PreviewAsync(request with { Generation = generation with { Scope = "SkeletonAndModules" } }, default), "HRMS_BASE_ONLY");
            await RejectAsync(() => previewService.PreviewAsync(request with { Generation = generation with { Scope = "SelectedArtifacts" } }, default), "HRMS_BASE_ONLY");
            await RejectAsync(() => previewService.PreviewAsync(request with { Generation = generation with { ArtifactTypes = ["FormSchema"] } }, default), "HRMS_BASE_ONLY");
            var preview = await previewService.PreviewAsync(request, default);
            Require(preview.Changes.Count == 1707 && preview.Changes.All(c => c.Status == "Create" && c.CurrentHash is null), "Complete read-only Base preview");
            Require(!Directory.Exists(target), "Preview writes no source");
            await RejectAsync(() => previewService.ResolveAsync(new(workspace.WorkspaceId, preview.PreviewId, preview.Fingerprint,
                new(preview.Changes[0].ChangeId, "ReviewedMerge", "changed")), default), "HRMS_COPY_ONLY");
            var retained = cache.Get(preview.PreviewId, workspace.WorkspaceId, preview.Fingerprint);
            var pack = Path.Combine(environment.ContentRootPath, "Templates/SmartOffice/Skeleton/HRMS-Dec01/files");
            var expected = Directory.EnumerateFiles(pack, "*", SearchOption.AllDirectories).ToDictionary(
                f => Path.GetRelativePath(pack, f).Replace('\\', '/'), f => WorkspaceSourceReader.Hash(File.ReadAllBytes(f)), StringComparer.Ordinal);
            Require(expected.Count == 1707 && preview.Changes.All(c => expected[c.RelativePath] == c.GeneratedHash), "All preview hashes match original pack bytes");
            var writer = new GeneratedProjectZipWriter(new BaselineSourceReader(Path.Combine(projectRoot, "baseline", BaselineSourceReader.ArchiveName)));
            using (var archive = new ZipArchive(new MemoryStream(writer.Create(retained.RenderedResult!, "CuratedProject", default, workspace)), ZipArchiveMode.Read))
            {
                foreach (var file in expected)
                {
                    using var stream = archive.GetEntry(file.Key)!.Open();
                    using var buffer = new MemoryStream();
                    stream.CopyTo(buffer);
                    Require(WorkspaceSourceReader.Hash(buffer.ToArray()) == file.Value, "ZIP exact bytes: " + file.Key, false);
                }
                using var identity = JsonDocument.Parse(archive.GetEntry(".codegen/project.json")!.Open());
                Require(identity.RootElement.GetProperty("targetContract").GetString() == WorkspaceTargetContract.HrmsBase, "Downloaded ZIP is marked copy-only");
            }
            var approval = new WorkspaceApplyRequest(workspace.WorkspaceId, preview.PreviewId, preview.Fingerprint, Guid.NewGuid().ToString("N"),
                preview.Changes.Select(c => c.ChangeId).ToArray(), []);
            await RejectAsync(() => apply.ApplyAsync(approval with { SelectedChangeIds = [preview.Changes[0].ChangeId] }, default), "BOOTSTRAP_SELECTION");
            Directory.CreateDirectory(target);
            File.WriteAllText(Path.Combine(target, "developer.txt"), "preserve");
            await RejectAsync(() => apply.ApplyAsync(approval, default), "WORKSPACE_NOT_EMPTY");
            Require(File.ReadAllText(Path.Combine(target, "developer.txt")) == "preserve", "Unexpected file preserved");
            File.Delete(Path.Combine(target, "developer.txt"));
            var receipt = await apply.ApplyAsync(approval, default);
            Require(receipt.State == "Committed" && receipt.Created == 1707, "Complete Base transaction committed");
            Require(await apply.ApplyAsync(approval, default) == receipt, "Idempotent transaction receipt");
            var existing = workspaces.Get(workspace.WorkspaceId);
            Require(existing.Mode == "Existing" && existing.TargetContract == WorkspaceTargetContract.HrmsBase, "Portable contract and project identity restored");
            Require(manifests.Read(existing).Artifacts.Values.All(a => a.Ownership == "BaseCopy") && manifests.Read(existing).Artifacts.Count == 1707, "Static files are tracked as BaseCopy, not generated module ownership");
            foreach (var file in expected)
                Require(WorkspaceSourceReader.Hash(File.ReadAllBytes(Path.Combine(target, file.Key))) == file.Value, "Applied exact bytes: " + file.Key, false);
            await RejectAsync(() => previewService.PreviewAsync(request, default), "HRMS_BASE_ONLY");
            var review = await rollback.PreviewAsync(existing.WorkspaceId, approval.TransactionId, default);
            Require(review.Conflicts.Length == 0, "Rollback preview recognizes exact committed bytes");
            var edited = Path.Combine(target, "client/package.json");
            var original = File.ReadAllBytes(edited);
            File.AppendAllText(edited, "\n");
            var conflicted = await rollback.PreviewAsync(existing.WorkspaceId, approval.TransactionId, default);
            Require(conflicted.Conflicts.Contains("client/package.json"), "Rollback detects developer edit");
            File.WriteAllBytes(edited, original);
            await rollback.ApplyAsync(existing.WorkspaceId, new(approval.TransactionId, review.Fingerprint, Guid.NewGuid().ToString("N")), default);
            Require(expected.Keys.All(path => !File.Exists(Path.Combine(target, path))), "Rollback removes exactly the newly copied source");
            Console.WriteLine("HRMS native workspace lifecycle checks passed.");
        }
        finally { Directory.Delete(temporary, true); }
    }

    private static void Require(bool condition, string message, bool print = true)
    {
        if (!condition) throw new Exception(message);
        if (print) Console.WriteLine("PASS HRMS: " + message);
    }

    private static async Task RejectAsync(Func<Task> action, string code)
    {
        try { await action(); }
        catch (WorkspaceException ex) when (ex.Code == code) { Require(true, "Rejected " + code); return; }
        throw new Exception("Expected " + code);
    }

    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "HRMS.Tests";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
