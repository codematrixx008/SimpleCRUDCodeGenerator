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

internal static class M03SafetyChecks
{
    private static int _checks;
    private static void Require(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
        _checks++;
        Console.WriteLine("PASS M03 safety: " + message);
    }

    private static async Task Reject(Func<Task> action, string code)
    {
        try { await action(); }
        catch (WorkspaceException error) when (error.Code == code) { Require(true, code); return; }
        catch (GenerationException error) when (error.Code == code) { Require(true, code); return; }
        throw new Exception("Expected rejection: " + code);
    }

    public static async Task RunAsync(string root)
    {
        var temporary = Path.Combine(Path.GetTempPath(), "m03-safety-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            var environment = new Environment(Path.Combine(root, "Server"));
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workspaces:ApprovedRoots:0"] = temporary,
                ["Workspaces:RegistrationDirectory"] = Path.Combine(temporary, "registrations")
            }).Build();
            var paths = new WorkspacePathValidator(configuration, environment);
            await CheckPathsAsync(temporary, paths);
            var manifests = new WorkspaceManifestStore(paths);
            var workspaces = new WorkspaceService(new WorkspaceStore(environment, configuration), paths, manifests);
            var reader = new WorkspaceSourceReader(paths);
            var snapshots = new GeneratedSnapshotStore(paths);
            var cache = new WorkspacePreviewCache();
            var source = new Source();
            var validator = new WorkspaceSourceValidator(environment);
            var previews = new WorkspacePreviewService(workspaces, source, reader, manifests, snapshots, new ThreeWayComparisonService(), cache, validator);
            var journals = new WorkspaceTransactionJournal(paths);
            var backups = new WorkspaceBackupService(paths, journals);
            var executor = new WorkspaceTransactionExecutor(journals);
            var locks = new WorkspaceLockManager(environment);
            var apply = new WorkspaceChangeApplyService(workspaces, locks, cache, previews, manifests, snapshots, paths, validator, journals, backups, executor);
            var rollback = new WorkspaceRollbackService(workspaces, locks, journals, backups, executor);
            var workspace = workspaces.Register(new("Safety", Path.Combine(temporary, "app"), "New"));
            var constrained = workspaces.Register(new("Constrained", Path.Combine(temporary, "constrained"), "New"));
            var constrainedPreview = await previews.PreviewAsync(new(constrained.WorkspaceId, constrained.Revision,
                new([], [], Scope: "SkeletonOnly")), default);
            var constrainedBackups = new WorkspaceBackupService(paths, journals, new(Operations: 3));
            var constrainedApply = new WorkspaceChangeApplyService(workspaces, locks, cache, previews, manifests,
                snapshots, paths, validator, journals, constrainedBackups, executor);
            await Reject(() => constrainedApply.ApplyAsync(Approve(constrainedPreview), default), "WORKSPACE_CAPACITY");
            Require(!Directory.Exists(constrained.RootPath) && workspaces.Get(constrained.WorkspaceId).Readiness == "Registered",
                "configured apply capacity rejects before reservation, snapshots or staging");
            cache.Release(constrainedPreview.PreviewId);
            var request = new WorkspacePreviewRequest(workspace.WorkspaceId, workspace.Revision, new([], [], Scope: "SkeletonOnly"));
            var preview = await previews.PreviewAsync(request, default);
            Directory.CreateDirectory(workspace.RootPath);
            File.WriteAllText(Path.Combine(workspace.RootPath, "external.txt"), "keep");
            await Reject(() => apply.ApplyAsync(Approve(preview), default), "WORKSPACE_NOT_EMPTY");
            Require(!Directory.Exists(Path.Combine(workspace.RootPath, ".codegen")), "unexpected file blocks bootstrap before staging");
            File.Delete(Path.Combine(workspace.RootPath, "external.txt"));
            await Reject(() => apply.ApplyAsync(Approve(preview) with { SelectedChangeIds = [preview.Changes[0].ChangeId] }, default), "BOOTSTRAP_SELECTION");
            var receipt = await apply.ApplyAsync(Approve(preview), default);
            Require(File.ReadAllBytes(paths.Source(workspace, "assets/logo.png")).SequenceEqual(source.Asset), "binary asset applied as exact bytes");
            Require(JsonDocument.Parse(File.ReadAllBytes(paths.State(workspace, ".codegen/project.json"))).RootElement.GetProperty("layout").GetProperty("apiProject").GetString() == "server/ptsOffice.Api/ptsOffice.Api.csproj", "portable identity includes reviewed layout");
            Require(!File.ReadAllText(paths.State(workspace, ".codegen/project.json")).Contains(temporary), "portable identity excludes absolute host paths");
            await Reject(() => { cache.Get(preview.PreviewId, workspace.WorkspaceId, preview.Fingerprint); return Task.CompletedTask; }, "STALE_PREVIEW");
            var initialized = workspaces.Get(workspace.WorkspaceId);
            request = request with { WorkspaceRevision = initialized.Revision };
            File.WriteAllBytes(paths.Source(workspace, "assets/logo.png"), [7, 8, 9]);
            source.Asset = [0, 5, 255, 4];
            var conflict = await previews.PreviewAsync(request, default);
            var retained = cache.Get(conflict.PreviewId, workspace.WorkspaceId, conflict.Fingerprint);
            var binary = conflict.Changes.Single(change => change.ContentKind == "Binary");
            Require(binary.Status == "Conflict" && binary.CurrentContent is null, "binary conflict uses hashes without text merge");
            await Reject(() => previews.ResolveAsync(new(workspace.WorkspaceId, conflict.PreviewId, conflict.Fingerprint, new(binary.ChangeId, "ReviewedMerge", "unsafe")), default), "BINARY_MERGE");
            await Reject(() => apply.ApplyAsync(Approve(conflict), default), "CONFLICT_UNRESOLVED");
            var updated = await apply.ApplyAsync(Approve(conflict) with { Resolutions = [new(binary.ChangeId, "AcceptGenerated")] }, default);
            var undo = await rollback.PreviewAsync(workspace.WorkspaceId, updated.TransactionId, default);
            await rollback.ApplyAsync(workspace.WorkspaceId, new(updated.TransactionId, undo.Fingerprint, Guid.NewGuid().ToString("N")), default);
            Require(File.ReadAllBytes(paths.Source(workspace, "assets/logo.png")).SequenceEqual(new byte[] { 7, 8, 9 }), "binary rollback restores exact developer bytes");
            var tiny = new GeneratedSnapshotStore(paths, new(SnapshotBytes: 1));
            await Reject(() => { tiny.ValidatePending(workspace, [new byte[] { 19, 20 }]); return Task.CompletedTask; }, "SNAPSHOT_RETENTION");
            await Reject(() => validator.ValidateAsync("server/ptsOffice.Api/Invalid.cs", "public class {", default), "SOURCE_VALIDATION");
            await Reject(() => validator.ValidateAsync("client/package.json", "{", default), "SOURCE_VALIDATION");
            await Reject(() => validator.ValidateAsync("server/ptsOffice.Api/Invalid.csproj", "<!DOCTYPE x [<!ENTITY y 'test'>]><x/>", default), "SOURCE_VALIDATION");
            await Reject(() => validator.ValidateAsync("database/setup.sql", "SELECT 1;", default), "SQL_DEFERRED");
            await validator.ValidateAsync("database/Review/sample.sql", ":ON ERROR EXIT\nSELECT 1;\nGO", default);
            await Reject(() => validator.ValidateAsync("database/Review/sample.sql", ":r external.sql", default), "SQL_DIRECTIVE");
            await Reject(() => validator.ValidateAsync("database/Review/sample.sql", "SELECT $(value);", default), "SQL_DIRECTIVE");
            await Reject(() => validator.ValidateAsync("database/Review/sample.sql", "CREATE TABLE dbo.Broken (", default), "SOURCE_VALIDATION");
            foreach (var unsafePath in new[] { "assets/../escape.txt", "server/CON.cs", "client/.env", "client/node_modules/x.ts", "assets/appsettings.Development.json", "assets/A.exe" })
                await Reject(() => { ArtifactFilePolicy.Validate(unsafePath); return Task.CompletedTask; }, "OUTPUT_PATH");
            var encoded = WorkspaceSourceReader.Encode("line1\nline2\n", WorkspaceSourceReader.Decode([0xef, 0xbb, 0xbf, 13, 10]));
            Require(encoded.SequenceEqual(new byte[] { 0xef, 0xbb, 0xbf }.Concat(Encoding.UTF8.GetBytes("line1\r\nline2\r\n"))),
                "text encoding preserves UTF-8 BOM and CRLF");
            await Reject(() => { WorkspaceSourceReader.Decode([0xff, 0xfe]); return Task.CompletedTask; }, "SOURCE_ENCODING");
            await Reject(() => { WorkspaceSourceReader.Decode(Encoding.UTF8.GetBytes("a\r\nb\n")); return Task.CompletedTask; }, "SOURCE_NEWLINES");
            var zipWriter = new GeneratedProjectZipWriter(new BaselineSourceReader(Path.Combine(temporary, "missing-baseline.zip")));
            var zipInput = await source.RenderAsync(request.Generation, workspace.Overrides, default);
            var zip = zipWriter.Create(zipInput, "CuratedProject");
            Require(zip.SequenceEqual(zipWriter.Create(zipInput, "CuratedProject")), "new-artifact ZIP deterministic without a baseline archive");
            using (var archive = new System.IO.Compression.ZipArchive(new MemoryStream(zip)))
            using (var content = archive.GetEntry("assets/logo.png")!.Open())
            using (var memory = new MemoryStream())
            {
                content.CopyTo(memory);
                Require(memory.ToArray().SequenceEqual(source.Asset), "ZIP preserves exact binary bytes");
            }
            var binaryOutput = zipInput.Artifacts.Single(artifact => artifact.ContentKind == "Binary");
            var damaged = zipInput with { Artifacts = zipInput.Artifacts.Select(artifact => artifact == binaryOutput
                ? artifact with { ContentBase64 = Convert.ToBase64String(new byte[] { 1 }) } : artifact).ToArray() };
            await Reject(() => { zipWriter.Create(damaged, "CuratedProject"); return Task.CompletedTask; }, "OUTPUT_INTEGRITY");
            WorkspaceCapacity.Validate(WorkspaceCapacity.MaximumOperations, WorkspaceCapacity.MaximumPlanBytes);
            Require(true, "hard operation and total-byte boundaries accepted");
            await Reject(() => { WorkspaceCapacity.Validate(WorkspaceCapacity.MaximumOperations + 1, 0); return Task.CompletedTask; }, "WORKSPACE_CAPACITY");
            await Reject(() => { WorkspaceCapacity.Validate(0, WorkspaceCapacity.MaximumPlanBytes + 1); return Task.CompletedTask; }, "WORKSPACE_CAPACITY");
            var oversizedWorkspace = workspaces.Register(new("Too large", Path.Combine(temporary, "oversized"), "New"));
            source.Count = WorkspaceCapacity.MaximumArtifacts + 1;
            await Reject(() => previews.PreviewAsync(request with { WorkspaceId = oversizedWorkspace.WorkspaceId }, default), "WORKSPACE_CAPACITY");
            Require(!Directory.Exists(oversizedWorkspace.RootPath), "oversized plan rejected before destination creation");
            source.Count = 0;
            await Reject(() => { snapshots.Write(oversizedWorkspace, new byte[WorkspaceSourceReader.MaximumFileBytes + 1]); return Task.CompletedTask; }, "SNAPSHOT_SIZE");
            await Reject(() => { backups.Prepare(oversizedWorkspace, Guid.NewGuid().ToString("N"), "oversized-file",
                [new("assets/large.txt", new byte[WorkspaceSourceReader.MaximumFileBytes + 1], null)]); return Task.CompletedTask; }, "BACKUP_SIZE");
            Require(!Directory.Exists(oversizedWorkspace.RootPath), "oversized individual snapshot and staged file rejected before state creation");
            var interrupted = workspaces.Register(new("Interrupted", Path.Combine(temporary, "interrupted"), "New"));
            workspaces.ReserveBootstrap(interrupted);
            var writes = Enumerable.Range(0, 125).Select(index => new WorkspaceWrite($"assets/item-{index}.txt", Encoding.UTF8.GetBytes("new"), null)).ToArray();
            var transaction = backups.Prepare(interrupted, Guid.NewGuid().ToString("N"), "interruption", writes);
            try { executor.Apply(interrupted, transaction, default, index => { if (index == 110) throw new IOException("injected"); }); }
            catch (IOException) { }
            Require(!Directory.Exists(Path.Combine(interrupted.RootPath, "assets")), "large interrupted bootstrap removes only empty created directories");
            workspaces.ValidateBootstrap(workspaces.Get(interrupted.WorkspaceId));
            Require(journals.Read(interrupted, transaction.TransactionId)!.State == "RolledBack", "large interrupted bootstrap remains recoverable and ready to retry");
            // Simulate abrupt process termination after a staged file was written but before commit.
            var crashed = workspaces.Register(new("Crash recovery", Path.Combine(temporary, "crashed"), "New"));
            workspaces.ReserveBootstrap(crashed);
            var crashJournal = backups.Prepare(crashed, Guid.NewGuid().ToString("N"), "crash", [new("assets/crash.txt", [1, 2], null)]);
            var crashPath = paths.Source(crashed, "assets/crash.txt");
            Directory.CreateDirectory(Path.GetDirectoryName(crashPath)!);
            File.WriteAllBytes(crashPath, [1, 2]);
            var restarted = new WorkspaceService(new WorkspaceStore(environment, configuration), paths, manifests);
            var restartedRollback = new WorkspaceRollbackService(restarted, locks, journals, backups, executor);
            await Reject(() => { restarted.ValidateBootstrap(restarted.Get(crashed.WorkspaceId)); return Task.CompletedTask; }, "WORKSPACE_NOT_EMPTY");
            Require(File.Exists(crashPath), "read-only bootstrap validation never mutates interrupted source");
            File.WriteAllBytes(crashPath, [3, 4]);
            await Reject(() => restartedRollback.RecoverPendingAsync(crashed.WorkspaceId, default), "RECOVERY_CONFLICT");
            Require(File.ReadAllBytes(crashPath).SequenceEqual(new byte[] { 3, 4 }), "restart recovery preserves developer changes");
            File.WriteAllBytes(crashPath, [1, 2]);
            var recovered = await restartedRollback.RecoverPendingAsync(crashed.WorkspaceId, default);
            Require(recovered.Mode == "New" && !File.Exists(crashPath) && journals.Read(crashed, crashJournal.TransactionId)!.State == "RolledBack",
                "explicit restart recovery restores New mode and journal state");
            restarted.ValidateBootstrap(recovered);
            // A corrupt backup must be found before restoring any other source file.
            var recoveryFiles = new[] { "assets/recover-a.txt", "assets/recover-b.txt" };
            foreach (var relative in recoveryFiles)
                File.WriteAllBytes(paths.Source(initialized, relative), [1]);
            var recoveryJournal = backups.Prepare(initialized, Guid.NewGuid().ToString("N"), "backup-integrity",
                recoveryFiles.Select(relative => new WorkspaceWrite(relative, [2], WorkspaceSourceReader.Hash([1]))).ToArray());
            executor.Apply(initialized, recoveryJournal, default);
            var corruptBackup = paths.State(initialized, $".codegen/history/{recoveryJournal.TransactionId}/{recoveryJournal.Operations[0].BackupName}");
            File.WriteAllBytes(corruptBackup, [3]);
            await Reject(() => { executor.Recover(initialized, recoveryJournal); return Task.CompletedTask; }, "BACKUP_CORRUPT");
            Require(recoveryFiles.All(relative => File.ReadAllBytes(paths.Source(initialized, relative)).SequenceEqual(new byte[] { 2 })),
                "corrupt backup detected before any recovery writes");
            File.WriteAllBytes(corruptBackup, [1]);
            executor.Recover(initialized, recoveryJournal);
            Require(recoveryFiles.All(relative => File.ReadAllBytes(paths.Source(initialized, relative)).SequenceEqual(new byte[] { 1 })),
                "recovery restores both files after backup repaired");
            var invalidJournal = recoveryJournal with { Operations = [recoveryJournal.Operations[0], recoveryJournal.Operations[0]] };
            journals.Write(initialized, invalidJournal);
            await Reject(() => { _ = journals.Read(initialized, invalidJournal.TransactionId); return Task.CompletedTask; }, "JOURNAL_CORRUPT");
            journals.Write(initialized, recoveryJournal with { State = "RolledBack" });
            Require(new ThreeWayComparisonService().Compare("a\nb\n", "a\r\nb\r\n", "a\r\nc\r\n").Status == "Update",
                "newline convention alone does not introduce a semantic merge conflict");
            await Reject(() => previews.PreviewAsync(request with { Generation = request.Generation with { Scope = "SkeletonAndModules" } }, default), "BOOTSTRAP_COMPLETE");
            var identityPath = paths.State(initialized, ".codegen/project.json");
            var identity = File.ReadAllText(identityPath);
            File.WriteAllText(identityPath, identity.Replace(initialized.EffectiveProjectId, Guid.NewGuid().ToString("N"), StringComparison.Ordinal));
            try
            {
                await Reject(() => { restarted.Get(initialized.WorkspaceId); return Task.CompletedTask; }, "PROJECT_IDENTITY");
            }
            finally { File.WriteAllText(identityPath, identity); }
            File.WriteAllText(identityPath, identity.Replace("ptsOffice.Api.csproj", "Wrong.csproj", StringComparison.Ordinal));
            try
            {
                await Reject(() => { restarted.Get(initialized.WorkspaceId); return Task.CompletedTask; }, "PROJECT_IDENTITY");
            }
            finally { File.WriteAllText(identityPath, identity); }
            var legacy = manifests.Read(initialized) with { Version = 1, WorkspaceId = initialized.EffectiveProjectId, ProjectId = null };
            manifests.Write(initialized, legacy);
            File.Delete(paths.State(initialized, ".codegen/project.json"));
            var copy = Path.Combine(temporary, "m02-rebound");
            foreach (var file in Directory.EnumerateFiles(initialized.RootPath, "*", SearchOption.AllDirectories))
            {
                var destination = Path.Combine(copy, Path.GetRelativePath(initialized.RootPath, file));
                Directory.CreateDirectory(Path.GetDirectoryName(destination)!); File.Copy(file, destination);
            }
            var rebound = workspaces.Register(new("M02 import", copy, "Existing"));
            Require(rebound.EffectiveProjectId == legacy.WorkspaceId && manifests.Read(rebound).Artifacts.Count == legacy.Artifacts.Count, "v1 manifest rebind preserves ownership without reset");
            var oldJournal = backups.Prepare(rebound, Guid.NewGuid().ToString("N"), "legacy", [new("assets/legacy.txt", [1, 2], null)]);
            var staged = oldJournal.Operations[0].StagedName!;
            File.Move(paths.State(rebound, $".codegen/history/{oldJournal.TransactionId}/{staged}"), paths.State(rebound, $".codegen/history/{oldJournal.TransactionId}/000-after.bin"));
            journals.Write(rebound, oldJournal with { Operations = [oldJournal.Operations[0] with { StagedName = "000-after.bin" }] });
            executor.RecoverPending(rebound);
            Require(journals.Read(rebound, oldJournal.TransactionId)!.State == "RolledBack", "M02 three-digit pending journal remains readable for recovery");
            var bounded = new WorkspacePreviewCache(new(Previews: 1));
            bounded.Add(retained);
            await Reject(() => { bounded.Add(retained with { View = retained.View with { PreviewId = Guid.NewGuid().ToString("N") } }); return Task.CompletedTask; }, "PREVIEW_LIMIT");
            var replacement = retained with { View = retained.View with { PreviewId = Guid.NewGuid().ToString("N") } };
            bounded.Add(replacement, retained.View.PreviewId);
            await Reject(() => { bounded.Add(retained, retained.View.PreviewId); return Task.CompletedTask; }, "STALE_PREVIEW");
            bounded.Release(replacement.View.PreviewId);
            bounded.Add(retained);
            var binaryBase64 = retained.RenderedResult!.Artifacts.Single(artifact => artifact.ContentKind == "Binary");
            var inflated = retained with
            {
                RenderedResult = retained.RenderedResult with
                {
                    Artifacts = [binaryBase64 with { ContentBase64 = new string('A', 100_000) }]
                }
            };
            var byteBounded = new WorkspacePreviewCache(new(PreviewBytes: 100_000));
            await Reject(() => { byteBounded.Add(inflated); return Task.CompletedTask; }, "PREVIEW_LIMIT");
            Console.WriteLine($"PASS M03 safety: {_checks} assertions; platform={System.Runtime.InteropServices.RuntimeInformation.OSDescription}.");
        }
        finally { Directory.Delete(temporary, true); }
    }

    private static async Task CheckPathsAsync(string temporary, WorkspacePathValidator paths)
    {
        var volume = Path.GetPathRoot(temporary)!;
        Require(WorkspacePathValidator.IsWithin(temporary, volume), "volume root contains descendant");
        Require(!WorkspacePathValidator.IsWithin(volume, volume), "volume root is not its own child");
        Require(!WorkspacePathValidator.IsWithin(temporary + "-sibling", temporary), "sibling prefix is not containment");
        await Reject(() => { paths.Root(temporary); return Task.CompletedTask; }, "WORKSPACE_ROOT_DENIED");
        var actual = Path.Combine(temporary, "CaseSensitiveName");
        Directory.CreateDirectory(actual);
        await Reject(() => { WorkspacePathValidator.CheckAncestors(Path.Combine(temporary, "casesensitivename")); return Task.CompletedTask; }, "PATH_CASE_COLLISION");
        var link = Path.Combine(temporary, "linked-directory");
        if (OperatingSystem.IsWindows())
        {
            Require(WorkspacePathValidator.IsWithin(@"C:\sample\file.txt", @"C:\"), "Windows drive root containment");
            Require(!WorkspacePathValidator.IsWithin(@"D:\sample\file.txt", @"C:\"), "Windows separate drive rejected");
            Require(WorkspacePathValidator.IsWithin(@"\\host\share\sample", @"\\host\share\"), "Windows UNC share containment");
            Require(!WorkspacePathValidator.IsWithin(@"\\host\share-other\sample", @"\\host\share\"), "Windows separate UNC share rejected");
            await Reject(() => { paths.Root(@"\\?\" + temporary); return Task.CompletedTask; }, "WORKSPACE_PATH");
            // A local junction exercises the reparse-point check without requiring symlink privilege.
            using var process = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = $"/d /c mklink /J \"{link}\" \"{actual}\"",
                UseShellExecute = false,
                CreateNoWindow = true
            }) ?? throw new Exception("Unable to create Windows junction test process.");
            await process.WaitForExitAsync();
            Require(process.ExitCode == 0, "Windows junction created for test");
        }
        else
        {
            Directory.CreateSymbolicLink(link, actual);
            Console.WriteLine("SKIP Windows-only drive/UNC/junction cases on this host.");
        }
        try
        {
            await Reject(() => { WorkspacePathValidator.CheckAncestors(Path.Combine(link, "file.txt")); return Task.CompletedTask; }, "PATH_LINK");
        }
        finally { Directory.Delete(link); }
    }

    private static WorkspaceApplyRequest Approve(WorkspaceChangeSet preview) => new(preview.WorkspaceId, preview.PreviewId, preview.Fingerprint,
        Guid.NewGuid().ToString("N"), preview.Changes.Select(change => change.ChangeId).ToArray(), []);

    private sealed class Source : IWorkspaceGenerationSource
    {
        public byte[] Asset { get; set; } = [0, 255, 1, 128];
        public int Count { get; set; }
        public Task<ProjectGenerationResult> RenderAsync(ProjectGenerationRequest request, PathOverrides overrides, CancellationToken ct)
        {
            var content = new Dictionary<string, byte[]>
            {
                ["client/package.json"] = Encoding.UTF8.GetBytes("{\"name\":\"safety\"}\n"),
                ["client/src/main.ts"] = Encoding.UTF8.GetBytes("export {};\n"),
                ["server/ptsOffice.Api/ptsOffice.Api.csproj"] = Encoding.UTF8.GetBytes("<Project Sdk=\"Microsoft.NET.Sdk\"/>\n"),
                ["server/ptsOffice.Api/Example.cs"] = Encoding.UTF8.GetBytes("namespace Sample; public record Example(int Id);\n"),
                ["README.md"] = Encoding.UTF8.GetBytes("# Example\n"),
                ["assets/logo.png"] = Asset
            };
            if (Count > 0) content = Enumerable.Range(0, Count).ToDictionary(index => $"assets/{index}.txt", _ => new byte[] { 10 });
            var plan = new List<PlannedArtifact>();
            var output = new List<RenderedArtifact>();
            foreach (var (path, bytes) in content)
            {
                var binary = ArtifactFilePolicy.Kind(path) == ArtifactContentKind.Binary;
                var descriptor = new ArtifactDescriptor("test." + GenerationPlanner.Fingerprint(path), "infrastructure", "Fixture", path, path, null, true, false);
                plan.Add(new(descriptor, "Generate", [], []));
                output.Add(new("Fixture", path, binary ? "" : Encoding.UTF8.GetString(bytes), "test", WorkspaceSourceReader.Hash(bytes), 0,
                    null, null, "test", [], binary ? "Binary" : "Text", binary ? Convert.ToBase64String(bytes) : null));
            }
            return Task.FromResult(new ProjectGenerationResult(new(GenerationPlanner.Fingerprint(output.Select(a => a.ContentHash)), plan, [], []), output));
        }
    }
    private sealed class Environment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "M03Safety";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
