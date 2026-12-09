using System.Text.Json;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Projects;

/// <summary>Immutable owner-supplied AC01 reference. Accepted compositions stay separate.</summary>
internal static class Ac01Baseline
{
    internal const string Contract = "SmartOffice-HRMS-AC01-20261202";
    internal const string PackDirectory = "HRMS-AC01";
    internal const string ReferenceHash = "9b6135464e248d295a12469ef063f735448d8351f7836a789c24994f45cc8816";
    internal const string ManifestHash = "320c745b969fb758a0a668265abb5e821ec9a0cdd97baf78343519c315978e5b";
    internal sealed record Entry(string RelativePath, string Category, string Operation, string Sha256, int SizeBytes, bool GeneratorWriteAllowed);
    private sealed record Inventory(int Version, string TargetContract, string ReferenceSha256, Entry[] Files);

    internal static string SourceRoot(string contentRoot) => Path.Combine(contentRoot, "Templates/SmartOffice/Skeleton", PackDirectory, "files");

    internal static Entry[] Verify(string contentRoot, CancellationToken ct)
    {
        var source = SourceRoot(contentRoot);
        var path = Path.Combine(Path.GetDirectoryName(source)!, "manifest.json");
        WorkspacePathValidator.CheckAncestors(path);
        HistoricalResourceGuard.RequireFile(path, "AC01 source pack");
        var bytes = File.ReadAllBytes(path);
        if (WorkspaceSourceReader.Hash(bytes) != ManifestHash) throw Changed("manifest");
        var manifest = JsonSerializer.Deserialize<Inventory>(bytes, WorkspaceStore.Json);
        if (manifest is null || manifest.Version != 1 || manifest.TargetContract != Contract || manifest.ReferenceSha256 != ReferenceHash ||
            manifest.Files.Length != 1786 || manifest.Files.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != 1786)
            throw Changed("inventory");
        foreach (var file in manifest.Files)
        {
            ct.ThrowIfCancellationRequested();
            ArtifactFilePolicy.Validate(file.RelativePath);
            if (file.GeneratorWriteAllowed || file.SizeBytes is < 0 or > WorkspaceSourceReader.MaximumFileBytes ||
                !WorkspaceManifestStore.ValidHash(file.Sha256) ||
                !(file.Category == "StaticFramework" && file.Operation == "DirectCopy" || file.Category == "StaticModules" && file.Operation == "CopySource"))
                throw Changed(file.RelativePath);
            path = WorkspacePathValidator.ResolveCandidate(source, file.RelativePath);
            WorkspacePathValidator.CheckAncestors(path);
            HistoricalResourceGuard.RequireFile(path, "AC01 source pack file: " + file.RelativePath);
            bytes = File.ReadAllBytes(path);
            if (bytes.Length != file.SizeBytes || WorkspaceSourceReader.Hash(bytes) != file.Sha256) throw Changed(file.RelativePath);
        }
        using var sql = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(source, "database/Utilities/DatabaseManifest.json")));
        var objects = sql.RootElement.GetProperty("objects").EnumerateArray().ToArray();
        if (objects.Length != 141 || objects.Count(o => o.GetProperty("scope").GetString() == "Base") != 97) throw Changed("SQL inventory");
        foreach (var item in objects.Where(o => o.GetProperty("scope").GetString() == "Base"))
        {
            var relative = "database/" + item.GetProperty("file").GetString();
            var file = manifest.Files.SingleOrDefault(f => f.RelativePath == relative);
            if (file is null || file.Sha256 != item.GetProperty("sha256").GetString()) throw Changed(relative);
        }
        return manifest.Files;
    }

    private static WorkspaceException Changed(string path) => new("AC01_BASELINE_CHANGED", "AC01 trusted source differs: " + path);
}
