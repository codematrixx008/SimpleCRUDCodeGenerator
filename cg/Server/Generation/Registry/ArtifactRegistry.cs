using CodeGenerator.Api.Generation.Models;
using System.Text.RegularExpressions;

namespace CodeGenerator.Api.Generation.Registry;

public sealed record ArtifactDescriptor(string ArtifactId, string ModuleId, string ArtifactType,
    string RelativePath, string OriginalRelativePath, string? TemplateKey, bool CanGenerate, bool BaselineBacked = true)
{
    [System.Text.Json.Serialization.JsonIgnore]
    public ArtifactContentKind ContentKind => ArtifactFilePolicy.Kind(RelativePath);
    [System.Text.Json.Serialization.JsonIgnore]
    public ArtifactLanguage Language => ArtifactFilePolicy.Language(RelativePath);
    [System.Text.Json.Serialization.JsonIgnore]
    public ArtifactArea Area => RelativePath.Contains('/') ? Enum.Parse<ArtifactArea>(RelativePath.Split('/')[0], true) : ArtifactArea.Root;
    [System.Text.Json.Serialization.JsonIgnore]
    public ArtifactOwnership Ownership => CanGenerate ? ArtifactOwnership.Generated : ArtifactOwnership.Authored;
}
public enum ArtifactArea { Root, Client, Server, Scripts, Database, Assets, Docs, Handoff }
public enum ArtifactOwnership { Generated, Authored }

public sealed class ArtifactRegistry
{
    private readonly Dictionary<string, ArtifactDescriptor> _entries = new(StringComparer.Ordinal);
    private readonly HashSet<string> _paths = new(StringComparer.OrdinalIgnoreCase);
    public IReadOnlyCollection<ArtifactDescriptor> Entries => _entries.Values;
    public void Add(ArtifactDescriptor item)
    {
        ValidatePath(item.RelativePath);
        ValidatePath(item.OriginalRelativePath);
        if ((ArtifactFilePolicy.IsHrmsCopyOnlyPath(item.RelativePath) || ArtifactFilePolicy.IsHrmsCopyOnlyPath(item.OriginalRelativePath)) &&
            (item.ArtifactType != "Skeleton" || !item.ArtifactId.StartsWith("skeleton.", StringComparison.Ordinal)))
            throw new GenerationException("OUTPUT_PATH", "Reviewed HRMS tooling paths are reserved for Base source copy.");
        if (_entries.ContainsKey(item.ArtifactId) || _paths.Any(path =>
            path.StartsWith(item.RelativePath + "/", StringComparison.OrdinalIgnoreCase) || item.RelativePath.StartsWith(path + "/", StringComparison.OrdinalIgnoreCase)) || !_paths.Add(item.RelativePath))
            throw new GenerationException("ARTIFACT_COLLISION", $"Duplicate artifact or path: {item.ArtifactId} / {item.RelativePath}.");
        _entries.Add(item.ArtifactId, item);
    }
    public ArtifactDescriptor Get(string id) => _entries.TryGetValue(id, out var result) ? result :
        throw new GenerationException("ARTIFACT_MISSING", $"Artifact {id} is not registered.");

    public static void ValidatePath(string path) => ArtifactFilePolicy.Validate(path);
}
