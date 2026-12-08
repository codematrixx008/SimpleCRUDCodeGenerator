using CodeGenerator.Api.Generation.Discovery;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Reusable explicit master-data module pack; production registration remains independently reviewed.</summary>
public static class SimpleModulePackRenderer
{
    public static void AddEntity(ITemplateEngine engine, TypeScriptModelTargetContract model,
        TargetModuleContract schema, string tableName, int gridId, int pageId, string[] definitions,
        IReadOnlyList<(string FieldName, string ControlType)> fields, Dictionary<string, string> output,
        List<PlannedArtifact> planned, string gridRegistryPath, SimpleModuleReviewIdentity? reviewIdentity = null)
    {
        if (gridId is < 1001 or > 1999 || pageId < 1000 || pageId % 100 != 0 || model.TableId != schema.TableId || fields.Count == 0 ||
            fields.Any(f => f.ControlType is not ("TXT" or "DRP")) ||
            !fields.Select(f => f.FieldName).SequenceEqual(model.FormFields.Select(f => f.FieldName)))
            throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Invalid simple module profile.");
        var name = model.ModuleName;
        var lower = char.ToLowerInvariant(name[0]) + name[1..];
        var key = char.ToLowerInvariant(tableName[0]) + tableName[1..];
        var prefix = model.RelativePath[..model.RelativePath.LastIndexOf("/model/", StringComparison.Ordinal)];
        var gridIds = gridRegistryPath;
        var ids = prefix + "/ids.ts";
        var hookList = prefix + "/hooks/use" + name + "ListPage.ts";
        var hookDetail = prefix + "/hooks/use" + name + "DetailPage.ts";
        var provider = prefix + "/data/" + lower + ".provider.ts";
        var service = prefix + "/data/" + lower + ".service.ts";
        var api = prefix + "/data/" + lower + ".api.ts";
        var queries = prefix + "/data/" + lower + ".queries.ts";
        var route = prefix + "/data/" + lower + ".route.ts";
        var list = prefix + "/pages/" + name + "List.tsx";
        var detail = prefix + "/pages/" + name + "Detail.tsx";
        var form = prefix + "/form/" + name + "DetailForm.tsx";
        var ns = tableName;
        var registration = new ReactListTargetContract(model.TableId, pageId, reviewIdentity?.ListTabId ?? pageId + 1,
            reviewIdentity?.DetailTabId ?? pageId + 2, gridId, model.EntityFields.Single().ColumnId, name, key,
            lower + "List", name.ToUpperInvariant() + "_IDS", lower + "Detail", ns, list, ns, "Package",
            new(model.FormFields.Single(f => f.FieldName == "name").ColumnId, SimpleMasterData: true));
        const string framework = "client/src/framework/";
        string Relative(string from, string to) => TypeScriptImportResolver.Relative(from, to);
        var renderer = new ReviewedModuleRenderer(engine);
        var pending = new List<(PlannedArtifact Plan, Func<string> Render)>();
        void Add(string kind, string path, Func<string> render, string[] dependencies)
        {
            pending.Add((new(new(key + "." + kind, key, kind, path, path, null, true, BaselineBacked: false),
                "Generate", [], [], FileDependencies: dependencies), render));
        }
        string Render(string kind, string path, bool server, params string[] imports)
        {
            var map = imports.Select((destination, i) => (Key: "i" + i, Value: Relative(path, destination)))
                .ToDictionary(x => x.Key, x => x.Value, StringComparer.Ordinal);
            var current = model.HasRowVersion;
            var input = new ReviewedModuleTemplateModel(name, "ptsOffice.Api", map, new Dictionary<string, string>(),
                ns, registration, model, new(tableName, definitions), schema.AdaptersExport,
                ToolbarDefaultsImport: current && kind == "Module" ? Relative(path, framework + "pageFramework/toolbar/toolbarDefaults.ts") : null);
            var key = current && server && kind is ("SimpleModels" or "SimpleRequests" or "SimpleReader" or "SimpleRepository" or "QueryContract" or "TransactionalService" or "CrudController")
                ? "dec01.standard." + kind : "shared." + kind;
            var content = renderer.Render(key, input, CancellationToken.None, server);
            if (server && CSharpSourceDiscovery.Inspect(path, content).ParseErrors != 0)
                throw new GenerationException("CSHARP_SYNTAX", "Module syntax: " + path);
            if (content != renderer.Render(key, input, CancellationToken.None, server))
                throw new GenerationException("MODULE_RENDER", "Nondeterministic module output: " + path);
            return content;
        }
        void Client(string kind, string path, params string[] imports) => Add(kind, path, () => Render(kind, path, false, imports), imports);
        Client("Ids", ids);
        Client("Provider", provider, framework + "data/api/crudApi.ts", model.RelativePath);
        Client("Api", api, framework + "data/api/crudApi.ts", model.RelativePath, provider);
        Client("Service", service, api, provider);
        Client("Queries", queries, framework + "data/api/crudSaveFailure.ts", gridIds, framework + "data/api/appApi.ts", service, model.RelativePath);
        Client("Route", route, queries, framework + "registry/moduleTypes.ts");
        Client("ListHook", hookList, framework + "pageFramework/grid/useAppPageGrid.ts", framework + "runtime/applicationUi.ts", ids, queries, framework + "feedback/appConfirmation.tsx");
        Client("DetailHook", hookDetail, framework + "data/api/apiFailure.ts", framework + "data/api/crudSaveFailure.ts", framework + "runtime/applicationUi.ts", ids, schema.RelativePath, model.RelativePath, queries);
        Client("Module", prefix + "/module.ts", model.HasRowVersion
            ? [gridIds, framework + "registry/moduleTypes.ts", ids, route, list, detail, framework + "pageFramework/toolbar/toolbarDefaults.ts"]
            : [gridIds, framework + "registry/moduleTypes.ts", ids, route, list, detail]);
        if (!model.HasRowVersion)
        {
            Client("SimpleLookup", prefix + "/data/" + lower + "Lookup.api.ts", gridIds, framework + "gridById/gridQuery.provider.ts", service);
            Client("SimpleLookupPopup", prefix + "/popups/" + name + "SearchPopup.tsx", framework + "dropdowns/actions/GridLookupPopup.tsx", framework + "dropdowns/actions/OptionActionHost.tsx", gridIds);
        }

        ResolvedImport Import(string from, string to, string symbol, bool typeOnly = false) => new(Relative(from, to), symbol, typeOnly, false);
        var listImports = new ResolvedImport[] { new("my-bs-controls/enterprise-grid", "BsDataGrid", false, false),
            Import(list, gridIds, "APPLICATION_GRID_IDS"), Import(list, framework + "search/topNav/index.ts", "useListSearchBridge"),
            Import(list, ids, registration.IdsExport), Import(list, hookList, "use" + name + "ListPage") };
        Add("ReactList", list, () => new ReactListRenderer(engine).Render(new(registration, registration.GridId, fields.Count + 1, listImports)),
            [gridIds, framework + "search/topNav/index.ts", ids, hookList]);
        var controls = fields.Select((f, i) => new FormControlPlacement(f.FieldName,
            f.ControlType == "TXT" ? "BsInputControl" : "SchemaEntityDropdown", new(i + 1, 1, 1, 12))).ToArray();
        var formTarget = new FormTsxTargetContract(schema.SchemaExport, form, name + "DetailForm", lower + "-detail", name, name, reviewIdentity?.SectionId ?? model.TableId, reviewIdentity?.SectionLayoutId ?? model.TableId);
        var section = new FormSectionPlacement(reviewIdentity?.SectionId ?? model.TableId, reviewIdentity?.SectionLayoutId ?? model.TableId, lower + "-detail", name, name, false, false, true, true, 12, new(1, 1, 1, 12), controls);
        var formImports = new List<ResolvedImport>
        {
            Import(form, schema.RelativePath, schema.SchemaExport),
            new("my-bs-controls", "BsFieldScope", false, false),
            new("my-bs-controls", "BsSectionForm", false, false),
            new("my-bs-controls", "BsPageColumns", false, false),
            new("my-bs-controls", "BsPageColumn", false, false),
            new("my-bs-controls", "useBsMessages", false, false)
        };
        if (fields.Any(f => f.ControlType == "TXT")) formImports.Add(new("my-bs-controls", "BsInputControl", false, false));
        var formDependencies = new List<string> { schema.RelativePath };
        if (fields.Any(f => f.ControlType != "TXT"))
        {
            var dropdownPath = framework + "dropdowns/options/SchemaOptionControls.tsx";
            formImports.Add(Import(form, dropdownPath, "SchemaEntityDropdown"));
            formDependencies.Add(dropdownPath);
        }
        Add("FormTsx", form, () => new FormTsxRenderer(engine).Render(new(formTarget, Relative(form, schema.RelativePath), 12, [section], formImports)), formDependencies.ToArray());
        var detailImports = new List<ResolvedImport> { new("my-bs-controls", "BsFormProvider", false, false), new("my-bs-controls", "BsModuleDetailPage", false, false), new("my-bs-controls", "useBsMessages", false, false), Import(detail, form, name + "DetailForm") };
        detailImports.AddRange(new[] { lower + "Binding", "use" + name + "Actions", "use" + name + "CreateSession", "use" + name + "DetailPage", "use" + name + "EditSession" }.Select(symbol => Import(detail, hookDetail, symbol)));
        detailImports.AddRange(new[] { name + "Entity", name + "FormValues" }.Select(symbol => Import(detail, model.RelativePath, symbol, true)));
        if (schema.AdaptersExport is { } adapterExport)
            detailImports.Add(Import(detail, schema.RelativePath, adapterExport));
        Add("ReactDetail", detail, () => new ReactDetailRenderer(engine).Render(new(name, lower + "Binding", lower + "-detail", detail, fields.Count, detailImports, schema.AdaptersExport)),
            schema.AdaptersExport is null ? [form, hookDetail, model.RelativePath] : [form, hookDetail, model.RelativePath, schema.RelativePath]);
        var serverPrefix = "server/ptsOffice.Api/Modules/" + ns + "/";
        var types = new (string Kind, string File)[] { ("SimpleModels", name + "Models.cs"), ("SimpleRequests", name + "Requests.cs"),
            ("SimpleReader", name + "HttpRequestReader.cs"), ("SimpleRules", name + "WriteRules.cs"), ("SimpleRepository", name + "Repository.cs"),
            ("OptionsRequest", name + "OptionsRequest.cs"), ("QueryContract", "I" + name + "Queries.cs"), ("WriteContract", "I" + name + "WriteRepository.cs"),
            ("ServiceContract", "I" + name + "Service.cs"), ("TransactionalService", name + "Service.cs"), ("CrudController", ns + "Controller.cs") };
        if (model.HasRowVersion) types = types.Where(t => t.Kind != "OptionsRequest").ToArray();
        foreach (var type in types)
        {
            var path = serverPrefix + type.File;
            Add(type.Kind, path, () => Render(type.Kind, path, true), types.Where(t => t.Kind != type.Kind).Select(t => serverPrefix + t.File).ToArray());
        }
        // Plan and validate the entire pack before rendering any of its files. A failure cannot
        // leave a partial pack in the caller's output or registry.
        var registry = new ArtifactRegistry();
        foreach (var artifact in planned.Concat(pending.Select(p => p.Plan))) registry.Add(artifact.Artifact);
        var paths = output.Keys.ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (pending.Any(p => !paths.Add(p.Plan.Artifact.RelativePath)))
            throw new GenerationException("ARTIFACT_COLLISION", "Simple module pack collides with an existing output.");
        var rendered = pending.ToDictionary(p => p.Plan.Artifact.RelativePath, p => p.Render(), StringComparer.Ordinal);
        if (!rendered[serverPrefix + name + "Repository.cs"].Contains("dbo.[" + tableName + "]", StringComparison.Ordinal) ||
            !rendered[hookDetail].Contains("getFields", StringComparison.Ordinal)) throw new GenerationException("MODULE_RENDER", "Physical/module binding lost.");
        foreach (var file in rendered) output.Add(file.Key, file.Value);
        planned.AddRange(pending.Select(p => p.Plan));
    }
}
