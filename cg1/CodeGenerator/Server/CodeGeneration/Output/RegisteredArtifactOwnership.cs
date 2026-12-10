using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.CodeGeneration.Engine;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Render-time provenance only. It is not a manifest ownership claim or write approval.
// Canonical membership text provides value equality for deterministic GeneratedFile comparisons.
public sealed record RegisteredArtifactOwnership
{
    public string Kind { get; }
    public int OwnerId { get; }
    [System.Text.Json.Serialization.JsonIgnore]
    public string MembershipKey { get; }
    public int[] ContributorPageIds => MembershipKey.Split(',').Select(s => int.Parse(s, System.Globalization.CultureInfo.InvariantCulture)).ToArray();

    private RegisteredArtifactOwnership(string kind, int ownerId, string membershipKey)
    { Kind = kind; OwnerId = ownerId; MembershipKey = membershipKey; }

    public static RegisteredArtifactOwnership Create(string kind, int ownerId, IEnumerable<int> contributors)
    {
        var ids = contributors.Distinct().Order().ToArray();
        if (kind is not ("Module" or "Page" or "Component" or "LegacyPage") || ownerId <= 0 || ids.Length == 0 || ids.Any(id => id <= 0) ||
            (kind is "Page" or "LegacyPage") && (ids.Length != 1 || ids[0] != ownerId))
            throw new InvalidOperationException("MPM: invalid registered artifact ownership or membership.");
        return new(kind, ownerId, string.Join(",", ids.Select(id => id.ToString(System.Globalization.CultureInfo.InvariantCulture))));
    }

    public string ArtifactId(string templateId) => Kind switch
    {
        "Module" when TemplateCatalog.SharedCrud.Any(t => t.Id == templateId) => $"fresh.module.{OwnerId}.{templateId}",
        "Page" when TemplateCatalog.IsPageTemplate(templateId) => $"fresh.page.{OwnerId}.{templateId}",
        "LegacyPage" when TemplateCatalog.StandardCrud.Any(t => t.Id == templateId) => $"fresh.legacy.page.{OwnerId}.{templateId}",
        "Component" when templateId is "SG01" or "SG02" or "SG03" => $"fresh.component.{OwnerId}.{templateId}",
        _ => throw new InvalidOperationException("MPM: template and registered artifact ownership disagree.")
    };

    // Validate private source paths; this never grants target publication authority.
    internal void ValidateCandidate(GeneratedFile file)
    {
        _ = ArtifactId(file.TemplateId);
        if (file.OwnerDesignPageId != (Kind == "Module" ? (int?)null : OwnerId))
            throw new InvalidOperationException("MPM: registered and legacy owner projections disagree.");
        PrivateOutputWriter.ValidateRelativePath(file.RelativePath);

    }
}

// Pure candidate combination. A repeated Module or Page may only replay identical bytes,
// identity and complete membership. A shared Component can accumulate independent consumers.
// Conflicting candidates are never collapsed by physical filename or selected root.
internal static class RegisteredArtifactSet
{
    internal static GeneratedFile[] Merge(IEnumerable<GeneratedFile> candidates)
    {
        var byPath = new Dictionary<string, GeneratedFile>(StringComparer.OrdinalIgnoreCase);
        var byId = new Dictionary<string, string>(StringComparer.Ordinal);
        long totalBytes = 0;
        foreach (var file in candidates)
        {
            var owner = file.RegisteredOwnership ?? throw new InvalidOperationException("MPM: missing typed artifact ownership.");
            owner.ValidateCandidate(file);
            var id = owner.ArtifactId(file.TemplateId);
            if (byId.TryGetValue(id, out var existingPath) && existingPath != file.RelativePath)
                throw new InvalidOperationException("MPM: artifact identity mapped to multiple paths: " + id);
            if (byPath.TryGetValue(file.RelativePath, out var previous))
            {
                var priorOwner = previous.RegisteredOwnership!;
                if (previous.RelativePath != file.RelativePath || previous.TemplateId != file.TemplateId || previous.Content != file.Content ||
                    priorOwner.ArtifactId(previous.TemplateId) != id || (owner.Kind != "Component" && priorOwner != owner))
                    throw new InvalidOperationException("MPM: conflicting registered artifact: " + file.RelativePath);
                if (owner.Kind == "Component")
                    byPath[file.RelativePath] = previous with { RegisteredOwnership = RegisteredArtifactOwnership.Create("Component", owner.OwnerId, priorOwner.ContributorPageIds.Concat(owner.ContributorPageIds)) };
                continue;
            }
            var bytes = System.Text.Encoding.UTF8.GetByteCount(file.Content);
            if (bytes > PrivateOutputWriter.MaximumFileBytes || (totalBytes += bytes) > PrivateOutputWriter.MaximumPlanBytes || byPath.Count >= PrivateOutputWriter.MaximumArtifacts)
                throw new InvalidOperationException("MPM: registered candidate capacity exceeded.");
            byPath.Add(file.RelativePath, file);
            byId.Add(id, file.RelativePath);
        }
        return byPath.Values.OrderBy(f => f.RelativePath, StringComparer.Ordinal).ToArray();
    }
}
