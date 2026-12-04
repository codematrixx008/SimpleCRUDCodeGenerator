using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class Dec01DepartmentIntegrationChecks
{
    public static void Run(string root, bool includeBackupChecks = false)
    {
        // Run both native render fixtures first. Read only their exact allowlisted outputs.
        Dec01DepartmentReactChecks.Run(root);
        Dec01DepartmentBackendChecks.Run(root);
        var baseline = new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName));
        var skeleton = new ProjectSkeletonProvider(new TestEnvironment(Path.Combine(root, "Server")));
        var baseProject = skeleton.PlanHrms("SmartOffice-HRMS-Review", default);
        const string revision = "native-fixture";
        RenderedArtifact[] ReadLayer(string folder, Func<string, bool> allowed)
        {
            var directory = Path.Combine(root, "generated", folder);
            return Directory.EnumerateFiles(directory, "*", SearchOption.AllDirectories)
                .Select(path => (Path: path, Relative: Path.GetRelativePath(directory, path).Replace('\\', '/')))
                .Where(file => allowed(file.Relative)).Select(file =>
                {
                    var content = File.ReadAllText(file.Path);
                    var original = baseline.ReadDec01DepartmentPreview(file.Relative);
                    return new RenderedArtifact("NativeFixture", file.Relative, content, "fixture", Hash(Encoding.UTF8.GetBytes(content)), 0,
                        original.Content, original.Hash, revision, []);
                }).ToArray();
        }
        var react = ReadLayer("dec01-react-native", Dec01DepartmentReactReview.AllowsPath);
        var backend = ReadLayer("dec01-backend-native", Dec01DepartmentBackendReview.AllowsPath);
        var review = Dec01DepartmentIntegrationReview.Build(baseProject, react, backend, baseline, revision);
        Require(review.Artifacts.Count == 29, "29 exact changes");
        Require(review.Artifacts.Count(a => a.ArtifactType == "SharedRegistrationReview") == 3, "Three pinned registrations");
        Require(review.Artifacts.Count(a => a.ArtifactType == "ProtectedSourceCopy") == 1, "Protected management popup");
        Reject(() => Dec01DepartmentIntegrationReview.Build(baseProject, react.Skip(1).ToArray(), backend, baseline, revision), "DEC01_INTEGRATION_SCOPE");
        Reject(() => Dec01DepartmentIntegrationReview.Build(baseProject, react.Select((a, i) => i == 0 ? a with { Content = a.Content + "// tampered" } : a).ToArray(), backend, baseline, revision), "DEC01_INTEGRATION_SCOPE");
        Reject(() => Dec01DepartmentIntegrationReview.CreateFreshZip(baseProject, review, "stale", default), "STALE_PLAN");
        Reject(() => baseline.ReadDec01DepartmentIntegrationSource("database/Tables/011_Department.sql"), "BASELINE_FILE");
        Require(review.Fingerprint == Dec01DepartmentIntegrationReview.Build(baseProject, react.Reverse().ToArray(), backend.Reverse().ToArray(), baseline, revision).Fingerprint, "Deterministic ordering");
        var bytes = Dec01DepartmentIntegrationReview.CreateFreshZip(baseProject, review, review.Fingerprint, default);
        using var zip = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read);
        Require(zip.Entries.Count == 1734, "Complete source and review manifest");
        var changes = review.Artifacts.ToDictionary(a => a.RelativePath);
        foreach (var artifact in baseProject.Artifacts.Concat(review.Artifacts).GroupBy(a => a.RelativePath).Select(g => g.Last()))
        {
            using var entry = zip.GetEntry(artifact.RelativePath)!.Open();
            using var buffer = new MemoryStream();
            entry.CopyTo(buffer);
            Require(Hash(buffer.ToArray()) == artifact.ContentHash, "Exact exported bytes: " + artifact.RelativePath);
        }
        Require(!changes.Keys.Any(p => p.StartsWith("database/", StringComparison.Ordinal)), "No installed SQL changes");
        var workspace = new WorkspaceContext("review-fixture", 1, "HRMS", root, "Existing",
            WorkspaceTargetContract.HrmsBase, "DefaultConnection", new PathOverrides(new(), new()));
        var baseHashes = baseProject.Artifacts.ToDictionary(a => a.RelativePath, a => a.ContentHash);
        var clean = Dec01DepartmentWorkspaceReview.Inspect(workspace, review, review.Fingerprint,
            path => baseHashes.GetValueOrDefault(path), default);
        Require(clean.Entries.Count(e => e.Status == "GeneratedMissing") == 25, "Missing generated artifacts");
        Require(clean.Entries.Count(e => e.Status == "SharedBaseMatch") == 3, "Unchanged shared ancestors");
        Require(clean.Entries.Count(e => e.Status == "ProtectedMissing") == 1, "Missing protected source");
        var installed = review.Artifacts.ToDictionary(a => a.RelativePath, a => a.ContentHash);
        var matched = Dec01DepartmentWorkspaceReview.Inspect(workspace, review, review.Fingerprint,
            path => installed.GetValueOrDefault(path), default);
        Require(matched.Entries.All(e => e.Status == "AlreadyMatches"), "Exact installed output");
        var modified = Dec01DepartmentWorkspaceReview.Inspect(workspace, review, review.Fingerprint,
            _ => new string('a', 64), default);
        Require(modified.Entries.Count(e => e.Status == "UntrackedDifferent") == 25, "Never adopt untracked generated files");
        Require(modified.Entries.Count(e => e.Status == "SharedModified") == 3, "Shared conflict");
        Require(modified.Entries.Count(e => e.Status == "ProtectedModified") == 1, "Protected conflict");
        var absent = Dec01DepartmentWorkspaceReview.Inspect(workspace, review, review.Fingerprint, _ => null, default);
        Require(absent.Entries.Count(e => e.Status == "SharedMissing") == 3, "Missing shared file conflict");
        Reject(() => Dec01DepartmentWorkspaceReview.Inspect(workspace, review, "stale", _ => throw new Exception("Must not read stale input"), default), "STALE_PLAN");
        Reject(() => Dec01DepartmentWorkspaceReview.Inspect(workspace, review with { Artifacts = review.Artifacts.Skip(1).ToArray() }, review.Fingerprint, _ => throw new Exception("Must not read invalid input"), default), "DEC01_INTEGRATION_SCOPE");
        if (includeBackupChecks) DepartmentBackupChecks.RunAsync(root, baseProject, review).GetAwaiter().GetResult();
        Console.WriteLine("PASS native fixture integration export, source boundaries, byte integrity, deterministic fingerprint and stale/tamper rejection. No workspace Apply or live SQL.");
    }
    private static string Hash(byte[] data) => Convert.ToHexString(SHA256.HashData(data)).ToLowerInvariant();
    private static void Require(bool condition, string message) { if (!condition) throw new InvalidOperationException(message); }
    private static void Reject(Action action, string code)
    {
        try { action(); }
        catch (GenerationException ex) when (ex.Code == code) { return; }
        throw new InvalidOperationException("Expected diagnostic " + code);
    }
    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "Dec01DepartmentIntegrationChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
