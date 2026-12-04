using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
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

internal static class M03FoundationChecks
{
    private static void Require(bool ok, string label)
    {
        if (!ok) throw new Exception(label);
        Console.WriteLine("PASS M03 foundation: " + label);
    }
    public static async Task RunAsync(string root)
    {
        var environment = new Environment(Path.Combine(root, "Server"));
        var temporary = Path.Combine(Path.GetTempPath(), "m03-foundation-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workspaces:ApprovedRoots:0"] = temporary,
                ["Workspaces:RegistrationDirectory"] = Path.Combine(temporary, "registration")
            }).Build();
            var paths = new WorkspacePathValidator(configuration, environment);
            var manifests = new WorkspaceManifestStore(paths);
            var store = new WorkspaceStore(environment, configuration);
            var workspaces = new WorkspaceService(store, paths, manifests);
            var workspace = workspaces.Register(new("M03 Reference", Path.Combine(temporary, "new-app"), "New"));
            Require(workspace.TargetContract == WorkspaceTargetContract.Current, "new registration uses SQL2019 contract");
            var oldRoot = Path.Combine(temporary, "historical-registration");
            var historical = new WorkspaceContext(Guid.NewGuid().ToString("N"), 1, "Historical", oldRoot, "New",
                WorkspaceTargetContract.Legacy, "DefaultConnection", new(new(), new()), Guid.NewGuid().ToString("N"));
            store.Save(historical);
            Require(workspaces.Get(historical.WorkspaceId).TargetContract == WorkspaceTargetContract.Current,
                "empty historical registration is upgraded in the current view without writing source");
            var skeleton = new ProjectSkeletonProvider(environment);
            var result = skeleton.Plan(workspace.Name, default);
            Require(result.Artifacts.Count > 100, "large curated skeleton is planned through the common registry");
            Require(result.Artifacts.All(a => !a.RelativePath.Contains("/modules/employee/") && !a.RelativePath.Contains("/Modules/Employees/")), "Employee business module excluded");
            Require(result.Artifacts.Single(a => a.RelativePath == "client/package.json").Content.Contains("m03-reference"), "project identity substituted through JSON");
            Require(result.Artifacts.Single(a => a.RelativePath.EndsWith("AppWorkspace.tsx")).Content.Contains("app.refreshPageGrid?.()"), "inherited callback correction limited to curated output");
            var reader = new WorkspaceSourceReader(paths);
            var snapshots = new GeneratedSnapshotStore(paths);
            var cache = new WorkspacePreviewCache();
            var validator = new WorkspaceSourceValidator(environment);
            var previewService = new WorkspacePreviewService(workspaces, new SkeletonSource(skeleton), reader, manifests, snapshots, new ThreeWayComparisonService(), cache, validator);
            var locks = new WorkspaceLockManager(environment);
            var journals = new WorkspaceTransactionJournal(paths);
            var backups = new WorkspaceBackupService(paths, journals);
            var executor = new WorkspaceTransactionExecutor(journals);
            var apply = new WorkspaceChangeApplyService(workspaces, locks, cache, previewService, manifests, snapshots, paths, validator, journals, backups, executor);
            var request = new WorkspacePreviewRequest(workspace.WorkspaceId, workspace.Revision,
                new ProjectGenerationRequest([], [], Scope: "SkeletonOnly"));
            var preview = await previewService.PreviewAsync(request, default);
            Require(!Directory.Exists(workspace.RootPath), "bootstrap preview makes no destination writes");
            Require(preview.Changes.All(c => c.Status == "Create"), "skeleton artifacts classified as new");
            var receipt = await apply.ApplyAsync(new(workspace.WorkspaceId, preview.PreviewId, preview.Fingerprint,
                Guid.NewGuid().ToString("N"), preview.Changes.Select(c => c.ChangeId).ToArray(), []), default);
            Require(receipt.Created == result.Artifacts.Count, "more than 100 files applied in one journal");
            Require(workspaces.Get(workspace.WorkspaceId).Mode == "Existing", "successful bootstrap enters initialized existing mode");
            Require(journals.Read(workspace, receipt.TransactionId)!.Operations.Length > 100, "large journal can be read for recovery/rollback");
            var initialized = workspaces.Get(workspace.WorkspaceId);
            var repeated = await previewService.PreviewAsync(request with { WorkspaceRevision = initialized.Revision }, default);
            Require(repeated.Changes.All(c => c.Status == "Unchanged"), "repeat skeleton generation is unchanged");
            var copyRoot = Path.Combine(temporary, "rebound");
            foreach (var source in Directory.EnumerateFiles(workspace.RootPath, "*", SearchOption.AllDirectories))
            {
                var destination = Path.Combine(copyRoot, Path.GetRelativePath(workspace.RootPath, source));
                Directory.CreateDirectory(Path.GetDirectoryName(destination)!); File.Copy(source, destination);
            }
            var rebound = workspaces.Register(new("Rebound", copyRoot, "Existing"));
            Require(rebound.WorkspaceId != initialized.WorkspaceId && rebound.ProjectId == initialized.ProjectId, "portable ProjectId survives local registration rebind");
            Require(workspaces.Get(rebound.WorkspaceId).Overrides.Artifacts.Count == 0, "infrastructure paths do not leak into business-module overrides");
            var reboundPreview = await previewService.PreviewAsync(request with { WorkspaceId = rebound.WorkspaceId, WorkspaceRevision = rebound.Revision }, default);
            Require(reboundPreview.Changes.All(change => change.Status == "Unchanged"), "rebind preserves project name and repeat output independently of the local display name");
            var manifest = manifests.Read(rebound);
            Require(manifest.Artifacts.Count == result.Artifacts.Count && manifest.Version == 2, "rebound project retains v2 ownership and ancestors");
            var oldIdentityPath = paths.State(rebound, ".codegen/project.json");
            var oldManifestPath = paths.State(rebound, ".codegen/manifest.json");
            File.WriteAllText(oldIdentityPath, File.ReadAllText(oldIdentityPath).Replace(WorkspaceTargetContract.Current, WorkspaceTargetContract.Legacy));
            File.WriteAllText(oldManifestPath, File.ReadAllText(oldManifestPath).Replace(WorkspaceTargetContract.Current, WorkspaceTargetContract.Legacy));
            var historicalRoot = Path.Combine(temporary, "historical-rebound");
            foreach (var file in Directory.EnumerateFiles(copyRoot, "*", SearchOption.AllDirectories))
            {
                var destination = Path.Combine(historicalRoot, Path.GetRelativePath(copyRoot, file));
                Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
                File.Copy(file, destination);
            }
            var historicalRebound = workspaces.Register(new("Historical rebind", historicalRoot, "Existing"));
            Require(historicalRebound.TargetContract == WorkspaceTargetContract.Legacy && historicalRebound.ProjectId == initialized.ProjectId,
                "old portable contract and ownership survive import without relabeling");
            Require(manifests.Read(workspaces.Get(historicalRebound.WorkspaceId)).Artifacts.Count == result.Artifacts.Count,
                "historical manifest remains readable");
            Require(BaselineSourceReader.IsReviewedManifestHash(BaselineSourceReader.HistoricalHash) &&
                !BaselineSourceReader.IsReviewedManifestHash(new string('0', 64)), "only reviewed manifest baseline identities are accepted");
            var original = new BaselineSourceReader(Directory.GetFiles(Path.Combine(root, "baseline"), "*.zip").Single());
            var archive = new GeneratedProjectZipWriter(original).Create(result, "CuratedProject");
            Require(archive.Length > 0, "curated ZIP supports new artifacts without fake baseline originals");
            var output = Path.Combine(root, "generated/m03-skeleton"); Directory.CreateDirectory(output);
            File.WriteAllBytes(Path.Combine(output, "curated.zip"), archive);
            foreach (var artifact in result.Artifacts)
            {
                var destination = Path.Combine(output, "project", artifact.RelativePath);
                Directory.CreateDirectory(Path.GetDirectoryName(destination)!); File.WriteAllBytes(destination, artifact.Bytes());
            }
            try { WorkspaceCapacity.Validate(WorkspaceCapacity.MaximumOperations + 1, 0); throw new Exception("capacity not rejected"); }
            catch (WorkspaceException ex) when (ex.Code == "WORKSPACE_CAPACITY") { Require(true, "oversized transaction rejected in preflight"); }
            await validator.ValidateAsync("server/ptsOffice.Api/Valid.cs", "namespace Example; public sealed record Value(int Id);", default);
            await validator.ValidateAsync("client/package.json", "{\"name\":\"example\"}", default);
            await validator.ValidateAsync("server/ptsOffice.Api/Valid.csproj", "<Project Sdk=\"Microsoft.NET.Sdk\" />", default);
            Require(true, "C#, JSON and XML validators dispatch without TypeScript parser");
            M03ModuleChecks.Run(root);
            var moduleOutput = JsonSerializer.Deserialize<ProjectGenerationResult>(File.ReadAllText(Path.Combine(root, "generated/m03-modules/result.json")), new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
            var protectedPath = "client/src/app/config/sidebarMenu.ts";
            var colliding = moduleOutput.Plan.Artifacts.First(a => a.Action == "Generate" && a.Artifact.ModuleId == "countries");
            var collisionPlan = moduleOutput.Plan with
            {
                Artifacts = moduleOutput.Plan.Artifacts.Select(a => a.Artifact.ArtifactId == colliding.Artifact.ArtifactId
                    ? a with { Artifact = a.Artifact with { RelativePath = protectedPath } } : a).ToArray()
            };
            try
            {
                WorkspaceGenerationSource.Combine(result, moduleOutput with { Plan = collisionPlan });
                throw new Exception("Module output must not replace shared skeleton infrastructure.");
            }
            catch (GenerationException exception) when (exception.Code == "SKELETON_COLLISION") { }
            var combined = WorkspaceGenerationSource.Combine(result, moduleOutput);
            Require(combined.Artifacts.Count == result.Artifacts.Count + 57, "skeleton and pair share one collision-free artifact plan with registration replacement");
            var combinedWorkspace = workspaces.Register(new("M03 Reference", Path.Combine(temporary, "combined"), "New"));
            var combinedPreviews = new WorkspacePreviewService(workspaces, new CombinedSource(combined), reader, manifests, snapshots, new ThreeWayComparisonService(), cache, validator);
            var combinedApply = new WorkspaceChangeApplyService(workspaces, locks, cache, combinedPreviews, manifests, snapshots, paths, validator, journals, backups, executor);
            var combinedPreview = await combinedPreviews.PreviewAsync(new(combinedWorkspace.WorkspaceId, combinedWorkspace.Revision, new([], [], Scope: "SkeletonAndModules")), default);
            Require(combinedPreview.Diagnostics.All(d => d.Severity != "error"), "combined plan has complete generated and infrastructure dependencies");
            await combinedApply.ApplyAsync(new(combinedWorkspace.WorkspaceId, combinedPreview.PreviewId, combinedPreview.Fingerprint, Guid.NewGuid().ToString("N"), combinedPreview.Changes.Select(c => c.ChangeId).ToArray(), []), default);
            var combinedOutput = Path.Combine(root, "generated/m03-combined/project");
            // These are test-owned output directories, never a registered user workspace.
            if (Directory.Exists(combinedOutput)) Directory.Delete(combinedOutput, true);
            foreach (var artifact in combined.Artifacts)
            {
                var destination = Path.Combine(combinedOutput, artifact.RelativePath);
                Directory.CreateDirectory(Path.GetDirectoryName(destination)!); File.WriteAllBytes(destination, artifact.Bytes());
            }
            Require(File.ReadAllText(paths.Source(combinedWorkspace, "client/src/app/generated/modules.ts")).Contains("departmentModule"), "generated navigation companion is included in the common apply");
            var rollback = new WorkspaceRollbackService(workspaces, locks, journals, backups, executor);
            var rollbackPreview = await rollback.PreviewAsync(workspace.WorkspaceId, receipt.TransactionId, default);
            await rollback.ApplyAsync(workspace.WorkspaceId, new(receipt.TransactionId, rollbackPreview.Fingerprint, Guid.NewGuid().ToString("N")), default);
            Require(result.Artifacts.All(a => !File.Exists(paths.Source(workspace, a.RelativePath))), "large skeleton rollback restores the original empty destination");
            Require(workspaces.Get(workspace.WorkspaceId).Mode == "New", "rollback clears initialized portable identity while retaining recoverable local registration");
            Console.WriteLine("PASS M03 foundation: native bootstrap, capacity, portability and rollback-readable state; live SQL/browser remains separate.");
        }
        finally { Directory.Delete(temporary, true); }
    }
    private sealed class CombinedSource(ProjectGenerationResult result) : IWorkspaceGenerationSource
    {
        public Task<ProjectGenerationResult> RenderAsync(ProjectGenerationRequest request, PathOverrides overrides, CancellationToken ct) => Task.FromResult(result);
    }
    private sealed class SkeletonSource(ProjectSkeletonProvider provider) : IWorkspaceGenerationSource
    {
        public Task<ProjectGenerationResult> RenderAsync(ProjectGenerationRequest request, PathOverrides overrides, CancellationToken ct) =>
            Task.FromResult(provider.Plan(request.ProjectName!, ct));
    }
    private sealed class Environment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "M03FoundationChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
