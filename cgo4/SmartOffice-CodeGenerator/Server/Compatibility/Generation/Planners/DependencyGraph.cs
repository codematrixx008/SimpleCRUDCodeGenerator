using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;

namespace CodeGenerator.Api.Generation.Planners;

public static class DependencyGraph
{
    public static IReadOnlyList<string> Affected(string changed, IEnumerable<PlannedArtifact> plan, SymbolRegistry symbols)
    {
        var items = plan.ToArray();
        var found = new HashSet<string>(StringComparer.Ordinal) { changed };
        bool added;
        do
        {
            added = false;
            foreach (var item in items)
                if (item.RequiredSymbols.Any(r => symbols.Get(r.SymbolId).ArtifactId is { } id && found.Contains(id)))
                    added |= found.Add(item.Artifact.ArtifactId);
        } while (added);
        found.Remove(changed);
        return found.OrderBy(x => x, StringComparer.Ordinal).ToArray();
    }

    // Close only relocation-induced dependencies. Existing unchanged target artifacts are valid references.
    // Consumers outside the selected module scope stay reference-only and are reported by the planner.
    public static HashSet<string> CloseRelocations(ProjectPlan plan, IEnumerable<string> requested, IEnumerable<string> selectedModules)
    {
        var selected = requested.ToHashSet(StringComparer.Ordinal);
        var modules = selectedModules.ToHashSet(StringComparer.Ordinal);
        var artifacts = plan.Artifacts.ToDictionary(p => p.Artifact.ArtifactId, StringComparer.Ordinal);
        var byOriginal = plan.Artifacts.ToDictionary(p => p.Artifact.OriginalRelativePath, StringComparer.Ordinal);
        var symbols = plan.Symbols.ToDictionary(s => s.SymbolId, StringComparer.Ordinal);
        bool Add(PlannedArtifact item) => item.Artifact.CanGenerate && modules.Contains(item.Artifact.ModuleId) && selected.Add(item.Artifact.ArtifactId);
        bool changed;
        do
        {
            changed = false;
            foreach (var id in selected.ToArray())
            {
                var item = artifacts[id];
                foreach (var reference in item.RequiredSymbols)
                    if (symbols[reference.SymbolId].ArtifactId is { } target && artifacts.TryGetValue(target, out var dependency) &&
                        dependency.Artifact.RelativePath != dependency.Artifact.OriginalRelativePath) changed |= Add(dependency);
                if (item.Artifact.RelativePath != item.Artifact.OriginalRelativePath)
                    foreach (var path in item.BaselineConsumers ?? [])
                        if (byOriginal.TryGetValue(path, out var consumer)) changed |= Add(consumer);
            }
        } while (changed);
        return selected;
    }

    // A curated export cannot rely on a missing authored source file in the full baseline.
    // File dependencies are inclusion edges, not compilation order (C# files may be mutually dependent).
    public static void ValidateCuratedFiles(ProjectPlan plan, IEnumerable<string> outputPaths)
    {
        var files = outputPaths.ToHashSet(StringComparer.Ordinal);
        var artifacts = plan.Artifacts.ToDictionary(a => a.Artifact.ArtifactId, StringComparer.Ordinal);
        var symbols = plan.Symbols.ToDictionary(s => s.SymbolId, StringComparer.Ordinal);
        foreach (var artifact in plan.Artifacts.Where(item => item.Action == "Generate"))
        {
            if (!files.Contains(artifact.Artifact.RelativePath))
                throw new GenerationException("CURATED_DEPENDENCY", "Missing generated file: " + artifact.Artifact.RelativePath);
            foreach (var reference in artifact.RequiredSymbols)
            {
                if (!symbols.TryGetValue(reference.SymbolId, out var symbol))
                    throw new GenerationException("CURATED_DEPENDENCY", "Missing required symbol: " + reference.SymbolId);
                if (symbol.ArtifactId is not { } id) continue; // External package dependency.
                if (!artifacts.TryGetValue(id, out var target))
                    throw new GenerationException("CURATED_DEPENDENCY", "Missing symbol artifact: " + id);
                var path = target.Artifact.RelativePath;
                if (Path.GetExtension(path).Length == 0) path += "/index.ts";
                if (!files.Contains(path))
                    throw new GenerationException("CURATED_DEPENDENCY", "Missing symbol source: " + path);
            }
            foreach (var dependency in artifact.FileDependencies ?? [])
                if (!files.Contains(dependency))
                    throw new GenerationException("CURATED_DEPENDENCY", "Missing required file: " + dependency);
        }
    }

    // The renderer must not add, omit or relocate a file beyond the validated plan.
    public static void ValidateRenderedPlan(ProjectPlan expected, ProjectPlan actual, IEnumerable<string>? renderedPaths = null)
    {
        var before = expected.Artifacts.Where(a => a.Action == "Generate").ToDictionary(a => a.Artifact.ArtifactId, StringComparer.Ordinal);
        var after = actual.Artifacts.Where(a => a.Action == "Generate").ToDictionary(a => a.Artifact.ArtifactId, StringComparer.Ordinal);
        if (before.Count != after.Count || before.Any(pair => !after.TryGetValue(pair.Key, out var rendered) ||
            pair.Value.Artifact.RelativePath != rendered.Artifact.RelativePath ||
            !(pair.Value.FileDependencies ?? []).ToHashSet(StringComparer.Ordinal).SetEquals(rendered.FileDependencies ?? [])))
            throw new GenerationException("PLAN_RENDER_MISMATCH", "Rendered artifact paths or file dependencies differ from the validated plan.");
        if (renderedPaths is not null)
        {
            var paths = renderedPaths.ToArray();
            if (paths.Length != before.Count || !paths.ToHashSet(StringComparer.Ordinal).SetEquals(before.Values.Select(a => a.Artifact.RelativePath)))
                throw new GenerationException("PLAN_RENDER_MISMATCH", "Rendered file inventory differs from the validated plan.");
        }
    }

    public static void ValidateRuntimeCycles(IEnumerable<PlannedArtifact> plan, SymbolRegistry symbols)
    {
        var items = plan.ToDictionary(p => p.Artifact.ArtifactId);
        var visiting = new HashSet<string>();
        var visited = new HashSet<string>();
        void Visit(string id)
        {
            if (visited.Contains(id)) return;
            if (!visiting.Add(id)) throw new GenerationException("RUNTIME_CYCLE", $"Runtime dependency cycle at {id}.");
            foreach (var reference in items[id].RequiredSymbols.Where(r => !r.TypeOnly))
                if (symbols.Get(reference.SymbolId).ArtifactId is { } next && next != id && items.ContainsKey(next)) Visit(next);
            visiting.Remove(id);
            visited.Add(id);
        }
        foreach (var id in items.Keys) Visit(id);
    }
}
