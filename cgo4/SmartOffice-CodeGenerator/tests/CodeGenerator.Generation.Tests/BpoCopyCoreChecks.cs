using System.Text.Json;
using CodeGenerator.Api.Bootstrap;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class BpoCopyCoreChecks
{
    internal static void Run(string root)
    {
        var temporary = Path.Combine(Path.GetTempPath(), "cg-bpo-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            var workspace = new WorkspaceContext(Guid.NewGuid().ToString("N"), 1, "BPO test", Path.Combine(temporary, "target"),
                "New", WorkspaceTargetContract.BaseProject, "DefaultConnection", new(new(), new()), Guid.NewGuid().ToString("N"));
            var server = Path.Combine(root, "Server");
            var source = TestReferenceRoots.Bootstrap();
            var environment = new TestEnvironment(server);
            var plan = BootstrapCopyPlan.Prepare(workspace, source, new(), default);
            var legacy = new ProjectSkeletonProvider(environment, paths: TestReferenceRoots.BootstrapPaths(environment, source)).PlanBaseProject(workspace.Name, default);
            Require(plan.SourceFileCount == 1870 && plan.Files.Count == 1872, "Complete source + portable state inventory");
            Require(legacy.Plan.Fingerprint == plan.PlanFingerprint, "Same reviewed fingerprint");
            var legacyByPath = legacy.Artifacts.ToDictionary(file => file.RelativePath);
            foreach (var file in plan.Files.Take(plan.SourceFileCount))
                Require(file.Bytes.SequenceEqual(legacyByPath[file.RelativePath].Bytes()), "Exact parity: " + file.RelativePath);
            var manifest = JsonSerializer.Deserialize<WorkspaceManifest>(plan.Files.Single(file => file.RelativePath == ".codegen/manifest.json").Bytes, WorkspaceStore.Json)!;
            Require(manifest.Version == 2 && manifest.ProjectId == workspace.EffectiveProjectId && manifest.Artifacts.Count == 1870, "Portable manifest");
            foreach (var file in plan.Files.Take(plan.SourceFileCount))
            {
                var id = "skeleton." + GenerationPlanner.Fingerprint(file.RelativePath);
                var artifact = manifest.Artifacts[id];
                Require(artifact.Ownership == "BaseCopy" && artifact.AppliedHash == file.Sha256 && artifact.GeneratedHash == file.Sha256, "Ownership parity: " + file.RelativePath);
            }
            var stage = Path.Combine(temporary, "stage");
            Directory.CreateDirectory(stage);
            var progress = new List<BootstrapCopyProgress>();
            var metrics = BootstrapFileWriter.CopyToEmptyDirectory(plan, stage, default, progress.Add);
            Require(metrics.FilesWritten == 1872 && progress.Count == 1873 && progress[^1].CompletedFiles == 1872, "Single-write complete progress");
            BootstrapFileWriter.VerifyDirectory(plan, stage, default);
            Reject("BOOTSTRAP_STAGE_NOT_EMPTY", () => BootstrapFileWriter.CopyToEmptyDirectory(plan, stage, default));
            Reject("BOOTSTRAP_PORTABLE_RECEIPT", () => BootstrapPortableReceipt.ReadCommitted(stage, workspace.EffectiveProjectId));
            var sentinel = Path.Combine(stage, "unexpected.txt");
            File.WriteAllText(sentinel, "developer");
            Reject("BOOTSTRAP_COPY_CONFLICT", () => BootstrapFileWriter.VerifyDirectory(plan, stage, default));
            Require(File.ReadAllText(sentinel) == "developer", "Unexpected source preserved");
            File.Delete(sentinel);
            var sample = Path.Combine(stage, plan.Files[0].RelativePath);
            File.AppendAllText(sample, "tamper");
            Reject("BOOTSTRAP_COPY_INTEGRITY", () => BootstrapFileWriter.VerifyDirectory(plan, stage, default));
            var empty = Path.Combine(temporary, "cancelled");
            Directory.CreateDirectory(empty);
            using (var cancellation = new CancellationTokenSource())
            {
                cancellation.Cancel();
                try { BootstrapFileWriter.CopyToEmptyDirectory(plan, empty, cancellation.Token); throw new Exception("Expected cancellation"); }
                catch (OperationCanceledException) { }
            }
            Require(!Directory.EnumerateFileSystemEntries(empty).Any(), "Cancellation before first write leaves directory untouched");
            Reject("BOOTSTRAP_CONTRACT", () => BootstrapCopyPlan.Prepare(workspace with { Mode = "Existing" }, source, new(), default));
            Reject("WORKSPACE_CAPACITY", () => BootstrapCopyPlan.Prepare(workspace, source, new(Artifacts: 10), default));
            CheckIndex(temporary);
            CheckPublication(temporary, workspace, source);
            CheckLifecycle(temporary, workspace, source).GetAwaiter().GetResult();
            Console.WriteLine($"PASS native BPO core: {metrics.FilesWritten} writes, {metrics.BytesWritten} bytes, copy {metrics.CopyMs}ms, verify {metrics.VerifyMs}ms; legacy output/ownership parity, conflicts, cancellation and cache invalidation.");
        }
        finally { Directory.Delete(temporary, true); }
    }

    private static void CheckPublication(string root, WorkspaceContext original, string source)
    {
        var generator = Path.Combine(root, "generator-state");
        Directory.CreateDirectory(generator);
        var environment = new TestEnvironment(generator);
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Workspaces:ApprovedRoots:0"] = root
        }).Build();
        var validator = new WorkspacePathValidator(configuration, environment);
        var operationStore = new BootstrapOperationStore(environment);
        var publication = new BootstrapPublication(operationStore, validator);
        var locks = new WorkspaceLockManager(environment);
        foreach (var existed in new[] { false, true })
        {
            var target = Path.Combine(root, existed ? "empty-target" : "missing-target");
            if (existed) Directory.CreateDirectory(target);
            var workspace = original with { WorkspaceId = Guid.NewGuid().ToString("N"), ProjectId = Guid.NewGuid().ToString("N"), RootPath = target };
            var plan = BootstrapCopyPlan.Prepare(workspace, source, new(), default);
            using var lease = locks.AcquireAsync(workspace, default).GetAwaiter().GetResult();
            var operationId = Guid.NewGuid().ToString("N");
            using var stop = new CancellationTokenSource();
            var interrupted = publication.Start(plan, operationId, stop.Token, progress =>
            {
                if (progress.CompletedFiles == 1) stop.Cancel();
            });
            Require(interrupted.State == "Cancelled" && Directory.Exists(target) == existed, "Cancellation retains publication boundary");
            Require(operationStore.Read(workspace)?.OperationId == operationId, "Durable operation identity");
            var stage = existed ? target : Path.Combine(root, ".codegen-bootstrap-" + interrupted.StageToken);
            Reject("BOOTSTRAP_PORTABLE_RECEIPT", () => BootstrapPortableReceipt.ReadCommitted(stage, workspace.EffectiveProjectId));
            var sentinel = Path.Combine(stage, "unexpected.txt");
            File.WriteAllText(sentinel, "developer-owned");
            var conflict = publication.Recover(plan, default);
            Require(conflict.State == "RecoveryRequired" && File.ReadAllText(sentinel) == "developer-owned", "Recovery preserves unexpected entry");
            File.Delete(sentinel); // test-only, explicit conflict resolution
            var committed = publication.Recover(plan, default);
            Require(committed.State == "Committed" && Directory.Exists(target) && committed.Metrics?.FilesWritten == 1872, "Resume writes only missing files");
            BootstrapFileWriter.InspectDigests(BootstrapPortableReceipt.Expected(operationStore.Read(workspace)!), target, default, true);
            Require(BootstrapPortableReceipt.ReadCommitted(target, workspace.EffectiveProjectId)?.OperationId == operationId, "Portable committed receipt");
            Reject("BOOTSTRAP_PORTABLE_RECEIPT", () => BootstrapPortableReceipt.ReadCommitted(target, Guid.NewGuid().ToString("N")));
            var marker = Path.Combine(target, BootstrapPortableReceipt.ReceiptPath);
            var receiptBytes = File.ReadAllBytes(marker);
            File.Delete(marker); // disposable fault injection only
            Reject("BOOTSTRAP_PORTABLE_RECEIPT", () => BootstrapPortableReceipt.ReadCommitted(target, workspace.EffectiveProjectId));
            File.WriteAllBytes(marker, receiptBytes);
            Require(publication.Start(plan, operationId, default).State == "Committed", "Same operation replay");
            Reject("BOOTSTRAP_OPERATION_EXISTS", () => publication.Start(plan, Guid.NewGuid().ToString("N"), default));
            if (!existed) Require(!Directory.Exists(stage), "Single directory publication");
            var rollback = new BootstrapRollback(operationStore, validator);
            var extra = Path.Combine(target, "developer.txt");
            File.WriteAllText(extra, "preserve");
            var blocked = rollback.Preview(workspace, committed);
            Require(blocked.Conflicts.Length > 0, "Unexpected developer file blocks complete rollback");
            Reject("BOOTSTRAP_ROLLBACK_CONFLICT", () => rollback.Apply(workspace, committed, new(operationId, blocked.Fingerprint, Guid.NewGuid().ToString("N"))));
            Require(File.ReadAllText(extra) == "preserve", "Rollback conflict preserves developer file");
            File.Delete(extra); // disposable fixture only
            var preview = rollback.Preview(workspace, committed);
            Require(preview.Conflicts.Length == 0 && !preview.SupportsSelection, "Complete reviewed rollback");
            var rollbackId = Guid.NewGuid().ToString("N");
            var request = new CodeGenerator.Api.Output.Models.WorkspaceRollbackRequest(operationId, preview.Fingerprint, rollbackId);
            var receipt = rollback.Apply(workspace, committed, request);
            var rolledBack = operationStore.Read(workspace)!;
            Require(receipt.TransactionId == rollbackId && rolledBack.State == "RolledBack", "Durable rollback receipt");
            Require(Directory.Exists(target) == existed && (!existed || !Directory.EnumerateFileSystemEntries(target).Any()), "Original target state restored");
            var archive = Path.Combine(root, ".codegen-bootstrap-rollback-" + committed.StageToken);
            BootstrapFileWriter.InspectDigests(BootstrapPortableReceipt.Expected(rolledBack), archive, default, true);
            Require(rollback.Apply(workspace, rolledBack, request).TransactionId == rollbackId, "Rollback replay idempotent");
            Reject("BOOTSTRAP_REPLAY", () => publication.Start(plan, operationId, default));
        }
        var occupied = Path.Combine(root, "occupied");
        Directory.CreateDirectory(occupied);
        File.WriteAllText(Path.Combine(occupied, "developer.txt"), "keep");
        var occupiedWorkspace = original with { WorkspaceId = Guid.NewGuid().ToString("N"), RootPath = occupied };
        var occupiedPlan = BootstrapCopyPlan.Prepare(occupiedWorkspace, source, new(), default);
        using var occupiedLease = locks.AcquireAsync(occupiedWorkspace, default).GetAwaiter().GetResult();
        Reject("BOOTSTRAP_PUBLICATION_CONFLICT", () => publication.Start(occupiedPlan, Guid.NewGuid().ToString("N"), default));
        Require(operationStore.Read(occupiedWorkspace) is null && File.ReadAllText(Path.Combine(occupied, "developer.txt")) == "keep", "Nonempty target rejected before journal or mutation");
    }

    private static async Task CheckLifecycle(string root, WorkspaceContext original, string source)
    {
        var generator = Path.Combine(root, "lifecycle-generator");
        Directory.CreateDirectory(generator);
        // Test-only trusted copy; real generator source and registration state are untouched.
        var trusted = Path.Combine(root, "external-bootstrap-pack");
        Directory.CreateDirectory(trusted);
        File.Copy(Path.Combine(source, "base-project-manifest.json"), Path.Combine(trusted, "base-project-manifest.json"));
        foreach (var entry in BaseProjectProvider.ReadInventory(source))
        {
            var destination = Path.Combine(trusted, entry.RelativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
            File.WriteAllBytes(destination, BaseProjectProvider.ReadVerifiedFile(source, entry));
        }
        var environment = new TestEnvironment(generator);
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Workspaces:EnableFilesystem"] = "true", ["Workspaces:EnableLocalSetup"] = "true", ["Workspaces:BootstrapSourceRoot"] = trusted
        }).Build();
        var registrations = new WorkspaceStore(environment, config);
        var paths = new WorkspacePathValidator(config, environment, registrations);
        var operations = new BootstrapOperationStore(environment);
        var workspaces = new WorkspaceService(registrations, paths, new WorkspaceManifestStore(paths), operations);
        var setup = new LocalWorkspaceSetupService(registrations, paths, workspaces);
        var locks = new WorkspaceLockManager(environment);
        var publication = new BootstrapPublication(operations, paths);
        using var runner = new BootstrapOperationRunner(publication, operations, Microsoft.Extensions.Logging.Abstractions.NullLogger<BootstrapOperationRunner>.Instance);
        await runner.StartAsync(default);
        try
        {
            var target = Path.Combine(root, "lifecycle-target");
            Directory.CreateDirectory(target);
            var workspace = setup.Save(new("BPO Lifecycle", target, "New"));
            var service = new BootstrapLifecycleService(workspaces, registrations, paths, locks, operations, runner, new());
            var review = await service.PrepareAsync(workspace.WorkspaceId, default);
            Require(review.FileCount == 1870 && service.Files(workspace.WorkspaceId, review.PlanId).Count == 1870, "Lightweight inventory");
            var first = service.Content(workspace.WorkspaceId, review.PlanId, 0);
            Require(first.File.FileId == 0, "Lazy content identity");
            var operationId = Guid.NewGuid().ToString("N");
            var request = new BootstrapStartRequest(review.PlanId, review.Fingerprint, workspace.Revision, operationId);
            // Write intent separately to exercise startup restore with a deliberately partial portable file.
            var plan = BootstrapCopyPlan.Prepare(workspace, trusted, new(), default);
            BootstrapOperation pending;
            using (await locks.AcquireAsync(workspace, default))
            {
                pending = operations.Create(plan, operationId, true, review.Fingerprint);
                var partialState = Path.Combine(target, ".codegen");
                Directory.CreateDirectory(partialState);
                File.WriteAllBytes(Path.Combine(partialState, "project.json"), WorkspacePortableState.ProjectBytes(workspace));
                Require(workspaces.GetForSession(workspace.WorkspaceId).Mode == "New" && setup.Status().ActiveWorkspace?.Mode == "New", "Pending workspace never exposed as Existing");
                Reject("BOOTSTRAP_PENDING", () => workspaces.Get(workspace.WorkspaceId));
                File.Delete(Path.Combine(partialState, "project.json")); // fixture-only removal; no operation had started writing
                Directory.Delete(partialState);
            }
            Require((await service.StartAsync(workspace.WorkspaceId, request, default)).OperationId == pending.OperationId, "Duplicate start returns existing intent");
            await service.RecoverAsync(workspace.WorkspaceId, default);
            using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(5));
            BootstrapStatusView status;
            do
            {
                await Task.Delay(100, timeout.Token);
                status = service.Status(workspace.WorkspaceId, operationId);
            } while (status.Running);
            Require(status.State == "Committed" && status.CompletedFiles == 1874 && status.ProgressKnown, "Recovered hosted worker committed exact inventory");
            Require(workspaces.Get(workspace.WorkspaceId).Mode == "Existing", "Session transitions only after commit");
            Require(BootstrapPortableReceipt.ReadCommitted(target, workspace.EffectiveProjectId)?.OperationId == operationId, "Portable receipt present after hosted commit");
            Require((await service.StartAsync(workspace.WorkspaceId, request, default)).State == "Committed", "Committed duplicate receipt");
            BootstrapFileWriter.InspectDigests(BootstrapPortableReceipt.Expected(operations.Read(workspace)!), target, default, true);
            var adapter = new BootstrapRollback(operations, paths);
            var journal = new CodeGenerator.Api.Output.Writers.WorkspaceTransactionJournal(paths);
            var rollback = new CodeGenerator.Api.Output.Writers.WorkspaceRollbackService(workspaces, locks, journal,
                new(paths, journal), new(journal), setup, operations, adapter);
            var rollbackReview = await rollback.PreviewAsync(workspace.WorkspaceId, operationId, default);
            Require(rollbackReview.Conflicts.Length == 0, "Existing reviewed rollback route dispatches bootstrap");
            await rollback.ApplyAsync(workspace.WorkspaceId, new(operationId, rollbackReview.Fingerprint, Guid.NewGuid().ToString("N")), default);
            Require(workspaces.GetForSession(workspace.WorkspaceId).Mode == "New" && !Directory.EnumerateFileSystemEntries(target).Any(), "Rollback returns original empty target and New session");
            var next = await service.PrepareAsync(workspace.WorkspaceId, default);
            Require(next.FileCount == 1870, "New initialization review after rollback");
        }
        finally { await runner.StopAsync(default); }
    }

    private static void CheckIndex(string root)
    {
        var file = Path.Combine(root, "cache.txt");
        File.WriteAllText(file, "original");
        using var index = new WorkspaceFileIndex();
        WorkspaceSource Actual() => WorkspaceSourceReader.Decode(File.ReadAllBytes(file));
        var first = index.Read(root, file, Actual);
        first.Bytes![0] = (byte)'X'; // cache must not expose mutable retained bytes
        Require(index.Read(root, file, Actual).Text == "original", "Index returns independent bytes");
        File.WriteAllText(file, "changed-size");
        Require(index.Read(root, file, Actual).Text == "changed-size", "Changed stamp cannot reuse stale cache");
        index.InvalidateAll();
        var calls = 0;
        Require(index.Read(root, file, () => { calls++; return Actual(); }).Text == "changed-size" && calls == 1, "Invalidation forces authoritative read");
        File.Delete(file);
        Require(!index.Read(root, file, () => new(null, null, null, false, "\n")).Exists, "Deleted file is not cached");
    }
    private static void Reject(string code, Action action)
    {
        try { action(); } catch (WorkspaceException ex) when (ex.Code == code) { return; }
        throw new Exception("Expected " + code);
    }
    private static void Require(bool value, string message) { if (!value) throw new Exception(message); }
    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "BPO.Tests";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
