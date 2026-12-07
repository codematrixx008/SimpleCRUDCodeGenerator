using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Read-only independent module pack for the current HRMS Base. The local grid
/// constants are generated; shared menu/DI and database metadata are intentionally not changed.
/// The caller must verify actual persisted identities before a separate installation.</summary>
internal static class Dec01StandardModuleRegistration
{
    public static void Add(Dictionary<string, string> output, List<PlannedArtifact> planned,
        IReadOnlyList<SimpleModuleSpecification> modules, string packKey, string clientRoot,
        IEnumerable<string> skeletonPaths)
    {
        var gridPath = clientRoot + "/gridIds.ts";
        var entries = modules.Select(m => char.ToLowerInvariant(m.Name[0]) + m.Name[1..] + "List: " + m.GridId);
        output.Add(gridPath, "export const APPLICATION_GRID_IDS = Object.freeze({ " + string.Join(", ", entries) + " });\n");
        planned.Add(new(new(packKey + ".gridIds", packKey, "GridIds", gridPath, gridPath, null, true, BaselineBacked: false), "Generate", [], []));
        var registry = new ArtifactRegistry();
        foreach (var artifact in planned) registry.Add(artifact.Artifact);
        var existing = skeletonPaths.ToArray();
        if (output.Keys.Any(path => existing.Any(p => string.Equals(path, p, StringComparison.OrdinalIgnoreCase) ||
                p.StartsWith(path + "/", StringComparison.OrdinalIgnoreCase) || path.StartsWith(p + "/", StringComparison.OrdinalIgnoreCase))))
            throw new GenerationException("ARTIFACT_COLLISION", "The independent module would overwrite a Base or existing module file.");
        var plan = new ProjectPlan(packKey, planned, [], []);
        DependencyGraph.ValidateCuratedFiles(plan, output.Keys.Concat(existing));
        DependencyGraph.ValidateRenderedPlan(plan, plan, output.Keys);
    }
}
