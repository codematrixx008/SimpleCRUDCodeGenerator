using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Discovery;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Additional reviewed artifacts use the existing planner, captured inputs and Scriban engine.</summary>
public sealed class ModuleArtifactService(ReviewedArtifactCatalog catalog, ReviewedModuleRenderer renderer,
    ITemplateEngine engine, BaselineSourceReader baseline, ModuleFieldContractResolver fields, ReactListTargetProvider registrations, TypeScriptModelTargetProvider modelTargets, SqlPhysicalContractProvider physicalTargets)
{
    public string[] SupportedKinds() => catalog.Read().Artifacts.Select(a => a.ArtifactType).Distinct().ToArray();

    public HashSet<string> Expand(IEnumerable<string> types) => types.SelectMany(type => type switch
    {
        "ReactModule" => GenerationPlanner.SupportedTypes.Concat(catalog.Read().Artifacts.Where(a => !a.Server).Select(a => a.ArtifactType)),
        "CSharpModule" => catalog.Read().Artifacts.Where(a => a.Server).Select(a => a.ArtifactType),
        _ => [type]
    }).ToHashSet(StringComparer.Ordinal);

    public void ValidateSelection(IReadOnlyList<ModuleGenerationSelection> modules, IReadOnlyCollection<string> requestedTypes)
    {
        var pack = catalog.Read();
        var selected = pack.Artifacts.Where(a => modules.Any(m => m.ModuleId == a.ModuleId)).ToArray();
        foreach (var type in requestedTypes.Where(t => !GenerationPlanner.SupportedTypes.Contains(t) &&
                     t is not ("ReactModule" or "CSharpModule" or SqlGenerationService.Selection)))
            if (!selected.Any(a => a.ArtifactType == type))
                throw new GenerationException("MODULE_ARTIFACT_PACK", $"Missing selected artifact capability: {type}.");
        foreach (var module in modules)
        {
            var entries = selected.Where(a => a.ModuleId == module.ModuleId).ToArray();
            if (requestedTypes.Contains("ReactModule") &&
                !new[] { "ListHook", "DetailHook", "Ids", "Api", "Provider", "Queries", "Service", "Route", "Lookup", "Module", "LookupPopup" }
                    .All(type => entries.Any(a => !a.Server && a.ArtifactType == type)))
                throw new GenerationException("MODULE_ARTIFACT_PACK", $"Incomplete React capability for {module.ModuleId}.");
            if (requestedTypes.Contains("CSharpModule") &&
                !new[] { "/Controllers/", "/Data/", "/Infrastructure/", "/Models/", "/Services/" }
                    .All(area => entries.Any(a => a.Server && a.RelativePath.Contains(area, StringComparison.Ordinal))))
                throw new GenerationException("MODULE_ARTIFACT_PACK", $"Incomplete .NET capability for {module.ModuleId}.");
        }
        foreach (var entry in selected.Where(a => requestedTypes.Contains(a.ArtifactType) ||
                     (a.Server ? requestedTypes.Contains("CSharpModule") : requestedTypes.Contains("ReactModule"))))
            if (baseline.Read(entry.RelativePath).Hash != entry.BaselineHash)
                throw new GenerationException("MODULE_BASELINE", "Reviewed module source hash changed: " + entry.RelativePath);
    }

    public void ValidateContracts(IReadOnlyList<ModuleGenerationSelection> modules, HashSet<string> types,
        IReadOnlyDictionary<int, FormSchemaSnapshot> snapshots, IReadOnlyList<ModuleContract> contracts)
    {
        var entries = catalog.Read().Artifacts.Where(a => types.Contains(a.ArtifactType)).ToArray();
        foreach (var module in modules.Where(m => entries.Any(a => a.ModuleId == m.ModuleId)))
        {
            var contract = contracts.Single(c => c.ModuleId == module.ModuleId);
            if (!contract.FormEnabled || new[] { "list", "get", "create", "patch", "delete", "lookup", "options" }.Any(op => !contract.Enabled(op)))
                throw new GenerationException("OPERATION_NOT_REVIEWED", "Additional module templates support the reviewed full list, form, CRUD, lookup and options contract only.");
            (contract.RepositoryOperations ?? throw new GenerationException("REPOSITORY_OPERATIONS_NOT_REVIEWED", "Missing reviewed repository profile.")).ValidateFull();
            if (!snapshots.ContainsKey(module.PageId)) throw new GenerationException("PAGE_NOT_FOUND", "Committed module snapshot missing.");
        }
    }

    // Resolve the full reviewed pack and composition dependencies before invoking templates.
    public ProjectPlan PlanAdditions(ProjectPlan original, IReadOnlyList<ModuleGenerationSelection> modules,
        HashSet<string> types, string[]? installedArtifactIds = null, bool dec01ReactReview = false, bool dec01BackendReview = false,
        ResolvedModuleContract? standard = null)
    {
        var pack = standard is null ? catalog.Read() : ReviewedArtifactCatalog.StandardModule(standard);
        if (standard is not null) ValidateStandardSelection(modules, types, standard);
        if (dec01BackendReview) Dec01DepartmentBackendReview.ValidateSelection(modules, types);
        var planned = original.Artifacts.ToDictionary(a => a.Artifact.ArtifactId, StringComparer.Ordinal);
        var destinations = original.Artifacts.ToDictionary(a => a.Artifact.OriginalRelativePath,
            a => a.Artifact.RelativePath, StringComparer.Ordinal);
        string Destination(string path) => destinations.GetValueOrDefault(path, path);
        var entries = pack.Artifacts.Where(a => modules.Any(m => m.ModuleId == a.ModuleId) && types.Contains(a.ArtifactType)).ToArray();
        if (dec01BackendReview) Dec01DepartmentBackendReview.ValidateEntries(entries);
        foreach (var entry in entries)
        {
            planned.TryGetValue(entry.ArtifactId, out var previous);
            var path = previous?.Artifact.RelativePath ?? entry.RelativePath;
            var descriptor = new ArtifactDescriptor(entry.ArtifactId, entry.ModuleId, entry.ArtifactType,
                path, entry.RelativePath, dec01BackendReview ? Dec01DepartmentBackendReview.TemplateKey(entry) : entry.TemplateKey, true, BaselineBacked: standard is null);
            var dependencies = entry.Server
                ? pack.Artifacts.Where(a => a.Server && a.ModuleId == entry.ModuleId && a.ArtifactId != entry.ArtifactId && (!dec01BackendReview || Dec01DepartmentBackendReview.AllowsEntry(a))).Select(a => a.RelativePath)
                : ReactDependencies(entry, dec01ReactReview, standard is not null);
            planned[entry.ArtifactId] = new(descriptor, "Generate", previous?.RequiredSymbols ?? [],
                previous?.Imports ?? [], previous?.BaselineConsumers, dependencies.Select(Destination).Distinct(StringComparer.Ordinal).ToArray());
        }
        foreach (var server in dec01BackendReview || standard is not null ? Array.Empty<bool>() : new[] { false, true })
        {
            var installed = InstalledModules(pack, modules, planned.Values, installedArtifactIds, server);
            if (installed.Length == 0) continue;
            var descriptor = RegistrationDescriptor(server);
            var dependencies = pack.Artifacts.Where(a => installed.Contains(a.ModuleId) && a.Server == server)
                .Select(a => Destination(a.RelativePath))
                .Concat(server ? [] : original.Artifacts.Where(a => installed.Contains(a.Artifact.ModuleId) &&
                    GenerationPlanner.SupportedTypes.Contains(a.Artifact.ArtifactType)).Select(a => a.Artifact.RelativePath))
                .Distinct(StringComparer.Ordinal).ToArray();
            if (!planned.TryAdd(descriptor.ArtifactId, new(descriptor, "Generate", [], [], FileDependencies: dependencies)))
                throw new GenerationException("ARTIFACT_COLLISION", "Registration identity already exists: " + descriptor.ArtifactId);
        }
        var registry = new ArtifactRegistry();
        foreach (var item in planned.Values) registry.Add(item.Artifact);
        return original with { Artifacts = planned.Values.OrderBy(a => a.Artifact.ArtifactId, StringComparer.Ordinal).ToArray() };
    }

    private static void ValidateStandardSelection(IReadOnlyList<ModuleGenerationSelection> modules, HashSet<string> types, ResolvedModuleContract standard)
    {
        if (modules.Count != 1 || modules[0].ModuleId != standard.Registration.ModuleKey ||
            modules[0].PageId != standard.Registration.PageId || modules[0].ExpectedRevision != standard.Revision ||
            !(types.SetEquals(ReviewedArtifactCatalog.StandardReactTypes) || types.SetEquals(ReviewedArtifactCatalog.StandardReactTypes.Concat(ReviewedArtifactCatalog.StandardBackendTypes))) || !standard.Operations.FormEnabled ||
            new[] { "list", "get", "create", "patch", "delete" }.Any(op => !standard.Operations.Enabled(op)))
            throw new GenerationException("STANDARD_REACT_REVIEW_SCOPE", "Use one committed standard module with its complete React or React and backend selection.");
    }

    private static ArtifactDescriptor RegistrationDescriptor(bool server)
    {
        var path = server ? "server/ptsOffice.Api/Generated/GeneratedModuleRegistration.cs" : "client/src/app/generated/modules.ts";
        return new(server ? "shared.CSharpRegistration" : "shared.ReactRegistration", "shared",
            server ? "CSharpRegistration" : "ReactRegistration", path, path, null, true, BaselineBacked: false);
    }

    private static string[] InstalledModules(ReviewedArtifactPack pack, IReadOnlyList<ModuleGenerationSelection> modules,
        IEnumerable<PlannedArtifact> planned, string[]? installedArtifactIds, bool server)
    {
        var ownedIds = (installedArtifactIds ?? []).ToHashSet(StringComparer.Ordinal);
        var generatedIds = planned.Where(a => a.Action == "Generate").Select(a => a.Artifact.ArtifactId).ToHashSet(StringComparer.Ordinal);
        var complete = modules.Where(m => RequiredArtifactIds(pack, m.ModuleId, server).Any() &&
            RequiredArtifactIds(pack, m.ModuleId, server).All(generatedIds.Contains)).Select(m => m.ModuleId).ToArray();
        if (complete.Length == 0) return [];
        return pack.Artifacts.Select(a => a.ModuleId).Distinct(StringComparer.Ordinal)
            .Where(module => complete.Contains(module, StringComparer.Ordinal) ||
                (RequiredArtifactIds(pack, module, server).Any() && RequiredArtifactIds(pack, module, server).All(ownedIds.Contains)))
            .OrderBy(module => module, StringComparer.Ordinal).ToArray();
    }

    public ProjectGenerationResult Render(ProjectGenerationResult original, IReadOnlyDictionary<int, FormSchemaSnapshot> snapshots,
        IReadOnlyList<ModuleGenerationSelection> modules, HashSet<string> types, IReadOnlyList<ModuleContract> contracts,
        CancellationToken ct, string[]? installedArtifactIds = null, bool dec01ReactReview = false, bool dec01BackendReview = false,
        ResolvedModuleContract? standard = null, FormTsxGenerationModel? standardForm = null)
    {
        var pack = standard is null ? catalog.Read() : ReviewedArtifactCatalog.StandardModule(standard);
        if (standard is not null)
        {
            ValidateStandardSelection(modules, types, standard);
            if (standardForm is null || standardForm.Target.SchemaExport != standard.FormSchema.SchemaExport)
                throw new GenerationException("STANDARD_REACT_REVIEW_SCOPE", "A resolved committed form is required for the standard React hook binding.");
        }
        if (dec01BackendReview) Dec01DepartmentBackendReview.ValidateSelection(modules, types);
        var entries = pack.Artifacts.Where(a => modules.Any(m => m.ModuleId == a.ModuleId) && types.Contains(a.ArtifactType)).ToArray();
        if (dec01BackendReview) Dec01DepartmentBackendReview.ValidateEntries(entries);
        if (entries.Length == 0) return original;
        if (standard is null) ValidateContracts(modules, types, snapshots, contracts);
        var planned = original.Plan.Artifacts.ToDictionary(a => a.Artifact.ArtifactId, StringComparer.Ordinal);
        var registry = new ArtifactRegistry();
        foreach (var item in original.Plan.Artifacts) registry.Add(item.Artifact);
        var output = original.Artifacts.ToList();
        var symbols = new SymbolRegistry();
        foreach (var symbol in original.Plan.Symbols) symbols.Add(symbol);
        void RegisterCSharpTypes(string artifactId, string path, string content)
        {
            var inventory = CSharpSourceDiscovery.Inspect(path, content, ct);
            if (inventory.ParseErrors != 0)
                throw new GenerationException("CSHARP_SYNTAX", "Invalid reviewed module source: " + path);
            foreach (var type in inventory.Types.Where(type => type.ContainingType is null))
                symbols.Add(new("csharp." + type.Namespace + "." + type.Name, type.Name, SymbolKind.Type,
                    artifactId, Namespace: type.Namespace));
        }
        var destinations = original.Plan.Artifacts.ToDictionary(a => a.Artifact.OriginalRelativePath,
            a => a.Artifact.RelativePath, StringComparer.Ordinal);
        string Destination(string originalPath) => destinations.GetValueOrDefault(originalPath, originalPath);
        foreach (var entry in entries)
        {
            ct.ThrowIfCancellationRequested();
            var path = planned.TryGetValue(entry.ArtifactId, out var previous) ? previous.Artifact.RelativePath : entry.RelativePath;
            var descriptor = new ArtifactDescriptor(entry.ArtifactId, entry.ModuleId, entry.ArtifactType, path, entry.RelativePath, dec01BackendReview ? Dec01DepartmentBackendReview.TemplateKey(entry) : entry.TemplateKey, true, BaselineBacked: standard is null);
            if (previous is null) registry.Add(descriptor);
            var imports = entry.Imports.ToDictionary(i => i.Key,
                i => TypeScriptImportResolver.Relative(path, Destination(i.Value)), StringComparer.Ordinal);
            var registration = standard?.Registration ?? registrations.ResolveModule(entry.ModuleId);
            var name = registration.ModuleName;
            var selected = modules.Single(m => m.ModuleId == entry.ModuleId);
            var fieldLimits = standard is null ? fields.Resolve(snapshots[selected.PageId], selected.PageId, selected.ExpectedRevision) : new Dictionary<string, string>();
            SimpleMasterDataPhysicalContract? simplePhysical = null;
            if (registration.TemplateStyle?.SimpleMasterData == true)
            {
                var physical = physicalTargets.Resolve(registration.TableId);
                if (physical.ModuleId != registration.ModuleKey || physical.GridId != registration.GridId || physical.RowIdColumnId != registration.RowIdColumnId)
                    throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Physical and module identities differ.");
                simplePhysical = new(physical.TableName, physical.Definitions);
            }
            var content = renderer.Render(descriptor.TemplateKey!, new(name, "ptsOffice.Api", imports, fieldLimits,
                registration.ServerModuleNamespace, registration, standard?.Model ?? modelTargets.Resolve(registration.TableId), simplePhysical,
                AdaptersExport: standard?.FormSchema.AdaptersExport,
                RepositoryOperations: contracts.Single(c => c.ModuleId == entry.ModuleId).RepositoryOperations,
                ToolbarDefaultsImport: UsesDec01Toolbar(entry, dec01ReactReview, standard is not null)
                    ? TypeScriptImportResolver.Relative(path, Destination(Dec01DepartmentReactReview.ToolbarPath)) : null,
                StandardForm: standardForm, StandardBackend: entry.Server ? standard : null), ct, entry.Server);
            if (entry.Server)
            {
                CSharpNamespaceResolver.ValidateSource(content, "ptsOffice.Api");
                RegisterCSharpTypes(entry.ArtifactId, path, content);
            }
            else if (entry.ArtifactType == "LookupPopup")
                symbols.Add(new(entry.ModuleId + ".LookupPopup", name + "SearchPopup", SymbolKind.Runtime, entry.ArtifactId));
            (string Content, string Hash)? source = standard is null ? baseline.Read(entry.RelativePath) : null;
            if (source is { } originalSource && originalSource.Hash != entry.BaselineHash)
                throw new GenerationException("MODULE_BASELINE", "Reviewed module source hash changed.");
            output.Add(new(entry.ArtifactType, path, content, engine.Version,
                WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content)), 0, source?.Content, source?.Hash,
                original.Plan.Fingerprint, []));
            var dependencies = entry.Server
                ? pack.Artifacts.Where(a => a.Server && a.ModuleId == entry.ModuleId && a.ArtifactId != entry.ArtifactId && (!dec01BackendReview || Dec01DepartmentBackendReview.AllowsEntry(a))).Select(a => a.RelativePath)
                : ReactDependencies(entry, dec01ReactReview, standard is not null);
            planned[entry.ArtifactId] = new(descriptor, "Generate", previous?.RequiredSymbols ?? [], previous?.Imports ?? [], previous?.BaselineConsumers, dependencies.Select(Destination).Distinct(StringComparer.Ordinal).ToArray());
        }
        // A partial artifact selection must never create or replace a composition companion.
        // Track complete installations separately per language, not per business module name.
        foreach (var server in dec01BackendReview || standard is not null ? Array.Empty<bool>() : new[] { false, true })
        {
            var installed = InstalledModules(pack, modules, planned.Values, installedArtifactIds, server);
            if (installed.Length > 0) Register(server, installed);
        }

        void Register(bool server, string[] installed)
        {
            var descriptor = RegistrationDescriptor(server);
            var path = descriptor.RelativePath;
            var id = descriptor.ArtifactId;
            var imports = new List<string>();
            var statements = new List<string>();
            var actions = new List<string>();
            foreach (var module in installed)
            {
                var registration = registrations.ResolveModule(module);
                var name = registration.ModuleName;
                var plural = registration.ServerModuleNamespace;
                var lower = char.ToLowerInvariant(name[0]) + name[1..];
                if (server)
                {
                    imports.Add("using ptsOffice.Api.Modules." + plural + ";");
                    statements.Add("        services.AddScoped<" + name + "Repository>();");
                    statements.Add("        services.AddScoped<I" + name + "Queries>(provider => provider.GetRequiredService<" + name + "Repository>());");
                    statements.Add("        services.AddScoped<I" + name + "WriteRepository>(provider => provider.GetRequiredService<" + name + "Repository>());");
                    statements.Add("        services.AddScoped<I" + name + "Service, " + name + "Service>();");
                }
                else
                {
                    var modulePath = Destination("client/src/modules/" + module + "/module.ts");
                    var popupPath = Destination("client/src/modules/" + module + "/popups/" + name + "SearchPopup.tsx");
                    imports.Add("import { " + lower + "Module } from '" + TypeScriptImportResolver.Relative(path, modulePath) + "';");
                    imports.Add("import { " + name + "SearchPopup } from '" + TypeScriptImportResolver.Relative(path, popupPath) + "';");
                    actions.Add("  _registry.register('lookup." + lower + "', { kind: 'lookup', title: '" + name + "', component: " + name + "SearchPopup, accepts: context => Object.keys(context).length === 0 });");
                    statements.Add("  { key: '" + module + "', label: '" + plural + "', labelKey: '" + plural + "', icon: " + registration.NavigationIcon + ", module: " + lower + "Module },");
                }
            }
            if (!server) imports.Insert(0, "import { " + string.Join(", ", installed.Select(module => registrations.ResolveModule(module).NavigationIcon).Distinct(StringComparer.Ordinal)) + " } from 'lucide-react';");
            var content = engine.Render(server ? "registration.csharp" : "registration.react",
                new RegistrationTemplateModel(string.Join("\n", imports), string.Join("\n", statements), string.Join("\n", actions)), ct);
            registry.Add(descriptor);
            if (server)
            {
                CSharpNamespaceResolver.ValidateSource(content, "ptsOffice.Api");
                RegisterCSharpTypes(id, path, content);
            }
            else
            {
                symbols.Add(new("shared.generatedSidebarItems", "generatedSidebarItems", SymbolKind.Runtime, id));
                symbols.Add(new("shared.registerGeneratedOptionActions", "registerGeneratedOptionActions", SymbolKind.Runtime, id));
            }
            var dependencies = pack.Artifacts.Where(a => installed.Contains(a.ModuleId) && a.Server == server)
                .Select(a => Destination(a.RelativePath))
                .Concat(server ? [] : original.Plan.Artifacts.Where(a => installed.Contains(a.Artifact.ModuleId) &&
                    GenerationPlanner.SupportedTypes.Contains(a.Artifact.ArtifactType)).Select(a => a.Artifact.RelativePath))
                .Distinct(StringComparer.Ordinal).ToArray();
            planned[id] = new(descriptor, "Generate", [], [], FileDependencies: dependencies);
            output.Add(new(descriptor.ArtifactType, path, content, engine.Version, WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content)), 0, null, null, original.Plan.Fingerprint, []));
        }
        var plan = original.Plan with
        {
            Artifacts = planned.Values.OrderBy(a => a.Artifact.ArtifactId, StringComparer.Ordinal).ToArray(),
            Symbols = symbols.Entries.OrderBy(s => s.SymbolId, StringComparer.Ordinal).ToArray(),
            Fingerprint = GenerationPlanner.Fingerprint(new { original.Plan.Fingerprint, Pack = pack, Output = output.Select(a => new { a.RelativePath, a.ContentHash }) })
        };
        return new(plan, output.OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray());
    }

    private static bool UsesDec01Toolbar(ReviewedModuleArtifact entry, bool dec01ReactReview, bool standard = false) =>
        (standard || dec01ReactReview && entry.ModuleId == "departments") && entry.ArtifactType == "Module" && !entry.Server;

    private static IEnumerable<string> ReactDependencies(ReviewedModuleArtifact entry, bool dec01ReactReview, bool standard = false) =>
        UsesDec01Toolbar(entry, dec01ReactReview, standard) ? entry.Imports.Values.Append(Dec01DepartmentReactReview.ToolbarPath) : entry.Imports.Values;

    private static IEnumerable<string> RequiredArtifactIds(ReviewedArtifactPack pack, string moduleId, bool server) =>
        pack.Artifacts.Where(a => a.ModuleId == moduleId && a.Server == server).Select(a => a.ArtifactId)
            .Concat(server ? [] : GenerationPlanner.SupportedTypes.Select(type => GenerationPlanner.Id(moduleId, type)));
}
