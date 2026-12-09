using CodeGenerator.Api.Generation.Discovery;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Compose and validate registrations for an explicit independent module pack.</summary>
internal static class SimpleModuleProjectRegistration
{
    public static void Add(ITemplateEngine engine, Dictionary<string, string> output, List<PlannedArtifact> planned,
        IEnumerable<(string Name, int Id, string TableName)> modules, string packKey, string clientRoot, IEnumerable<string> skeletonPaths)
    {
        var registryPath = clientRoot + "/gridIds.ts";
        var entries = modules.Select(m => char.ToLowerInvariant(m.Name[0]) + m.Name[1..] + "List: " + m.Id).ToArray();
        output.Add(registryPath, "export const APPLICATION_GRID_IDS = Object.freeze({ " + string.Join(", ", entries) + " });\n");
        planned.Add(new(new(packKey + ".gridIds", packKey, "GridIds", registryPath, registryPath, null, true, BaselineBacked: false), "Generate", [], []));
        var moduleList = modules.ToArray();
        const string reactRegistration = "client/src/app/generated/modules.ts";
        const string serverRegistration = "server/ptsOffice.Api/Generated/GeneratedModuleRegistration.cs";
        var clientImports = new List<string> { "import { Package } from 'lucide-react';" };
        var clientStatements = new List<string>();
        var clientActions = new List<string>();
        var clientDependencies = new List<string>();
        var serverImports = new List<string>();
        var serverStatements = new List<string>();
        foreach (var module in moduleList)
        {
            var lower = char.ToLowerInvariant(module.Name[0]) + module.Name[1..];
            var key = char.ToLowerInvariant(module.TableName[0]) + module.TableName[1..];
            var prefix = clientRoot + "/" + module.Name.ToLowerInvariant();
            var modulePath = prefix + "/module.ts";
            var popupPath = prefix + "/popups/" + module.Name + "SearchPopup.tsx";
            clientDependencies.AddRange([modulePath, popupPath]);
            clientImports.Add($"import {{ {lower}Module }} from '{TypeScriptImportResolver.Relative(reactRegistration, modulePath)}';");
            clientImports.Add($"import {{ {module.Name}SearchPopup }} from '{TypeScriptImportResolver.Relative(reactRegistration, popupPath)}';");
            clientStatements.Add($"  {{ key: '{key}', label: '{module.Name}', labelKey: '{module.Name}', icon: Package, module: {lower}Module }},");
            clientActions.Add($"  _registry.register('lookup.{lower}', {{ kind: 'lookup', title: '{module.Name}', component: {module.Name}SearchPopup, accepts: context => Object.keys(context).length === 0 }});");
            serverImports.Add("using ptsOffice.Api.Modules." + module.TableName + ";");
            serverStatements.Add($"        services.AddScoped<{module.Name}Repository>();");
            serverStatements.Add($"        services.AddScoped<I{module.Name}Queries>(provider => provider.GetRequiredService<{module.Name}Repository>());");
            serverStatements.Add($"        services.AddScoped<I{module.Name}WriteRepository>(provider => provider.GetRequiredService<{module.Name}Repository>());");
            serverStatements.Add($"        services.AddScoped<I{module.Name}Service, {module.Name}Service>();");
        }
        output.Add(reactRegistration, engine.Render("registration.react", new RegistrationTemplateModel(string.Join("\n", clientImports), string.Join("\n", clientStatements), string.Join("\n", clientActions)), CancellationToken.None));
        output.Add(serverRegistration, engine.Render("registration.csharp", new RegistrationTemplateModel(string.Join("\n", serverImports), string.Join("\n", serverStatements)), CancellationToken.None));
        if (CSharpSourceDiscovery.Inspect(serverRegistration, output[serverRegistration]).ParseErrors != 0)
            throw new GenerationException("CSHARP_SYNTAX", "Module registration syntax.");
        planned.Add(new(new(packKey + ".clientRegistration", packKey, "ReactRegistration", reactRegistration, reactRegistration, null, true, BaselineBacked: false), "Generate", [], [], FileDependencies: clientDependencies));
        planned.Add(new(new(packKey + ".serverRegistration", packKey, "CSharpRegistration", serverRegistration, serverRegistration, null, true, BaselineBacked: false), "Generate", [], [], FileDependencies: output.Keys.Where(p => p.StartsWith("server/ptsOffice.Api/Modules/", StringComparison.Ordinal)).ToArray()));
        var registry = new ArtifactRegistry();
        foreach (var artifact in planned) registry.Add(artifact.Artifact);
        var plan = new ProjectPlan(packKey, planned, [], []);
        DependencyGraph.ValidateCuratedFiles(plan, output.Keys.Concat(skeletonPaths));
        DependencyGraph.ValidateRenderedPlan(plan, plan, output.Keys);
    }
}
