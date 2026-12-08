using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.Projects;

// Creation baseline is immutable. Publication membership changes belong to the later journaled publication flow.
public sealed record GenerationOnlyBaseline(int Version, string WorkspaceId, string OutputRoot, string MetadataScope,
    string EmissionProfile, string MetadataFingerprint, SortedDictionary<int, string> Fingerprints, int[] PublishedPageIds);

public sealed class GenerationOnlyWorkspaceState(WorkspaceStore store)
{
    private string PathFor(WorkspaceContext workspace) => WorkspacePathValidator.ResolveCandidate(store.PrivateStateRoot(workspace.WorkspaceId), "baseline.json");

    public void Initialize(WorkspaceContext workspace, ProjectGenerationSnapshot snapshot)
    {
        var path = PathFor(workspace);
        if (File.Exists(path)) throw new WorkspaceException("WORKSPACE_STATE", "Output baseline already exists.", 409);
        var state = new GenerationOnlyBaseline(1, workspace.WorkspaceId, workspace.RootPath, workspace.MetadataScope,
            workspace.TargetContract, snapshot.MetadataFingerprint(), GenerationOnlyScope.Fingerprints(snapshot), []);
        var bytes = JsonSerializer.SerializeToUtf8Bytes(state, WorkspaceStore.Json);
        if (bytes.Length > WorkspaceCapacity.MaximumStateBytes) throw new WorkspaceException("STATE_CAPACITY", "Output baseline too large.");
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path)!);
        WorkspaceStore.AtomicBytes(path, bytes);
    }

    public GenerationOnlyBaseline Read(WorkspaceContext workspace)
    {
        var path = PathFor(workspace);
        if (!File.Exists(path) || new FileInfo(path).Length > WorkspaceCapacity.MaximumStateBytes)
            throw new WorkspaceException("WORKSPACE_STATE", "Output baseline is missing or invalid. Preserve the workspace and inspect its registration.", 409);
        try
        {
            var state = JsonSerializer.Deserialize<GenerationOnlyBaseline>(File.ReadAllBytes(path), WorkspaceStore.Json);
            static bool Hash(string? value) => value is { Length: 64 } && value.All(char.IsAsciiHexDigit);
            if (state is null || state.Version != 1 || state.WorkspaceId != workspace.WorkspaceId || state.OutputRoot != workspace.RootPath ||
                state.MetadataScope != workspace.MetadataScope || state.EmissionProfile != workspace.TargetContract || !Hash(state.MetadataFingerprint) ||
                state.Fingerprints is null || state.Fingerprints.Count > ProjectGenerationScope.MaximumDesigns || state.Fingerprints.Any(p => p.Key <= 0 || !Hash(p.Value)) ||
                state.PublishedPageIds is null || state.PublishedPageIds.Length > ProjectGenerationScope.MaximumDesigns || state.PublishedPageIds.Any(id => id <= 0))
                throw new WorkspaceException("WORKSPACE_STATE", "Output baseline identity or content is invalid.", 409);
            var membership = WorkspacePathValidator.ResolveCandidate(store.PrivateStateRoot(workspace.WorkspaceId), ".codegen/output-membership.json");
            if (!File.Exists(membership)) return state;
            if (new FileInfo(membership).Length > WorkspaceCapacity.MaximumStateBytes) throw new WorkspaceException("WORKSPACE_STATE", "Output membership too large.");
            var published = JsonSerializer.Deserialize<int[]>(File.ReadAllBytes(membership), WorkspaceStore.Json);
            if (published is null || published.Length > ProjectGenerationScope.MaximumDesigns || published.Any(id => id <= 0) || published.Distinct().Count() != published.Length)
                throw new WorkspaceException("WORKSPACE_STATE", "Invalid published membership.", 409);
            return state with { PublishedPageIds = published };

        }
        catch (JsonException) { throw new WorkspaceException("WORKSPACE_STATE", "Output baseline is corrupt.", 409); }
    }
}
