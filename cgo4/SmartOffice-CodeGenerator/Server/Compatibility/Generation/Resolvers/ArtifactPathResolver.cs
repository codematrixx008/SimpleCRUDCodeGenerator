using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;

namespace CodeGenerator.Api.Generation.Resolvers;

public static class ArtifactPathResolver
{
    public static (string Relative, string Original) Resolve(string module, string name, string lower, string type,
        bool isGenerated, PathConventions conventions, PathOverrides overrides)
    {
        var id = GenerationPlanner.Id(module, type);
        var original = "client/src/modules/" + module + "/" + DefaultPath(type, name, lower);
        // Baseline paths are immutable reference identities, not destination conventions.
        var moduleRoot = isGenerated && overrides.Modules.TryGetValue(module, out var moved) ? moved : conventions.ModulesRoot + "/" + module;
        var relative = original;
        if (isGenerated)
        {
            if (!conventions.Paths.TryGetValue(type, out var pattern)) throw new GenerationException("PATH_CONVENTION", $"Missing path convention for {type}.");
            relative = moduleRoot + "/" + pattern.Replace("{Name}", name).Replace("{name}", lower);
        }
        if (overrides.Artifacts.TryGetValue(id, out var relocated))
        {
            if (!isGenerated) throw new GenerationException("REFERENCE_RELOCATION", $"Authored file {id} is not generator-owned.");
            relative = relocated;
        }
        ArtifactRegistry.ValidatePath(relative);
        if (!relative.StartsWith("client/src/", StringComparison.Ordinal) || !relative.EndsWith(Path.GetExtension(original), StringComparison.Ordinal))
            throw new GenerationException("OUTPUT_EXTENSION", $"Invalid destination root or extension for {id}.");
        return (relative, original);
    }

    private static string DefaultPath(string type, string name, string lower) => type switch {
        "TypeScriptModel" => $"model/{name}Model.ts", "FormSchema" => $"config/{lower}.schema.ts", "FormTsx" => $"form/{name}DetailForm.tsx",
        "ReactList" => $"pages/{name}List.tsx", "ReactDetail" => $"pages/{name}Detail.tsx", "ListHook" => $"hooks/use{name}ListPage.ts", "DetailHook" => $"hooks/use{name}DetailPage.ts",
        "Ids" => "ids.ts", "Api" => $"data/{lower}.api.ts", "Provider" => $"data/{lower}.provider.ts",
        "Queries" => $"data/{lower}.queries.ts", "Service" => $"data/{lower}.service.ts", "Route" => $"data/{lower}.route.ts", "Lookup" => $"data/{lower}Lookup.api.ts", "Module" => "module.ts", _ => throw new GenerationException("ARTIFACT_TYPE", type) };
}
