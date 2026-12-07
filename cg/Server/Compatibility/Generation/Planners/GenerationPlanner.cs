using System.Security.Cryptography;
using System.Text.Json;
using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Planners;

public sealed record PathConventions(string ModulesRoot, Dictionary<string, string> Paths);
public sealed record PathOverrides(Dictionary<string, string> Modules, Dictionary<string, string> Artifacts)
{
    public PathOverrides Copy() => new(new(Modules, StringComparer.Ordinal), new(Artifacts, StringComparer.Ordinal));
}
public sealed record ExternalPackageSymbol(string SymbolId, string ExportedName, string Package, bool TypeOnly);
public sealed record SharedArtifactContract(string ArtifactId, string RelativePath, string[] Exports, bool DirectoryImport = false);
public sealed record ExternalSymbolsConfiguration(ExternalPackageSymbol[] Packages, SharedArtifactContract[] Shared);
public sealed record BaselineImportReference(string ConsumerPath, string OriginalSpecifier, string Kind, string SourceHash);
public sealed record BaselineImpactEntry(string Path, string[] Consumers, BaselineImportReference[] References);
public sealed record BaselineImpactContract(string BaselineHash, BaselineImpactEntry[] Impact);
public sealed record PreparedArtifact(string ModuleId, string ArtifactType, object Model);

