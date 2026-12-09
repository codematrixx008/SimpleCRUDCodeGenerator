using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Templating;

var root = Path.GetFullPath(args.Length > 0 ? args[0] : ".");
if (args.Contains("--mpm-identity", StringComparer.Ordinal))
{
    ModuleIdentityChecks.Run(root); return;
}
if (args.Contains("--flp-layout", StringComparer.Ordinal))
{
    await FrameworkLayoutPatternChecks.RunAsync(root); return;
}
if (args.Contains("--gow-crash-child", StringComparer.Ordinal))
{
    GenerationOnlyCrashChecks.RunChild(args[Array.IndexOf(args,"--gow-crash-child")+1]);return;
}
if (args.Contains("--gow-live-sql", StringComparer.Ordinal))
{
    await GenerationOnlyWorkspaceChecks.RunLiveSqlAsync(root);return;
}
if (args.Contains("--gow-performance", StringComparer.Ordinal))
{
    var index=Array.IndexOf(args,"--gow-performance");
    await GenerationOnlyPerformanceChecks.RunAsync(root,Path.GetFullPath(args[index+1]));return;
}
if (args.Contains("--gow-batch2", StringComparer.Ordinal))
{
    await GenerationOnlyRenderingChecks.RunAsync(root);
    return;
}
if (args.Contains("--gow-batch1", StringComparer.Ordinal))
{
    await GenerationOnlyWorkspaceChecks.RunAsync(root);
    return;
}
if (args.Contains("--project-generation", StringComparer.Ordinal))
{
    ProjectGenerationChecks.Run();
    return;
}
if (args.Contains("--preview-staging", StringComparer.Ordinal))
{
    await PreviewStagingChecks.RunAsync();
    return;
}
if (args.Contains("--dne-source-projection", StringComparer.Ordinal))
{
    DneSourceProjectionChecks.Run();
    return;
}
if (args.Contains("--bpe-independent", StringComparer.Ordinal) || args.Contains("--bpe-target-contract", StringComparer.Ordinal))
{
    ExternalBootstrapChecks.Run(args.Contains("--bpe-target-contract", StringComparer.Ordinal));
    return;
}
if (args.Contains("--bpo-copy-core", StringComparer.Ordinal))
{
    BpoCopyCoreChecks.Run(root);
    return;
}
if (args.Contains("--base-project-line-endings", StringComparer.Ordinal))
{
    BaseProjectLineEndingChecks.Run(root);
    return;
}
if (args.Contains("--ac01-grid-identity", StringComparer.Ordinal))
{
    GmgPhaseThreeWorkspaceChecks.RunGridIdentityChecks(root);
    return;
}
if (args.Contains("--ac01-audit-upgrade", StringComparer.Ordinal))
{
    var index = Array.IndexOf(args, "--gmg-phase3-output");
    if (index < 0 || index + 1 >= args.Length) throw new ArgumentException("An existing disposable workspace is required.");
    await GmgPhaseThreeWorkspaceChecks.RunAuditUpgradeAsync(root, Path.GetFullPath(args[index + 1]));
    return;
}
if (args.Contains("--ac01-paired-form", StringComparer.Ordinal))
{
    var index = Array.IndexOf(args, "--gmg-phase3-output");
    if (index < 0 || index + 1 >= args.Length) throw new ArgumentException("A disposable output directory is required.");
    await GmgPhaseThreeWorkspaceChecks.RunPairedFormAsync(root, Path.GetFullPath(args[index + 1]));
    return;
}
if (args.Contains("--ac01-numeric-choice", StringComparer.Ordinal))
{
    Ac01NumericChoiceChecks.Run();
    return;
}
if (args.Contains("--ac01-baseline", StringComparer.Ordinal))
{
    Ac01BaselineChecks.Run(root);
    return;
}
if (args.Contains("--gmg-phase3-guards", StringComparer.Ordinal))
{
    var index = Array.IndexOf(args, "--gmg-phase3-output");
    await GmgPhaseThreeWorkspaceChecks.RunGuardsAsync(root, args[index + 1]);
    return;
}
if (args.Contains("--gmg-phase3-workspace", StringComparer.Ordinal))
{
    var index = Array.IndexOf(args, "--gmg-phase3-output");
    await GmgPhaseThreeWorkspaceChecks.RunAsync(root, index >= 0 ? args[index + 1] : null);
    return;
}
if (args.Contains("--designer-tab-allocation", StringComparer.Ordinal))
{
    DesignerTabAllocationChecks.Run();
    return;
}
if (args.Contains("--gmg-phase2-core", StringComparer.Ordinal))
{
    var outputIndex = Array.IndexOf(args, "--gmg-phase2-output");
    if (outputIndex >= 0 && outputIndex + 1 >= args.Length)
        throw new ArgumentException("--gmg-phase2-output requires a disposable evidence directory.");
    GmgPhaseTwoCoreChecks.Run(root, outputIndex >= 0 ? Path.GetFullPath(args[outputIndex + 1]) : null);
    return;
}
if (args.Contains("--gmg-phase1", StringComparer.Ordinal))
{
    GmgPhaseOneChecks.Run(root);
    return;
}
if (args.Contains("--dec01-standard-fixture", StringComparer.Ordinal))
{
    Dec01StandardModuleChecks.Run(root);
    return;
}
if (args.Contains("--hrms-base-workspace", StringComparer.Ordinal))
{
    await HrmsBaseWorkspaceChecks.RunAsync(root);
    return;
}
if (args.Contains("--department-backup", StringComparer.Ordinal))
{
    Dec01DepartmentIntegrationChecks.Run(root, includeBackupChecks: true);
    return;
}
if (args.Contains("--dec01-department-integration", StringComparer.Ordinal))
{
    Dec01DepartmentIntegrationChecks.Run(root);
    return;
}
if (args.Contains("--dec01-department-backend", StringComparer.Ordinal))
{
    Dec01DepartmentBackendChecks.Run(root);
    return;
}
if (args.Contains("--dec01-department-react", StringComparer.Ordinal))
{
    Dec01DepartmentReactChecks.Run(root);
    return;
}
if (args.Contains("--dec01-department-grid-model", StringComparer.Ordinal))
{
    Dec01DepartmentGridModelChecks.Run(root);
    return;
}
if (args.Contains("--dec01-department", StringComparer.Ordinal))
{
    Dec01DepartmentSchemaChecks.Run(root);
    return;
}
if (args.Contains("--related-sections", StringComparer.Ordinal))
{
    RelatedSectionGenerationChecks.Run(root);
    return;
}
if (args.Contains("--wds-default-setup", StringComparer.Ordinal))
{
    WorkspaceDefaultSetupChecks.Run();
    return;
}
if (args.Contains("--f04-local-setup", StringComparer.Ordinal))
{
    F04LocalSetupChecks.Run();
    return;
}
if (args.Contains("--p14-generic-fixture", StringComparer.Ordinal))
{
    P14GenericFixtureChecks.Run(root);
    return;
}
if (args.Contains("--p13-sql", StringComparer.Ordinal))
{
    P13SqlChecks.Run(root);
    return;
}
if (args.Contains("--m03-safety", StringComparer.Ordinal))
{
    await M03SafetyChecks.RunAsync(root);
    return;
}
if (args.Contains("--m03-foundation", StringComparer.Ordinal))
{
    await M03FoundationChecks.RunAsync(root);
    return;
}
if (args.Contains("--m03-modules", StringComparer.Ordinal))
{
    M03ModuleChecks.Run(root);
    return;
}
if (args.Contains("--workspace", StringComparer.Ordinal))
{
    ProjectPlannerChecks.Run(root);
    await WorkspaceLifecycleChecks.RunAsync(root);
    return;
}
if (args.Contains("--file-planner", StringComparer.Ordinal))
{
    ProjectPlannerChecks.Run(root);
    return;
}
var server = Path.Combine(root, "Server");
var targets = new TargetContractProvider(server);
var engine = new ScribanTemplateEngine(new TemplateRepository(server));
var resolver = new FormSchemaResolver(targets, new FormFieldResolver());
var validator = new FormSchemaValidator();
var filePlanner = new GenerationPlanner(server, new ReactListTargetProvider(server), targets, new TemplateRepository(server));
IReadOnlyList<ResolvedImport> Imports(string module, string type, object model) => filePlanner.Build([new(module, type, model)], "fixture").Artifacts.Single(a => a.Action == "Generate").Imports;
var original = new BaselineSourceReader(Directory.GetFiles(Path.Combine(root, "baseline"), "*.zip").Single());
var renderer = new FormSchemaRenderer(engine, original);
var output = Path.Combine(root, "generated", "native");
Directory.CreateDirectory(output);
void Require(bool condition, string message) { if (!condition) throw new Exception(message); }
void Reject(Action action, string code)
{
    try { action(); }
    catch (GenerationException ex) when (ex.Code == code) { return; }
    throw new Exception("Expected diagnostic " + code);
}
FormSchemaSnapshot Load(string name) => JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root, "tests", "fixtures", "generation", name + ".json")))!;
var request = new GenerationRequest(1, 3, "fixture-revision");
// Native Detail renderer checks: original page/session contract, independent of GridID geometry.
if (args.Contains("--react-detail", StringComparer.Ordinal))
{
    var detailResolver = new ReactDetailResolver(new TypeScriptModelResolver(new TypeScriptModelTargetProvider(server)), new ReactListTargetProvider(server));
    var detailRenderer = new ReactDetailRenderer(engine);
    foreach (var key in new[] { "countries", "departments" })
    {
        var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root, "tests", "fixtures", "react-list", key + ".json")))!;
        var document = snapshot.Document;
        var page = document.AppPages.Single();
        var tab = document.AppTabs.ChildTabs.Single(t => t.TabType == "Detail");
        var detailRequest = new GenerationRequest(page.PageID, tab.TabID, document.Revisions[page.PageID.ToString()]);
        var model = detailResolver.Resolve(snapshot, detailRequest);
        model = model with { PlannedImports = Imports(key, "ReactDetail", model) };
        var code = detailRenderer.Render(model);
        Require(code == detailRenderer.Render(model), key + " deterministic detail output");
        Require(code == original.Read(model.RelativePath).Content.Replace("\r\n", "\n").TrimEnd() + "\n", key + " exact baseline detail parity");
        Reject(() => detailResolver.Resolve(snapshot, detailRequest with { ExpectedRevision = "stale" }), "STALE_REVISION");
        Reject(() => detailResolver.Resolve(snapshot, detailRequest with { ChildTabId = document.AppTabs.ChildTabs.Single(t => t.TabType == "List").TabID }), "INVALID_LAYOUT");
        var firstControl = document.AppLayoutMappings.First(l => l.LayoutType == "Control");
        Reject(() => detailResolver.Resolve(snapshot with { Document = document with { AppLayoutMappings = document.AppLayoutMappings.Where(l => l.LayoutID != firstControl.LayoutID).ToArray() } }, detailRequest), "DETAIL_BINDING_MISMATCH");
        Reject(() => detailResolver.Resolve(snapshot with { Document = document with { AppSections = document.AppSections.Select(s => s with { SectionName = "changed" }).ToArray() } }, detailRequest), "DETAIL_BINDING_MISMATCH");
        var changed = document with
        {
            AppLayoutMappings = document.AppLayoutMappings.Reverse().Select(l => l.LayoutType == "Control" ? l with { RowNo = 10, ColSpan = 2, PositionIndex = 100 - l.PositionIndex } : l).ToArray(),
            AppGrids = [],
            AppGridColumns = [],
            AppGridSources = []
        };
        Require(code == detailRenderer.Render(detailResolver.Resolve(snapshot with { Document = changed }, detailRequest) with { PlannedImports = model.PlannedImports }), key + " geometry and runtime grid independence");
        var destination = Path.Combine(root, "generated", "native-react-detail", key);
        Directory.CreateDirectory(destination);
        File.WriteAllText(Path.Combine(destination, Path.GetFileName(model.RelativePath)), code);
        Console.WriteLine("PASS native React Detail: " + key);
    }
    return;
}
// Native list renderer checks: use registered IDs, not simulated grid IDs.
if (args.Contains("--react-list", StringComparer.Ordinal))
{
    var listResolver = new ReactListResolver(new ReactListTargetProvider(server));
    var listRenderer = new ReactListRenderer(engine);
    foreach (var key in new[] { "countries", "departments" })
    {
        var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root, "tests", "fixtures", "react-list", key + ".json")))!;
        var document = snapshot.Document;
        var page = document.AppPages.Single();
        var tab = document.AppTabs.ChildTabs.Single(t => t.TabType == "List");
        var listRequest = new GenerationRequest(page.PageID, tab.TabID, document.Revisions[page.PageID.ToString()]);
        var model = listResolver.Resolve(snapshot, listRequest);
        model = model with { PlannedImports = Imports(key, "ReactList", model) };
        var code = listRenderer.Render(model);
        Require(code == listRenderer.Render(model), key + " deterministic list output");
        Require(code == original.Read(model.Target.RelativePath).Content.Replace("\r\n", "\n").TrimEnd() + "\n", key + " exact baseline list parity");
        Reject(() => listResolver.Resolve(snapshot, listRequest with { ExpectedRevision = "stale" }), "STALE_REVISION");
        Reject(() => listResolver.Resolve(snapshot, listRequest with { ChildTabId = model.Target.DetailTabId }), "INVALID_LAYOUT");
        var wrongGrid = document with { AppTabs = document.AppTabs with { ChildTabs = document.AppTabs.ChildTabs.Select(t => t.TabID == tab.TabID ? t with { GridID = 1500 } : t).ToArray() } };
        Reject(() => listResolver.Resolve(snapshot with { Document = wrongGrid }, listRequest), "LIST_REGISTRATION_MISMATCH");
        Reject(() => listResolver.Resolve(snapshot with { Document = document with { AppGrids = [] } }, listRequest), "LIST_GRID_MISSING");
        Reject(() => listResolver.Resolve(snapshot with { Document = document with { AppGridSources = [] } }, listRequest), "LIST_GRID_SOURCE");
        Reject(() => listResolver.Resolve(snapshot with { Document = document with { AppGridColumns = [] } }, listRequest), "LIST_GRID_COLUMNS");
        Reject(() => listResolver.Resolve(snapshot with { Document = document with { AppGrids = document.AppGrids.Select(g => g with { OpenTabId = 9999 }).ToArray() } }, listRequest), "LIST_GRID_CONTRACT");
        var changedColumns = document with { AppGridColumns = document.AppGridColumns.Reverse().Select(c => c with { ColumnHeader = "Changed", IsHidden = !c.IsHidden }).ToArray() };
        Require(code == listRenderer.Render(listResolver.Resolve(snapshot with { Document = changedColumns }, listRequest) with { PlannedImports = model.PlannedImports }), key + " runtime schema independence");
        var destination = Path.Combine(root, "generated", "native-react-list", key);
        Directory.CreateDirectory(destination);
        File.WriteAllText(Path.Combine(destination, Path.GetFileName(model.Target.RelativePath)), code);
        Console.WriteLine("PASS native React List: " + key);
    }
    return;
}
// Native TypeScript model test: actual shared Scriban engine, not the offline oracle.
if (args.Contains("--typescript-model", StringComparer.Ordinal))
{
    var modelResolver = new TypeScriptModelResolver(new TypeScriptModelTargetProvider(server));
    var modelRenderer = new TypeScriptModelRenderer(engine);
    var pairDir = Path.Combine(root, "tests", "fixtures", "reference-pair");
    using var cases = JsonDocument.Parse(File.ReadAllText(Path.Combine(pairDir, "cases.json")));
    foreach (var test in cases.RootElement.EnumerateArray())
    {
        var key = test.GetProperty("key").GetString()!;
        var baseCase = key is "countries" or "departments";
        var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(pairDir,
            (baseCase ? "two-page-committed" : key) + ".json")))!;
        var modelRequest = new GenerationRequest(test.GetProperty("pageId").GetInt32(), test.GetProperty("childTabId").GetInt32(),
            test.GetProperty("expectedRevision").GetString()!);
        var model = modelResolver.Resolve(snapshot, modelRequest);
        var code = modelRenderer.Render(model);
        var expected = original.Read(model.Target.RelativePath).Content.Replace("\r\n", "\n").TrimEnd() + "\n";
        Require(code == expected, "Exact native model parity: " + key);
        Require(code == modelRenderer.Render(model), "Deterministic model: " + key);
        var noControls = snapshot with { Document = snapshot.Document with { AppLayoutMappings = snapshot.Document.AppLayoutMappings.Where(p => p.LayoutType != "Control").ToArray() } };
        Require(code == modelRenderer.Render(modelResolver.Resolve(noControls, modelRequest)), "Model independent of form membership: " + key);
        Reject(() => modelResolver.Resolve(snapshot, modelRequest with { ExpectedRevision = "stale" }), "STALE_REVISION");
        var missing = snapshot with { Columns = snapshot.Columns.Where(c => c.ColumnId != model.Target.FormFields[0].ColumnId).ToArray() };
        Reject(() => modelResolver.Resolve(missing, modelRequest), "MODEL_METADATA_MISMATCH");
        var destination = Path.Combine(root, "generated", "native-typescript-model", key);
        Directory.CreateDirectory(destination);
        File.WriteAllText(Path.Combine(destination, Path.GetFileName(model.Target.RelativePath)), code);
        Console.WriteLine("PASS native TypeScript model: " + key);
    }
    Reject(() => modelResolver.Resolve(Load("roles"), request), "MODEL_TARGET_NOT_REVIEWED");
    return;
}
// Focused reference-pair verification: both artifact renderers use the identical saved snapshot.
if (args.Contains("--reference-pair", StringComparer.Ordinal))
{
    var pairDir = Path.Combine(root, "tests", "fixtures", "reference-pair");
    using var cases = JsonDocument.Parse(File.ReadAllText(Path.Combine(pairDir, "cases.json")));
    var pairFormResolver = new FormTsxResolver(resolver, validator, new FormTsxTargetProvider(server));
    var pairFormRenderer = new FormTsxRenderer(engine);
    foreach (var test in cases.RootElement.EnumerateArray())
    {
        var key = test.GetProperty("key").GetString()!;
        var baseCase = key is "countries" or "departments";
        var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(pairDir,
            (baseCase ? "two-page-committed" : key) + ".json")))!;
        var pairRequest = new GenerationRequest(test.GetProperty("pageId").GetInt32(),
            test.GetProperty("childTabId").GetInt32(), test.GetProperty("expectedRevision").GetString()!);
        var expected = test.GetProperty("fields").EnumerateArray().Select(x => x.GetString()).ToArray();
        var schemaModel = resolver.Resolve(snapshot, pairRequest);
        validator.Validate(schemaModel);
        validator.ValidateTarget(schemaModel.Target);
        var formModel = pairFormResolver.Resolve(snapshot, pairRequest);
        Require(schemaModel.Fields.Select(f => f.FieldName).SequenceEqual(expected), key + " schema order");
        Require(formModel.Sections.SelectMany(s => s.Controls).Select(c => c.FieldName).SequenceEqual(expected), key + " form order");
        Require(Path.GetFileName(schemaModel.Target.RelativePath) == test.GetProperty("schema").GetString(), key + " schema target");
        Require(Path.GetFileName(formModel.Target.RelativePath) == test.GetProperty("form").GetString(), key + " form target");
        var schemaCode = renderer.Render(schemaModel);
        var formCode = pairFormRenderer.Render(formModel);
        Require(schemaCode == renderer.Render(schemaModel) && formCode == pairFormRenderer.Render(formModel), key + " deterministic artifacts");
        _ = new GeneratedSourceValidator().Validate(schemaCode, schemaModel);
        if (baseCase)
            Require(FormTsxRenderer.UsesResponsiveFlow(formModel) && FormTsxRenderer.UsesStack(formModel.Sections.Single()) && formModel.Sections.Single().UseBaselineIdentity, key + " baseline wrapper/identity");
        else if (key.EndsWith("explicit-grid", StringComparison.Ordinal))
            Require(formCode.Contains("gridRow: '1 / span 2'") && formCode.Contains("gridColumn: '1 / span 3'"), key + " explicit spans");
        else
            Require(formModel.Sections.Count == 2 && formCode.Contains("gridColumn: '7 / span 6'"), key + " multiple sections");
        Reject(() => resolver.Resolve(snapshot, pairRequest with { ExpectedRevision = "stale" }), "STALE_REVISION");
        Reject(() => pairFormResolver.Resolve(snapshot, pairRequest with { ExpectedRevision = "stale" }), "STALE_REVISION");
        var destination = Path.Combine(root, "generated", "native-reference-pair", key);
        Directory.CreateDirectory(destination);
        File.WriteAllText(Path.Combine(destination, Path.GetFileName(schemaModel.Target.RelativePath)), schemaCode);
        File.WriteAllText(Path.Combine(destination, Path.GetFileName(formModel.Target.RelativePath)), formCode);
        Console.WriteLine("PASS native reference pair: " + key);
    }
    return;
}
var contracts = JsonSerializer.Deserialize<TargetModuleContract[]>(File.ReadAllText(Path.Combine(server, "Templates", "SmartOffice", "targets.json")), new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
foreach (var contract in contracts)
{
    var module = contract.Region is null ? contract.RelativePath.Split('/')[3] : contract.SchemaExport;
    var model = resolver.Resolve(Load(module), request);
    Require(model.Target.SchemaExport == contract.SchemaExport, module + " exact target selection");
    validator.Validate(model); validator.ValidateTarget(model.Target);
    var order = JsonSerializer.Deserialize<string[]>(File.ReadAllText(Path.Combine(root, "tests", "fixtures", "generation", module + ".order.json")))!;
    Require(model.Fields.Select(f => f.FieldName).SequenceEqual(order), module + " field order");
    var content = renderer.Render(model);
    Require(content == renderer.Render(model), module + " deterministic render");
    _ = new GeneratedSourceValidator().Validate(content, model);
    _ = original.Read(model.Target.RelativePath);
    var directory = contract.Region is null ? output : Path.Combine(output, contract.SchemaExport);
    Directory.CreateDirectory(directory);
    File.WriteAllText(Path.Combine(directory, Path.GetFileName(model.Target.RelativePath)), content);
    Console.WriteLine($"PASS native: {module} ({model.Fields.Count} fields)");
}
var dept = Load("departments");
Reject(() => resolver.Resolve(dept, request with { ExpectedRevision = "wrong" }), "STALE_REVISION");
Reject(() => resolver.Resolve(dept, request with { ChildTabId = 2 }), "INVALID_LAYOUT");
var altered = Load("departments");
altered.Columns.First(c => c.FieldName == "code").TableId = 8400;
Reject(() => resolver.Resolve(altered, request), "INVALID_LAYOUT");
altered = Load("departments");
altered.Columns.First(c => c.FieldName == "code").ControlType = "BAD";
Reject(() => resolver.Resolve(altered, request), "FIELD_CONFIGURATION");
altered = Load("departments");
altered.Columns.First(c => c.FieldName == "code").ControlSettingsJson = "{\"Unknown\":true}";
Reject(() => resolver.Resolve(altered, request), "FIELD_CONFIGURATION");
Reject(() => TypeScriptLiteralSerializer.Number("9007199254740993"), "UNSAFE_NUMBER");
Reject(() => TypeScriptLiteralSerializer.Identifier("a;bad"), "INVALID_IDENTIFIER");
Reject(() => targets.Resolve(999999), "TARGET_NOT_REVIEWED");
var employee = Load("EMPLOYEE_FORM_SCHEMA");
var employeeModel = resolver.Resolve(employee, request);
validator.Validate(employeeModel);
Reject(() => validator.Validate(employeeModel with { Fields = employeeModel.Fields.Skip(1).ToArray() }), "REGION_MEMBERSHIP");
var phone = Load("PHONE_FORM_SCHEMA");
phone.Columns.First(c => c.FieldName == "phoneType").OptionsJson = "[\"changed\"]";
Reject(() => validator.Validate(resolver.Resolve(phone, request)), "REGION_DEPENDENCY");
var doc = Load("DOCUMENT_FORM_SCHEMA");
Reject(() => validator.Validate(resolver.Resolve(doc with { Document = doc.Document with { AppLayoutMappings = doc.Document.AppLayoutMappings.Where(p => p.LayoutType != "CustomControl").ToArray() } }, request)), "REGION_MEMBERSHIP");
var security = Load("USER_SECURITY_SCHEMA");
Require(resolver.Resolve(security, request).Target.SchemaExport == "USER_SECURITY_SCHEMA", "Shared-table security resolution");
Reject(() => targets.Resolve(8470), "TARGET_AMBIGUOUS");
var securityNoLabels = security with { Document = security.Document with { AppLayoutProperties = security.Document.AppLayoutProperties.Where(p => p.Settings.TryGetProperty("CustomControl", out _)).ToArray() } };
Reject(() => resolver.Resolve(securityNoLabels, request), "INVALID_LAYOUT");
security.Columns.First(c => c.FieldName == "isActive").IsReadOnly = false;
Reject(() => validator.Validate(resolver.Resolve(security, request)), "REGION_DEPENDENCY");
var directRules = ValidationRuleResolver.Resolve(new CodeGenerator.Api.Models.AppColumn(), "range", JsonSerializer.Deserialize<JsonElement>("{\"min\":1,\"max\":5}"), new Dictionary<int, CodeGenerator.Api.Models.AppColumn>()).ToArray();
Require(directRules.Select(r => r.Rule).SequenceEqual(new[] { "min", "max" }), "Range projection");
Require(TypeScriptLiteralSerializer.Render(new TsString("a\"\n")) == JsonSerializer.Serialize("a\"\n"), "Escaping");
Console.WriteLine("PASS native: stale revision, invalid child, cross-table reference, unsupported alias/settings, safe number and identifier, protected target, escaping.");

// Phase 10: committed geometry, reusable TSX template and target contracts.
var formTargets = new FormTsxTargetProvider(server);
var formResolver = new FormTsxResolver(resolver, validator, formTargets);
var formRenderer = new FormTsxRenderer(engine);
var formOutput = Path.Combine(root, "generated", "native-form-tsx");
Directory.CreateDirectory(formOutput);
FormSchemaSnapshot LoadForm(string name) => JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root, "tests", "fixtures", "form-tsx", name + ".json")))!;
foreach (var name in new[] { "departments", "countries", "roles", "skills", "states", "cities", "departments-explicit-grid", "departments-two-sections" })
{
    var form = formResolver.Resolve(LoadForm(name), request);
    var code = formRenderer.Render(form);
    Require(code == formRenderer.Render(form), "Deterministic form rendering: " + name);
    Require(code.Contains("<BsFieldScope") && code.Contains("<BsSectionForm") && code.Contains("keepMounted"), "Existing UI wrappers: " + name);
    Require(form.Sections.SelectMany(s => s.Controls).All(c => code.Contains("fieldName={" + TypeScriptLiteralSerializer.Quote(c.FieldName) + "}")), "Field placement: " + name);
    if (name.EndsWith("explicit-grid"))
        Require(code.Contains("gridRow: '2 / span 5'") && code.Contains("gridColumn: '3 / span 6'") && code.Contains("gridRow: '1 / span 2'"), "Explicit geometry preserved");
    else if (name.EndsWith("two-sections"))
        Require(form.Sections.Count == 2 && code.Contains("gridColumn: '7 / span 6'") && code.Contains("appSectionId={110202}"), "Two section placement and identity");
    else Require(FormTsxRenderer.UsesResponsiveFlow(form) && FormTsxRenderer.UsesStack(form.Sections.Single()), "Baseline responsive flow: " + name);
    var directory = Path.Combine(formOutput, name);
    Directory.CreateDirectory(directory);
    File.WriteAllText(Path.Combine(directory, Path.GetFileName(form.Target.RelativePath)), code);
    Console.WriteLine("PASS native form TSX: " + name);
}
var formDept = LoadForm("departments");
Reject(() => formResolver.Resolve(formDept, request with { ExpectedRevision = "stale" }), "STALE_REVISION");
var firstField = formDept.Document.AppLayoutMappings.First(p => p.LayoutType == "Control");
FormSchemaSnapshot ChangeFormGeometry(Func<CodeGenerator.Api.Models.Designer.DesignerLayout, CodeGenerator.Api.Models.Designer.DesignerLayout> change) =>
    formDept with { Document = formDept.Document with { AppLayoutMappings = formDept.Document.AppLayoutMappings.Select(p => p.LayoutID == firstField.LayoutID ? change(p) : p).ToArray() } };
Reject(() => formResolver.Resolve(ChangeFormGeometry(p => p with { RowNo = 0 }), request), "FORM_TSX_LAYOUT");
Reject(() => formResolver.Resolve(ChangeFormGeometry(p => p with { RowNo = 2 }), request), "FORM_TSX_LAYOUT");
Reject(() => formResolver.Resolve(ChangeFormGeometry(p => p with { ColSpan = 5 }), request), "FORM_TSX_LAYOUT");
Reject(() => formResolver.Resolve(employee, request), "FORM_TSX_TARGET_NOT_REVIEWED");
Console.WriteLine("PASS native form TSX guards: stale, zero-based, overlap, overflow, authored form.");
