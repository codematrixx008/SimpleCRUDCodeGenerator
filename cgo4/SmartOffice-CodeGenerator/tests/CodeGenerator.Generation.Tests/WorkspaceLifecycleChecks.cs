using System.IO.Compression;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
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

internal static class WorkspaceLifecycleChecks
{
    private static int _checks;
    private static void Require(bool ok, string message)
    {
        if (!ok) throw new Exception(message);
        _checks++;
        Console.WriteLine("PASS workspace: " + message);
    }
    private static async Task RejectAsync(Func<Task> action, string code)
    {
        try { await action(); }
        catch (WorkspaceException ex) when (ex.Code == code) { Require(true, code); return; }
        throw new Exception("Expected workspace error " + code);
    }

    public static async Task RunAsync(string projectRoot)
    {
        var temporary = Path.Combine(Path.GetTempPath(), "so-workspace-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            var environment = new TestEnvironment(Path.Combine(projectRoot, "Server"));
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workspaces:ApprovedRoots:0"] = temporary,
                ["Workspaces:RegistrationDirectory"] = Path.Combine(temporary, "registrations")
            }).Build();
            var paths = new WorkspacePathValidator(configuration, environment);
            var store = new WorkspaceStore(environment, configuration);
            var workspaces = new WorkspaceService(store, paths, new WorkspaceManifestStore(paths));
            var target = Path.Combine(temporary, "application");
            var newRegistration = new WorkspaceRegistration("Empty", Path.Combine(temporary, "new"), "New");
            workspaces.Validate(newRegistration);
            Require(!Directory.Exists(newRegistration.RootPath), "validate new has no writes");
            var newWorkspace = workspaces.Register(newRegistration);
            Require(!Directory.Exists(newRegistration.RootPath), "register does not initialize source");
            Require(store.Get(newWorkspace.WorkspaceId).Mode == "New", "registration survives new store reads");
            using (var archive = ZipFile.OpenRead(Path.Combine(projectRoot, "generated/native-project-planner/complete.zip")))
            {
                foreach (var entry in archive.Entries)
                {
                    if (entry.FullName.EndsWith('/')) continue;
                    var path = Path.GetFullPath(Path.Combine(target, entry.FullName));
                    if (!WorkspacePathValidator.IsWithin(path, target)) throw new Exception("Unsafe test archive");
                    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                    entry.ExtractToFile(path);
                }
            }
            var workspace = workspaces.Register(new("Reference", target, "Existing"));
            Require(workspaces.Register(new("Reference", target, "Existing")).WorkspaceId == workspace.WorkspaceId, "same root has stable identity");
            await RejectAsync(() => { paths.Root("relative"); return Task.CompletedTask; }, "WORKSPACE_PATH");
            await RejectAsync(() => { paths.Root(Path.Combine(Path.GetTempPath(), "outside-approved")); return Task.CompletedTask; }, "WORKSPACE_ROOT_DENIED");
            await RejectAsync(() => { paths.Source(workspace, "client/src/../escape.ts"); return Task.CompletedTask; }, "never").ContinueWith(t =>
            {
                if (t.IsFaulted && t.Exception!.GetBaseException() is GenerationException) Require(true, "artifact traversal rejected");
                else if (t.IsFaulted) throw t.Exception!;
            });
            if (!OperatingSystem.IsWindows())
            {
                Directory.CreateSymbolicLink(Path.Combine(temporary, "link"), target);
                await RejectAsync(() => { paths.Root(Path.Combine(temporary, "link")); return Task.CompletedTask; }, "PATH_LINK");
            }
            var reader = new WorkspaceSourceReader(paths);
            var manifests = new WorkspaceManifestStore(paths);
            var snapshots = new GeneratedSnapshotStore(paths);
            var cache = new WorkspacePreviewCache();
            var validator = new WorkspaceSourceValidator(environment);
            var comparison = new ThreeWayComparisonService();
            var source = new NativeFixtureSource(JsonSerializer.Deserialize<ProjectGenerationResult>(
                File.ReadAllText(Path.Combine(projectRoot, "generated/native-project-planner/result.json")), new JsonSerializerOptions(JsonSerializerDefaults.Web))!);
            var previewService = new WorkspacePreviewService(workspaces, source, reader, manifests, snapshots, comparison, cache, validator);
            var locks = new WorkspaceLockManager(environment);
            var journals = new WorkspaceTransactionJournal(paths);
            var backups = new WorkspaceBackupService(paths, journals);
            var executor = new WorkspaceTransactionExecutor(journals);
            var apply = new WorkspaceChangeApplyService(workspaces, locks, cache, previewService, manifests, snapshots, paths, validator, journals, backups, executor);
            var rollback = new WorkspaceRollbackService(workspaces, locks, journals, backups, executor);
            var generation = new ProjectGenerationRequest([new("countries", 1700, "native-fixture"), new("departments", 1100, "native-fixture")], GenerationPlanner.SupportedTypes);
            var request = new WorkspacePreviewRequest(workspace.WorkspaceId, workspace.Revision, generation);
            var preview = await previewService.PreviewAsync(request, default);
            Require(preview.Changes.Count == 10 && preview.Diagnostics.All(d => d.Severity != "error"), "ten native artifacts with real workspace dependencies");
            Require(!Directory.Exists(Path.Combine(target, ".codegen")), "preview never writes state or source");
            var adopt = Approve(preview, preview.Changes.Select(c => new WorkspaceResolution(c.ChangeId, "AcceptGenerated")).ToArray());
            var receipt = await apply.ApplyAsync(adopt, default);
            Require(receipt.State == "Committed", "explicit adoption committed");
            Require((await apply.ApplyAsync(adopt, default)) == receipt, "idempotent apply receipt");
            await RejectAsync(() => apply.ApplyAsync(adopt with { Fingerprint = "tampered" }, default), "TRANSACTION_REPLAY");
            Require(manifests.Read(workspace).Artifacts.Count == 10, "manifest owns ten approved artifacts");
            preview = await previewService.PreviewAsync(request, default);
            Require(preview.Changes.All(c => c.Status == "Unchanged"), "repeat generation unchanged");
            var selected = preview.Changes.Single(c => c.ArtifactId == "departments.FormSchema");
            var sourcePath = paths.Source(workspace, selected.RelativePath);
            File.AppendAllText(sourcePath, "// developer customization\n");
            await RejectAsync(() => apply.ApplyAsync(Approve(preview, [new(selected.ChangeId, "Automatic")]), default), "STALE_SOURCE");
            preview = await previewService.PreviewAsync(request, default);
            Require(preview.Changes.Single(c => c.ChangeId == selected.ChangeId).Status == "PreserveDeveloperChange", "developer-only edit preserved");
            source.Suffix = "// generated metadata revision\n";
            preview = await previewService.PreviewAsync(request, default);
            Require(preview.Changes.Single(c => c.ChangeId == selected.ChangeId).Status == "Conflict", "overlapping changes block automatic overwrite");
            await RejectAsync(() => apply.ApplyAsync(Approve(preview, [new(selected.ChangeId, "Automatic")]), default), "CONFLICT_UNRESOLVED");
            var merged = await previewService.ResolveAsync(new(workspace.WorkspaceId, preview.PreviewId, preview.Fingerprint,
                new(selected.ChangeId, "ReviewedMerge", selected.GeneratedContent + "// reviewed generated revision\n// developer customization\n")), default);
            Require(merged.PreviewId != preview.PreviewId && merged.Fingerprint != preview.Fingerprint, "manual merge gets a new exact approval fingerprint");
            var mergeReceipt = await apply.ApplyAsync(Approve(merged, [new(selected.ChangeId, "UseMerged")]), default);
            Require(File.ReadAllText(sourcePath).Contains("developer customization"), "reviewed merge retained custom source");
            var tracked = manifests.Read(workspace).Artifacts[selected.ArtifactId];
            Require(tracked.GeneratedHash != tracked.AppliedHash, "generated ancestor and merged applied hashes distinct");
            var rollbackPreview = await rollback.PreviewAsync(workspace.WorkspaceId, mergeReceipt.TransactionId, default);
            Require(rollbackPreview.Conflicts.Length == 0, "rollback preview clean");
            File.AppendAllText(sourcePath, "// later unrelated edit\n");
            await RejectAsync(() => rollback.ApplyAsync(workspace.WorkspaceId, new(mergeReceipt.TransactionId, rollbackPreview.Fingerprint, Guid.NewGuid().ToString("N")), default), "ROLLBACK_CONFLICT");
            Require(File.ReadAllText(sourcePath).Contains("later unrelated edit"), "rollback preserves later developer edit");
            // Recoverable transaction with exact originals and injected interruption.
            var before = File.ReadAllBytes(sourcePath);
            var secondOperation = preview.Changes.Single(c => c.ArtifactId == "countries.FormTsx");
            var secondOperationPath = paths.Source(workspace, secondOperation.RelativePath);
            var secondBefore = File.ReadAllBytes(secondOperationPath);
            var interrupted = backups.Prepare(workspace, Guid.NewGuid().ToString("N"), "test", [
                new(selected.RelativePath, Encoding.UTF8.GetBytes("// temporary valid TypeScript\n"), WorkspaceSourceReader.Hash(before)),
                new(secondOperation.RelativePath, Encoding.UTF8.GetBytes("// second staged source\n"), WorkspaceSourceReader.Hash(secondBefore))]);
            try { executor.Apply(workspace, interrupted, default, _ => throw new IOException("injected disk failure")); }
            catch (IOException) { }
            Require(File.ReadAllBytes(sourcePath).SequenceEqual(before) && File.ReadAllBytes(secondOperationPath).SequenceEqual(secondBefore), "injected multi-file mid-apply failure restores exact original bytes");
            Require(journals.Read(workspace, interrupted.TransactionId)!.State == "RolledBack", "recovered journal durable");
            var crash = backups.Prepare(workspace, Guid.NewGuid().ToString("N"), "crash", [new(selected.RelativePath,
                Encoding.UTF8.GetBytes("// crashed write\n"), WorkspaceSourceReader.Hash(before))]);
            File.WriteAllText(sourcePath, "// crashed write\n");
            new WorkspaceTransactionExecutor(new WorkspaceTransactionJournal(paths)).RecoverPending(workspace);
            Require(File.ReadAllBytes(sourcePath).SequenceEqual(before), "restart recovers pending journal");
            // Successful rollback including absence markers and manifest.
            source.ArtifactToChange = "countries.ReactList";
            var fresh = await previewService.PreviewAsync(request, default);
            var changed = fresh.Changes.Single(c => c.ArtifactId == "countries.ReactList");
            var changeReceipt = await apply.ApplyAsync(Approve(fresh, [new(changed.ChangeId, "AcceptGenerated")]), default);
            var cleanRollback = await rollback.PreviewAsync(workspace.WorkspaceId, changeReceipt.TransactionId, default);
            var undo = new WorkspaceRollbackRequest(changeReceipt.TransactionId, cleanRollback.Fingerprint, Guid.NewGuid().ToString("N"));
            var undone = await rollback.ApplyAsync(workspace.WorkspaceId, undo, default);
            Require((await rollback.ApplyAsync(workspace.WorkspaceId, undo, default)) == undone, "rollback idempotency");
            // Stale metadata, preview expiry, partial selection and independent workspace identities.
            var singleRequest = request with
            {
                Generation = generation with
                {
                    Modules = [new("departments", 1100, "native-fixture")],
                    ArtifactTypes = ["FormSchema"]
                }
            };
            var one = await previewService.PreviewAsync(singleRequest, default);
            var staleMetadata = Approve(one, [new(one.Changes.Single().ChangeId, "KeepCurrent")]);
            source.Suffix += "// next revision\n";
            await RejectAsync(() => apply.ApplyAsync(staleMetadata, default), "STALE_PLAN");
            one = await previewService.PreviewAsync(singleRequest, default);
            var expired = cache.Get(one.PreviewId, workspace.WorkspaceId, one.Fingerprint);
            cache.Add(expired with { View = expired.View with { PreviewId = "expired", ExpiresUtc = DateTimeOffset.UtcNow.AddSeconds(-1) } });
            await RejectAsync(() => { cache.Get("expired", workspace.WorkspaceId, one.Fingerprint); return Task.CompletedTask; }, "STALE_PREVIEW");
            var manifestCount = manifests.Read(workspace).Artifacts.Count;
            await apply.ApplyAsync(Approve(one, [new(one.Changes.Single().ChangeId, "KeepCurrent")]), default);
            Require(manifests.Read(workspace).Artifacts.Count == manifestCount, "partial keep-current never deletes unrelated ownership");
            var secondRoot = Path.Combine(temporary, "second");
            Directory.CreateDirectory(Path.Combine(secondRoot, "client/src"));
            Directory.CreateDirectory(Path.Combine(secondRoot, "server/ptsOffice.Api"));
            File.WriteAllText(Path.Combine(secondRoot, "client/package.json"), "{}");
            File.WriteAllText(Path.Combine(secondRoot, "server/ptsOffice.Api/ptsOffice.Api.csproj"), "<Project />");
            var second = workspaces.Register(new("Second", secondRoot, "Existing"));
            Require(second.WorkspaceId != workspace.WorkspaceId && manifests.Read(second).Artifacts.Count == 0, "two workspaces isolate identity and ownership");
            await RejectAsync(() => { paths.Source(workspace, "client/src/Modules/example.ts"); return Task.CompletedTask; }, "PATH_CASE_COLLISION");
            using (var firstLease = await locks.AcquireAsync(workspace, default))
            {
                var waiting = locks.AcquireAsync(workspace, default);
                Require(!waiting.IsCompleted, "concurrent workspace apply waits for exclusive lease");
                firstLease.Dispose();
                using var secondLease = await waiting;
            }
            var modelFile = preview.Changes.Single(c => c.ArtifactId == "countries.TypeScriptModel");
            var modelPath = paths.Source(workspace, modelFile.RelativePath);
            var modelBytes = File.ReadAllBytes(modelPath);
            File.Delete(modelPath);
            var missingRequest = request with
            {
                Generation = generation with
                {
                    Modules = [new("countries", 1700, "native-fixture")],
                    ArtifactTypes = ["TypeScriptModel"]
                }
            };
            var missing = await previewService.PreviewAsync(missingRequest, default);
            Require(missing.Changes.Single().Status == "DeletedExternally", "deleted tracked file requires recreate review");
            var recreate = await apply.ApplyAsync(Approve(missing, [new(missing.Changes.Single().ChangeId, "AcceptGenerated")]), default);
            Require(File.Exists(modelPath), "explicit recreate restored generated file");
            var undoCreate = await rollback.PreviewAsync(workspace.WorkspaceId, recreate.TransactionId, default);
            await rollback.ApplyAsync(workspace.WorkspaceId, new(recreate.TransactionId, undoCreate.Fingerprint, Guid.NewGuid().ToString("N")), default);
            Require(!File.Exists(modelPath), "rollback restores file absence marker");
            Directory.CreateDirectory(Path.GetDirectoryName(modelPath)!); // rollback removes empty generated directories
            File.WriteAllBytes(modelPath, modelBytes);
            source.ArtifactToChange = "departments.TypeScriptModel";
            var dependencyPreview = await previewService.PreviewAsync(request, default);
            var schemaChange = dependencyPreview.Changes.Single(c => c.ArtifactId == "departments.FormSchema");
            // Adopting an unchanged schema still must not ignore a changed planned model dependency.
            await RejectAsync(() => apply.ApplyAsync(Approve(dependencyPreview, [new(schemaChange.ChangeId, "AcceptGenerated")]), default), "DEPENDENCY_SELECTION");
            // A tracked exact move updates workspace-local registry/ownership, with recomputed imports.
            var templateRepository = new CodeGenerator.Api.Templating.TemplateRepository(environment.ContentRootPath);
            var schemaTargets = new CodeGenerator.Api.Generation.Targets.TargetContractProvider(environment.ContentRootPath);
            var listTargets = new CodeGenerator.Api.Generation.Targets.ReactListTargetProvider(environment.ContentRootPath);
            var planner = new GenerationPlanner(environment.ContentRootPath, listTargets, schemaTargets, templateRepository);
            var baseline = new BaselineSourceReader(Directory.GetFiles(Path.Combine(projectRoot, "baseline"), "*.zip").Single());
            var scanner = new CodeGenerator.Api.Generation.Discovery.TargetProjectScanner(planner, baseline, configuration);
            var registry = new WorkspaceRegistryService(workspaces, store, locks, scanner, planner, manifests);
            var movedRelative = "client/src/modules/countries/types/CountryModel.ts";
            var movedPath = paths.Source(workspace, movedRelative);
            Directory.CreateDirectory(Path.GetDirectoryName(movedPath)!);
            File.Move(modelPath, movedPath);
            var scan = registry.Scan(workspace.WorkspaceId, default);
            Require(scan.Findings.Single(f => f.ArtifactId == "countries.TypeScriptModel").CanApply, "tracked exact move discovered per workspace");
            var mapped = await registry.ApplyAsync(workspace.WorkspaceId,
                new(workspace.Revision, scan.Fingerprint, ["countries.TypeScriptModel"]), default);
            Require(mapped.Revision == workspace.Revision + 1 && manifests.Read(mapped).Artifacts["countries.TypeScriptModel"].RelativePath == movedRelative,
                "approved move updates only workspace registration and tracked path");
            Require(workspaces.Get(mapped.WorkspaceId).Overrides.Artifacts["countries.TypeScriptModel"] == movedRelative,
                "tracked path restores after registration reload");
            Require(planner.Build([], "moved", mapped.Overrides).Artifacts.Single(a => a.Artifact.ArtifactId == "countries.FormSchema")
                .Imports.Any(i => i.Specifier == "../types/CountryModel"), "workspace relocation recalculates generated imports");
            await RejectAsync(() => { workspaces.Get(workspace.WorkspaceId, workspace.Revision); return Task.CompletedTask; }, "STALE_WORKSPACE");
            // Bounds, corruption, encoding, external deletion and path isolation.
            var encoded = new UTF8Encoding(true).GetPreamble().Concat(Encoding.UTF8.GetBytes("export const x = 1;\r\n")).ToArray();
            var decoded = WorkspaceSourceReader.Decode(encoded);
            Require(WorkspaceSourceReader.Encode("export const x = 2;\n", decoded).SequenceEqual(new UTF8Encoding(true).GetPreamble().Concat(Encoding.UTF8.GetBytes("export const x = 2;\r\n"))), "BOM and CRLF preserved");
            Require(comparison.Compare("a\nb\nc\n", "A\nb\nc\n", "a\nb\nC\n").MergedText == "A\nb\nC\n", "disjoint merge");
            Require(comparison.Compare("a\n", null, "b\n").Status == "DeletedExternally", "external deletion requires review");
            Require(comparison.Compare(null, "handwritten", "generated").Status == "Untracked", "unknown ancestor never assumed owned");
            Require(comparison.Compare("a", "local", "a").Status == "PreserveDeveloperChange", "manual-only edit classification");
            Require(comparison.Compare("a", "a", "b").Status == "Update", "clean tracked update");
            Require(comparison.Compare(null, null, "b").Status == "Create", "missing source create classification");
            await RejectAsync(() => validator.ValidateAsync("client/src/test.ts", "export const = ;", default), "SOURCE_VALIDATION");
            var snapshotPath = paths.State(workspace, ".codegen/snapshots/" + tracked.GeneratedHash);
            File.WriteAllText(snapshotPath, "corrupt");
            await RejectAsync(() => { snapshots.Read(workspace, tracked.GeneratedHash); return Task.CompletedTask; }, "SNAPSHOT_CORRUPT");
            Console.WriteLine($"PASS workspace lifecycle: {_checks} assertions. Native output; disposable filesystem; SQL not simulated as live verification.");
        }
        finally { Directory.Delete(temporary, true); }
    }

    private static WorkspaceApplyRequest Approve(WorkspaceChangeSet preview, WorkspaceResolution[] resolutions) => new(
        preview.WorkspaceId, preview.PreviewId, preview.Fingerprint, Guid.NewGuid().ToString("N"), resolutions.Select(r => r.ChangeId).ToArray(), resolutions);

    private sealed class NativeFixtureSource(ProjectGenerationResult native) : IWorkspaceGenerationSource
    {
        public string Suffix { get; set; } = "";
        public string ArtifactToChange { get; set; } = "departments.FormSchema";
        public Task<ProjectGenerationResult> RenderAsync(ProjectGenerationRequest request, PathOverrides overrides, CancellationToken ct)
        {
            var selectedPath = native.Plan.Artifacts.Single(a => a.Artifact.ArtifactId == ArtifactToChange).Artifact.RelativePath;
            var selected = native.Plan.Artifacts.Where(a => a.Action == "Generate" && request.Modules.Any(m => m.ModuleId == a.Artifact.ModuleId) && request.ArtifactTypes.Contains(a.Artifact.ArtifactType)).Select(a => a.Artifact.RelativePath).ToHashSet();
            var output = native.Artifacts.Where(a => selected.Contains(a.RelativePath)).Select(a =>
            {
                var content = a.Content + (a.RelativePath == selectedPath ? Suffix : "");
                return a with { Content = content, ContentHash = WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(content)) };
            }).ToArray();
            var fingerprint = GenerationPlanner.Fingerprint(new { native.Plan.Fingerprint, Suffix, ArtifactToChange, request.Modules, request.ArtifactTypes });
            if (request.ExpectedPlanFingerprint is { } expected && expected != fingerprint)
                throw new WorkspaceException("STALE_PLAN", "Fixture metadata changed.", 409);
            return Task.FromResult(new ProjectGenerationResult(native.Plan with { Fingerprint = fingerprint, Artifacts = native.Plan.Artifacts.Select(a => a with { Action = selected.Contains(a.Artifact.RelativePath) ? "Generate" : "Reference" }).ToArray() }, output));
        }
    }
    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "WorkspaceLifecycleChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
