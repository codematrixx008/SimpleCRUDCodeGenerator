using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Targets;

namespace CodeGenerator.Api.Generation.Contracts;

public sealed record ReviewedModuleArtifact(string ModuleId, string ArtifactType, string ArtifactId,
    string RelativePath, string TemplateKey, string BaselineHash, Dictionary<string, string> Imports, bool Server);
public sealed record ReviewedArtifactPack(int Version, ReviewedModuleArtifact[] Artifacts);

public sealed class ReviewedArtifactCatalog(IHostEnvironment environment, ReactListTargetProvider? registrations = null)
{
    private readonly string _path = Path.Combine(environment.ContentRootPath, "Templates/SmartOffice/Configuration/module-artifacts.json");
    public static readonly string[] StandardReactTypes = ["Ids", "ListHook", "DetailHook", "Api", "Provider", "Queries", "Service", "Route", "Module"];

    public static ReviewedArtifactPack StandardReact(ResolvedModuleContract contract)
    {
        var target = contract.Registration;
        var module = target.ModuleKey;
        var name = target.ModuleName;
        var lower = char.ToLowerInvariant(name[0]) + name[1..];
        var root = $"client/src/modules/{module}/";
        const string framework = "client/src/framework/";
        const string gridIds = "client/packages/grid-query-core/src/application-grid-ids.mjs";
        var model = root + $"model/{name}Model.ts";
        var schema = root + $"config/{lower}.schema.ts";
        var ids = root + "ids.ts";
        var queries = root + $"data/{lower}.queries.ts";
        var api = root + $"data/{lower}.api.ts";
        var provider = root + $"data/{lower}.provider.ts";
        var service = root + $"data/{lower}.service.ts";
        var route = root + $"data/{lower}.route.ts";
        ReviewedModuleArtifact Entry(string type, string path, params string[] imports)
        {
            ArtifactRegistry.ValidatePath(path);
            foreach (var import in imports) ArtifactRegistry.ValidatePath(import);
            return new(module, type, module + "." + type, path, "standard.react." + type, "",
                imports.Select((value, index) => (Key: "i" + index, Value: value)).ToDictionary(x => x.Key, x => x.Value), false);
        }
        return new(1, [
            Entry("Ids", ids),
            Entry("ListHook", root + $"hooks/use{name}ListPage.ts", framework + "pageFramework/grid/useAppPageGrid.ts", framework + "runtime/applicationUi.ts", ids, queries, framework + "feedback/appConfirmation.tsx", framework + "data/api/apiFailure.ts"),
            Entry("DetailHook", root + $"hooks/use{name}DetailPage.ts", framework + "data/api/apiFailure.ts", framework + "data/api/crudSaveFailure.ts", framework + "runtime/applicationUi.ts", ids, schema, model, queries, framework + "feedback/useOperationFeedback.ts"),
            Entry("Api", api, framework + "data/api/crudApi.ts", model, provider),
            Entry("Provider", provider, framework + "data/api/crudApi.ts", model),
            Entry("Queries", queries, framework + "data/api/crudSaveFailure.ts", gridIds, framework + "data/api/appApi.ts", service, model),
            Entry("Service", service, api, provider),
            Entry("Route", route, queries, framework + "registry/moduleTypes.ts"),
            Entry("Module", root + "module.ts", gridIds, framework + "registry/moduleTypes.ts", ids, route, root + $"pages/{name}List.tsx", root + $"pages/{name}Detail.tsx")
        ]);
    }

    public static readonly string[] StandardBackendTypes = ["Controller", "CSharpModels", "Requests", "RepositoryInterface", "Repository", "ServiceInterface", "CSharpService", "WriteRules", "HttpRequestReader"];

    public static ReviewedArtifactPack StandardModule(ResolvedModuleContract contract)
    {
        var target = contract.Registration;
        var name = target.ModuleName;
        var root = $"server/ptsOffice.Api/Modules/{target.ServerModuleNamespace}/";
        ReviewedModuleArtifact Entry(string type, string path)
        {
            ArtifactRegistry.ValidatePath(root + path);
            return new(target.ModuleKey, type, target.ModuleKey + "." + type, root + path,
                "standard.csharp." + type, "", new Dictionary<string, string>(), true);
        }
        return new(1, [.. StandardReact(contract).Artifacts,
            Entry("Controller", $"Controllers/{target.ServerModuleNamespace}Controller.cs"),
            Entry("CSharpModels", $"Models/{name}Models.cs"),
            Entry("Requests", $"Models/Requests/{name}Requests.cs"),
            Entry("RepositoryInterface", $"Data/I{name}Repository.cs"),
            Entry("Repository", $"Data/{name}Repository.cs"),
            Entry("ServiceInterface", $"Services/I{name}Service.cs"),
            Entry("CSharpService", $"Services/{name}Service.cs"),
            Entry("WriteRules", $"Services/{name}WriteRules.cs"),
            Entry("HttpRequestReader", $"Infrastructure/{name}HttpRequestReader.cs")]);
    }

    public ReviewedArtifactPack Read()
    {
        var pack = JsonSerializer.Deserialize<ReviewedArtifactPack>(File.ReadAllText(_path), new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new GenerationException("MODULE_ARTIFACT_PACK", "Reviewed module artifact catalog missing.");
        if (pack.Version != 1 || pack.Artifacts.Select(a => a.ArtifactId).Distinct().Count() != pack.Artifacts.Length ||
            pack.Artifacts.Select(a => a.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != pack.Artifacts.Length)
            throw new GenerationException("MODULE_ARTIFACT_PACK", "Invalid reviewed artifact identities.");
        var registered = (registrations ?? new ReactListTargetProvider(environment)).All.Select(t => t.ModuleKey).ToHashSet(StringComparer.Ordinal);
        foreach (var entry in pack.Artifacts)
        {
            ArtifactRegistry.ValidatePath(entry.RelativePath);
            if (!registered.Contains(entry.ModuleId) || entry.ArtifactId != entry.ModuleId + "." + entry.ArtifactType)
                throw new GenerationException("MODULE_SCOPE", "Unreviewed production module artifact.");
        }
        return pack;
    }
}