// A plan is built from resolved models, not by parsing a previously rendered source file.
public sealed class GenerationPlanner
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public static readonly string[] SupportedTypes = ["TypeScriptModel", "FormSchema", "FormTsx", "ReactList", "ReactDetail"];
    public static readonly string[] StandardCoreTypes = [.. SupportedTypes];
    private readonly string _configRoot;
    private readonly AsyncLocal<IReadOnlyDictionary<string, string>?> _configurationSnapshot = new();
    private static readonly string[] ConfigFiles = ["module-contracts.json", "path-conventions.json", "path-overrides.json", "external-symbols.json", "target-consumers.json", "module-artifacts.json"];
    private readonly Dictionary<string, string> _reviewedSourceFiles;
    private readonly ReactListTargetProvider _targets;
    private readonly TargetContractProvider _schemas;
    public IReadOnlyCollection<ReactListTargetContract> RegisteredTargets => _targets.All;
    private readonly TemplateRepository _templates;
    public GenerationPlanner(IHostEnvironment environment, ReactListTargetProvider targets, TargetContractProvider schemas,
        TemplateRepository templates) : this(environment.ContentRootPath, targets, schemas, templates) { }
    public GenerationPlanner(string serverRoot, ReactListTargetProvider targets, TargetContractProvider schemas, TemplateRepository templates)
    {
        _configRoot = Path.Combine(serverRoot, "Templates", "SmartOffice", "Configuration");
        _targets = targets; _schemas = schemas; _templates = templates;
        var pack = Path.GetDirectoryName(_configRoot)!;
        _reviewedSourceFiles = new[] { "manifest.json", "targets.json", "targets-ac01.json", "form-tsx-targets.json", "typescript-model-targets.json", "react-list-targets.json", "sql-physical-targets.json" }
            .Select(name => Path.Combine(pack, name)).ToDictionary(path => path, File.ReadAllText, StringComparer.Ordinal);
    }
    private T Read<T>(string file)
    {
        try
        {
            return JsonSerializer.Deserialize<T>((_configurationSnapshot.Value is { } snapshot ? snapshot[file] : ReadLiveConfig(file)), Json)
            ?? throw new GenerationException("CONTRACT_MISSING", $"Missing {file}.");
        }
        catch (JsonException ex) { throw new GenerationException("CONTRACT_JSON", $"Invalid {file}: {ex.Path}."); }
        catch (IOException) { throw new GenerationException("CONTRACT_MISSING", $"Cannot read {file}."); }
    }
    private string ReadLiveConfig(string file)
    {
        try { return File.ReadAllText(Path.Combine(_configRoot, file)); }
        catch (IOException) { throw new GenerationException("CONTRACT_MISSING", $"Cannot read {file}."); }
        catch (UnauthorizedAccessException) { throw new GenerationException("CONTRACT_MISSING", $"Cannot access {file}."); }
    }
    private void VerifyReviewedSources()
    {
        try
        {
            if (_reviewedSourceFiles.Any(item => File.ReadAllText(item.Key) != item.Value))
                throw new GenerationException("STALE_PLAN", "Reviewed target contracts or template manifest changed. Restart the generator before planning.");
        }
        catch (IOException) { throw new GenerationException("CONTRACT_MISSING", "Reviewed target contract is missing or unreadable."); }
    }
    public IDisposable CaptureInputs()
    {
        VerifyReviewedSources();
        var previous = _configurationSnapshot.Value;
        var config = previous ?? ConfigFiles.ToDictionary(file => file, ReadLiveConfig, StringComparer.Ordinal);
        var templates = _templates.Capture();
        _configurationSnapshot.Value = config;
        return new InputScope(() => { _configurationSnapshot.Value = previous; templates.Dispose(); });
    }
    private sealed class InputScope(Action restore) : IDisposable { public void Dispose() => restore(); }
    public void VerifyCapturedInputs()
    {
        if (_configurationSnapshot.Value is { } snapshot && snapshot.Any(item => ReadLiveConfig(item.Key) != item.Value))
            throw new GenerationException("STALE_PLAN", "Registry or contract configuration changed during generation. Rebuild the plan.");
        VerifyReviewedSources();
        _templates.VerifyCapturedSources();
    }
    public PathOverrides ReadOverrides() => Read<PathOverrides>("path-overrides.json");
    public string InventoryScript => Path.GetFullPath(Path.Combine(_configRoot, "..", "..", "..", "..", "scripts", "inspect-target-symbols.cjs"));
    public string OverrideFile => Path.Combine(_configRoot, "path-overrides.json");
    public IReadOnlyList<ModuleContract> Contracts() => Read<ModuleContract[]>("module-contracts.json");
    public static string Id(string module, string type) => module + "." + type;
    public static string Fingerprint<T>(T value) => Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(value, Json))).ToLowerInvariant();

    public ModuleContractPreview PreviewStandardContract(ResolvedModuleContract contract)
    {
        var target = contract.Registration;
        var plan = Build([], Fingerprint(contract), standardContracts: [contract]);
        var paths = plan.Artifacts.Where(a => a.Artifact.ModuleId == target.ModuleKey && SupportedTypes.Contains(a.Artifact.ArtifactType))
            .OrderBy(a => a.Artifact.ArtifactId, StringComparer.Ordinal).Select(a => a.Artifact.RelativePath)
            .Concat(ReviewedArtifactCatalog.StandardModule(contract).Artifacts.Select(a => a.RelativePath))
            .OrderBy(path => path, StringComparer.Ordinal).ToArray();
        return new(target.ModuleKey, target.PageId, target.TableId, target.GridId, target.ListTabId, target.DetailTabId,
            Fingerprint(new { contract, plan.Fingerprint, paths }), paths, contract.VisibleFormColumnIds,
            contract.WritableCandidateColumnIds, contract.Metadata.PhysicalColumns.Length, contract.PendingCapabilities);
    }

    public ProjectPlan Build(IReadOnlyList<PreparedArtifact> prepared, string metadataFingerprint, PathOverrides? overrides = null, IReadOnlyList<ResolvedModuleContract>? standardContracts = null, bool standardCorePreview = false)
    {
        VerifyReviewedSources();
        var contracts = Contracts().OrderBy(c => c.ModuleId, StringComparer.Ordinal).ToArray();
        if (contracts.Length == 0 || contracts.Length != _targets.All.Count || !contracts.Select(c => c.TableId).ToHashSet().SetEquals(_targets.All.Select(t => t.TableId)) ||
            contracts.Select(c => c.ModuleId).Distinct().Count() != contracts.Length)
            throw new GenerationException("MODULE_SCOPE", "Registered module contracts must match the reviewed target capabilities.");
        // Standard contracts participate in the same registry and dependency plan, but are preview-only
        // until their renderers and workspace ownership rules have been validated in later phases.
        var standards = (standardContracts ?? []).ToDictionary(c => c.Operations.ModuleId, StringComparer.Ordinal);
        if (standards.Values.Any(c => contracts.Any(r => r.ModuleId == c.Operations.ModuleId || r.TableId == c.Operations.TableId)) ||
            standards.Values.Select(c => c.Operations.TableId).Distinct().Count() != standards.Count)
            throw new GenerationException("MODULE_SCOPE", "Standard preview contracts collide with existing module identities.");
        if (prepared.Any(p => standards.ContainsKey(p.ModuleId) && (!standardCorePreview || !StandardCoreTypes.Contains(p.ArtifactType))))
            throw new GenerationException("STANDARD_RENDERERS_PENDING", "Standard contracts are preview-only until the production renderers are ready.");
        contracts = contracts.Concat(standards.Values.Select(c => c.Operations)).OrderBy(c => c.ModuleId, StringComparer.Ordinal).ToArray();
        var conventions = Read<PathConventions>("path-conventions.json");
        overrides = (overrides ?? ReadOverrides()).Copy();
        var generated = prepared.ToDictionary(p => Id(p.ModuleId, p.ArtifactType), StringComparer.Ordinal);
        var artifacts = new ArtifactRegistry();
        var symbols = new SymbolRegistry();
        var diagnostics = new List<GenerationDiagnostic>();
        var relocationImports = new List<RelocationImportReview>();
        var requirements = new Dictionary<string, List<SymbolReference>>(StringComparer.Ordinal);
        var templateKeys = new Dictionary<string, string>
        {
            ["TypeScriptModel"] = "react.typescript-model",
            ["FormSchema"] = "react.form-schema",
            ["FormTsx"] = "react.form-tsx",
            ["ReactList"] = "react.list-page",
            ["ReactDetail"] = "react.detail-page"
        };
        var external = Read<ExternalSymbolsConfiguration>("external-symbols.json");
        foreach (var item in external.Packages)
            symbols.Add(new(item.SymbolId, item.ExportedName, item.TypeOnly ? SymbolKind.Type : SymbolKind.Runtime, Package: item.Package));
        foreach (var item in external.Shared)
        {
            artifacts.Add(new(item.ArtifactId, "shared", "ExistingShared", item.RelativePath, item.RelativePath, null, false));
            foreach (var name in item.Exports)
                symbols.Add(new(item.ArtifactId + "." + name, name, SymbolKind.Runtime, item.ArtifactId, DirectoryImport: item.DirectoryImport));
        }

        foreach (var contract in contracts)
        {
            var standard = standards.GetValueOrDefault(contract.ModuleId);
            var target = standard?.Registration ?? _targets.Resolve(contract.TableId);
            var schema = standard?.FormSchema ?? _schemas.Resolve(contract.TableId);
            if (standard is not null && (overrides.Modules.ContainsKey(contract.ModuleId) || overrides.Artifacts.Keys.Any(key => key.StartsWith(contract.ModuleId + ".", StringComparison.Ordinal))))
                throw new GenerationException("STANDARD_PATH_OVERRIDE_PENDING", "Review standard module relocations against the target workspace before generation.");
            var module = contract.ModuleId;
            var name = target.ModuleName;
            var lower = char.ToLowerInvariant(name[0]) + name[1..];
            ModuleContractValidator.Validate(contract);
            if (target.ModuleKey != module || (contract.Enabled("list") && contract.Operations["list"].ExecutionMode != "GridId"))
                throw new GenerationException("MODULE_CONTRACT", $"Invalid module/list contract: {module}.");
            var modelIds = new[] { "FormValues", "Entity", "CreateRequest", "PatchRequest" }.Select(s => module + "." + s).ToHashSet();
            if (contract.Models is null || !modelIds.SetEquals(contract.Models.Select(m => m.ModelId)) ||
                contract.Models.Length != modelIds.Count || contract.Models.Any(m => m.ModelId != module + "." + m.Role))
                throw new GenerationException("MODEL_REFERENCE", $"Invalid model contracts for {module}.");
            if (contract.Lookup is null || contract.Lookup.SymbolId != module + ".Lookup" || contract.Lookup.LookupId != contract.Lookup.SymbolId)
                throw new GenerationException("LOOKUP_CONTRACT", $"Invalid lookup contract for {module}.");
            // Current List/Detail/hook templates implement the reviewed full CRUD workflow. Do not silently pretend that disabling an operation changes their bodies.
            if (prepared.Any(p => p.ModuleId == module && (p.ArtifactType is "ReactList" or "ReactDetail")) &&
                new[] { "get", "create", "patch", "delete" }.Any(op => !contract.Enabled(op)))
                throw new GenerationException("OPERATION_NOT_REVIEWED", $"Changed CRUD enablement for {module} requires reviewing the existing page and hook contracts.");
            foreach (var type in SupportedTypes.Concat(new[] { "ListHook", "DetailHook", "Ids", "Api", "Provider", "Queries", "Service", "Route", "Lookup", "Module" }))
            {
                var id = Id(module, type);
                var isGenerated = SupportedTypes.Contains(type);
                var (relative, original) = ArtifactPathResolver.Resolve(module, name, lower, type, isGenerated, conventions, overrides);
                if (standard is not null && !relative.StartsWith($"client/src/modules/{module}/", StringComparison.Ordinal))
                    throw new GenerationException("STANDARD_PATH_SCOPE", "Standard module artifact paths must remain within the derived module folder.");
                artifacts.Add(new(id, module, type, relative, original, templateKeys.GetValueOrDefault(type), (standard is null || standardCorePreview && StandardCoreTypes.Contains(type)) && isGenerated && FilePlanningRules.Enabled(contract, type), BaselineBacked: standard is null));
                if (generated.ContainsKey(id) && (!isGenerated || !FilePlanningRules.Enabled(contract, type))) throw new GenerationException("ARTIFACT_DISABLED", $"{id} is disabled.");
                requirements[id] = [];
            }
            void Register(string type, string suffix, string exported, SymbolKind kind = SymbolKind.Runtime, bool defaultExport = false) =>
                symbols.Add(new(module + "." + suffix, exported, kind, Id(module, type), DefaultExport: defaultExport));
            foreach (var role in new[] { "FormValues", "Entity", "CreateRequest", "PatchRequest" }) Register("TypeScriptModel", role, name + role, SymbolKind.Type);
            Register("TypeScriptModel", "Empty", "empty" + name);
            Register("FormSchema", "Schema", schema.SchemaExport);
            Register("FormSchema", "Fields", schema.FieldsExport!);
            if (standard is not null && schema.AdaptersExport is { } adapterExport) Register("FormSchema", "Adapters", adapterExport);
            Register("FormTsx", "DetailForm", name + "DetailForm");
            Register("ReactList", "ListPage", name + "List", defaultExport: true);
            Register("ReactDetail", "DetailPage", name + "Detail", defaultExport: true);
            Register("Ids", "Ids", target.IdsExport);
            Register("Api", "ApiProvider", name + "ApiProvider");
            Register("Provider", "DataProvider", name + "DataProvider", SymbolKind.Type);
            Register("Service", "Service", name + "Service");
            Register("Queries", "QueriesApi", lower + "Api");
            Register("Route", "Records", lower + "Records");
            foreach (var pair in new[] { ("GetQuery", "useGet" + name + "Query"), ("AddMutation", "useAdd" + name + "Mutation"),
                ("SaveMutation", "useSave" + name + "Mutation"), ("DeleteMutation", "useDelete" + name + "Mutation") }) Register("Queries", pair.Item1, pair.Item2);
            Register("Lookup", "Lookup", lower + "LookupDefinition");
            Register("Module", "Module", lower + "Module");
            Register("ListHook", "ListHook", "use" + name + "ListPage");
            Register("DetailHook", "Binding", lower + "Binding");
            foreach (var suffix in new[] { "Actions", "CreateSession", "DetailPage", "EditSession" })
                Register("DetailHook", "Hook" + suffix, "use" + name + suffix);
            void Need(string type, string symbol, bool typeOnly = false) => requirements[Id(module, type)].Add(new(symbol, typeOnly));
            if (generated.GetValueOrDefault(Id(module, "FormSchema"))?.Model is FormSchemaGenerationModel formSchema)
            {
                if (formSchema.Target.ModelType != name + "FormValues" || formSchema.Target.SchemaExport != schema.SchemaExport)
                    throw new GenerationException("MODEL_REFERENCE", $"Schema contract for {module} differs from registered symbols.");
                if (formSchema.Target.Region is not null) throw new GenerationException("MODULE_SCOPE", "Protected region generation requires a separately reviewed artifact capability.");
                if (formSchema.Fields.Any(f => f.Validations.Count > 0)) Need("FormSchema", "ui.rule");
                Need("FormSchema", "forms.schemaToFieldDefinitions"); Need("FormSchema", "forms.SchemaFormFieldInput", true);
                if (formSchema.Fields.Any(f => f.AdapterKey is not null)) { Need("FormSchema", "forms.BsFormFieldAdapters", true); Need("FormSchema", "forms.bsNullableNumericOptionAdapter"); }
            }
            Need("FormSchema", module + ".FormValues", true);
            Need("FormTsx", module + ".Schema");
            if (generated.GetValueOrDefault(Id(module, "FormTsx"))?.Model is FormTsxGenerationModel form)
            {
                var names = form.Sections.SelectMany(s => s.Controls).Select(c => c.Component).Concat(new[] { "BsFieldScope", "BsSectionForm", "useBsMessages" });
                if (form.Sections.SelectMany(s => s.Controls).Any(c => c.RadioOptions is not null)) names = names.Append("BsFieldWrapper");
                if (CodeGenerator.Api.Generation.Renderers.FormTsxRenderer.UsesResponsiveFlow(form)) names = names.Concat(new[] { "BsPageColumn", "BsPageColumns" });
                foreach (var component in names.Distinct().OrderBy(x => x, StringComparer.Ordinal)) Need("FormTsx", "ui." + component);
                if (form.Sections.Any(s => s.UseBaselineIdentity)) Need("FormTsx", "shared.metadata.getSectionMetadata");
            }
            foreach (var symbol in new[] { "ui.BsDataGrid", "shared.gridIds.APPLICATION_GRID_IDS", "shared.search.useListSearchBridge", module + ".Ids", module + ".ListHook" }) Need("ReactList", symbol);
            foreach (var symbol in new[] { "ui.BsFormProvider", "ui.BsModuleDetailPage", "ui.useBsMessages", module + ".DetailForm", module + ".Binding", module + ".HookActions", module + ".HookCreateSession", module + ".HookDetailPage", module + ".HookEditSession" }) Need("ReactDetail", symbol);
            if (standard is not null && schema.AdaptersExport is not null) { Need("ReactDetail", module + ".Adapters"); Need("DetailHook", module + ".Adapters"); }
            Need("ReactDetail", module + ".Entity", true); Need("ReactDetail", module + ".FormValues", true);
            // Existing hook dependencies are impact hints, not authorization to regenerate authored source.
            Need("DetailHook", module + ".FormValues", true); Need("DetailHook", module + ".Entity", true); Need("DetailHook", module + ".Fields"); Need("DetailHook", module + ".Empty");
            foreach (var reference in new[] { "Api", "Provider", "Queries" })
                foreach (var role in new[] { "Entity", "CreateRequest", "PatchRequest" }) Need(reference, module + "." + role, true);
            Need("DetailHook", module + ".Ids"); Need("ListHook", module + ".Ids");
            foreach (var role in new[] { "GetQuery", "AddMutation", "SaveMutation" }) Need("DetailHook", module + "." + role);
            Need("ListHook", module + ".DeleteMutation");
            Need("Api", module + ".DataProvider", true);
            Need("Service", module + ".ApiProvider"); Need("Service", module + ".DataProvider", true);
            Need("Queries", module + ".Service"); Need("Lookup", module + ".Service");
            Need("Route", module + ".QueriesApi");
            Need("Module", module + ".Ids"); Need("Module", module + ".Records");
            Need("Module", module + ".ListPage"); Need("Module", module + ".DetailPage");
        }
        foreach (var key in overrides.Artifacts.Keys)
            if (!artifacts.Get(key).CanGenerate) throw new GenerationException("REFERENCE_RELOCATION", $"{key} is not an enabled generated artifact.");
        if (overrides.Modules.Keys.Any(m => !contracts.Any(c => c.ModuleId == m))) throw new GenerationException("MODULE_SCOPE", "Unknown module override.");
        foreach (var key in generated.Keys) artifacts.Get(key);
        var impact = Read<BaselineImpactContract>("target-consumers.json");
        if (impact.BaselineHash != CodeGenerator.Api.Output.Diff.BaselineSourceReader.ExpectedHash)
            throw new GenerationException("BASELINE_IMPACT", "Authored dependency audit does not match the pinned target.");
        if (impact.Impact.Any(i => i.References is null || !i.Consumers.ToHashSet(StringComparer.Ordinal).SetEquals(i.References.Select(r => r.ConsumerPath))))
            throw new GenerationException("BASELINE_IMPACT", "Pinned import reference inventory is incomplete.");
        var impactByPath = impact.Impact.ToDictionary(i => i.Path, i => i.Consumers, StringComparer.Ordinal);
        var entries = artifacts.Entries.OrderBy(a => a.ArtifactId, StringComparer.Ordinal).Select(a =>
        {
            var required = requirements.GetValueOrDefault(a.ArtifactId) ?? [];
            var action = generated.ContainsKey(a.ArtifactId) ? "Generate" : "Reference";
            return new PlannedArtifact(a, action, required.ToArray(), TypeScriptImportResolver.Resolve(a, required, artifacts, symbols), impactByPath.GetValueOrDefault(a.OriginalRelativePath));
        }).ToArray();
        DependencyGraph.ValidateRuntimeCycles(entries, symbols);
        foreach (var entry in entries.Where(e => e.Action == "Generate"))
        {
            foreach (var dependency in entry.RequiredSymbols.Select(r => symbols.Get(r.SymbolId)).Where(s => s.ArtifactId is not null))
            {
                var target = entries.Single(e => e.Artifact.ArtifactId == dependency.ArtifactId);
                if (target.Action != "Generate" && target.Artifact.RelativePath != target.Artifact.OriginalRelativePath)
                    throw new GenerationException("RELOCATION_DEPENDENCY", $"Include relocated dependency {target.Artifact.ArtifactId} in the selected generation.");
            }
            if (entry.Artifact.RelativePath != entry.Artifact.OriginalRelativePath)
            {
                var references = impact.Impact.Single(i => i.Path == entry.Artifact.OriginalRelativePath).References;
                foreach (var reference in references)
                {
                    var consumer = entries.SingleOrDefault(e => e.Artifact.OriginalRelativePath == reference.ConsumerPath && e.Action == "Generate");
                    var from = consumer?.Artifact.RelativePath ?? reference.ConsumerPath;
                    relocationImports.Add(new(entry.Artifact.ArtifactId, from, reference.SourceHash, reference.OriginalSpecifier,
                        TypeScriptImportResolver.Relative(from, entry.Artifact.RelativePath), reference.Kind,
                        consumer is null ? "ReviewExistingSource" : "Regenerate"));
                }
                var impacted = DependencyGraph.Affected(entry.Artifact.ArtifactId, entries, symbols);
                var remaining = (entry.BaselineConsumers ?? []).Where(path => !entries.Any(e => e.Action == "Generate" && e.Artifact.OriginalRelativePath == path));
                diagnostics.Add(new("AUTHORED_IMPACT", "warning", $"{entry.Artifact.ArtifactId} moved. Affected registered consumers: {string.Join(", ", impacted)}. Existing consumers requiring review: {string.Join(", ", remaining)}."));
            }
        }
        var templateHashes = entries.Where(e => e.Action == "Generate").Select(e => e.Artifact.TemplateKey!).Distinct().OrderBy(k => k, StringComparer.Ordinal)
            .Select(k => new { Key = k, Hash = Fingerprint(_templates.Read(k)) }).ToArray();
        var configHashes = ConfigFiles.Select(file => new { File = file, Hash = Fingerprint(_configurationSnapshot.Value is { } snapshot ? snapshot[file] : ReadLiveConfig(file)) }).ToArray();
        var reviewedHashes = _reviewedSourceFiles.OrderBy(f => Path.GetFileName(f.Key), StringComparer.Ordinal)
            .Select(f => new { File = Path.GetFileName(f.Key), Hash = Fingerprint(f.Value) }).ToArray();
        var fingerprint = Fingerprint(new { metadataFingerprint, configHashes, reviewedHashes, contracts, EffectiveModules = overrides.Modules.OrderBy(x => x.Key, StringComparer.Ordinal).ToArray(), EffectiveArtifacts = overrides.Artifacts.OrderBy(x => x.Key, StringComparer.Ordinal).ToArray(), Prepared = prepared.OrderBy(p => p.ModuleId, StringComparer.Ordinal).ThenBy(p => p.ArtifactType, StringComparer.Ordinal), entries, Symbols = symbols.Entries.OrderBy(s => s.SymbolId, StringComparer.Ordinal), templateHashes, relocationImports, _templates.Version });
        return new(fingerprint, entries, symbols.Entries.OrderBy(s => s.SymbolId, StringComparer.Ordinal).ToArray(), diagnostics, relocationImports);
    }

}
