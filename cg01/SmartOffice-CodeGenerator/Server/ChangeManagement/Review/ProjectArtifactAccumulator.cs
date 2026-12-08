using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

// One canonical candidate per physical path and artifact identity. Shared overlays are
// composed by the existing registration composer, not by last-writer-wins deduplication.
internal sealed class ProjectArtifactAccumulator(bool outputOnly = false)
{
    private readonly Dictionary<string, GeneratedFile> files = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, string> identities = new(StringComparer.Ordinal);
    private readonly Dictionary<string, SortedSet<int>> contributors = new(StringComparer.OrdinalIgnoreCase);

    private long totalBytes;

    public void Add(GeneratedFile file, int rootPageId, bool sharedOverlay = false, bool changedContribution = true)
    {
        if (!(outputOnly ? FreshWorkspacePolicy.AllowsOutputSource(file.RelativePath) : FreshWorkspacePolicy.AllowsSource(file.RelativePath)))
            throw new WorkspaceException("FRESH_PATH", "Project candidate outside generation policy: " + file.RelativePath);
        var outputBundle = outputOnly && FreshWorkspacePolicy.IsOutputBundle(file.RelativePath);
        if (outputBundle && (file.OwnerDesignPageId is not null || file.TemplateId != (file.RelativePath switch
            { "integration/registrations.json" => "GOW01", "README.md" => "GOW02", "GenerationManifest.json" => "GOW03", _ => "" })))
            throw new WorkspaceException("FRESH_ID", "Invalid output descriptor identity.");
        if (!outputBundle && !FreshWorkspacePolicy.IsShared(file.RelativePath) && !FreshWorkspacePolicy.IsSql(file.RelativePath) && file.OwnerDesignPageId is null)
            file = file with { OwnerDesignPageId = rootPageId };
        var id = outputBundle ? FreshWorkspacePolicy.OutputArtifactId(file.RelativePath) : FreshWorkspacePolicy.ArtifactId(rootPageId, file.TemplateId, file.RelativePath, file.OwnerDesignPageId);
        if (identities.TryGetValue(id, out var priorPath) && priorPath != file.RelativePath)
            throw new WorkspaceException("PROJECT_ARTIFACT_ID", "Same artifact identity maps to different paths: " + id);
        if (files.TryGetValue(file.RelativePath, out var prior))
        {
            if (prior.RelativePath != file.RelativePath || prior.TemplateId != file.TemplateId || prior.OwnerDesignPageId != file.OwnerDesignPageId ||
                prior.Content != file.Content && !(sharedOverlay && FreshWorkspacePolicy.IsShared(file.RelativePath)))
                throw new WorkspaceException("PROJECT_ARTIFACT_COLLISION", "Conflicting candidate identity or bytes: " + file.RelativePath);
        }
        var bytes = System.Text.Encoding.UTF8.GetByteCount(file.Content);
        if (bytes > WorkspaceSourceReader.MaximumFileBytes)
            throw new WorkspaceException("SOURCE_SIZE", "Project artifact exceeds file capacity: " + file.RelativePath);
        totalBytes += bytes - (prior is null ? 0 : System.Text.Encoding.UTF8.GetByteCount(prior.Content));
        if (totalBytes > WorkspaceCapacity.MaximumPlanBytes)
            throw new WorkspaceException("WORKSPACE_CAPACITY", "Project generation byte capacity reached.");
        identities[id] = file.RelativePath;
        files[file.RelativePath] = file;
        if (!contributors.TryGetValue(file.RelativePath, out var owners)) contributors.Add(file.RelativePath, owners = new());
        if (changedContribution) owners.Add(rootPageId);
        if (file.OwnerDesignPageId is int owner) owners.Add(owner);
        if (files.Count > WorkspaceCapacity.MaximumArtifacts) throw new WorkspaceException("WORKSPACE_CAPACITY", "Project generation artifact capacity reached.");
    }

    public string ArtifactId(GeneratedFile file) => outputOnly && FreshWorkspacePolicy.IsOutputBundle(file.RelativePath)
        ? FreshWorkspacePolicy.OutputArtifactId(file.RelativePath)
        : FreshWorkspacePolicy.ArtifactId(Contributors(file.RelativePath).First(), file.TemplateId, file.RelativePath, file.OwnerDesignPageId);

    public GeneratedFile[] Files() => files.Values.OrderBy(f => f.RelativePath, StringComparer.Ordinal).ToArray();
    public int[] Contributors(string path) => contributors.TryGetValue(path, out var ids) ? ids.ToArray() : [];
}
