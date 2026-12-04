using System.Text.Json;
using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Templating;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class Dec01DepartmentReactChecks
{
    public static void Run(string root)
    {
        var server = Path.Combine(root, "Server");
        var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root,
            "tests/fixtures/dec01-department/department.grid.snapshot.json")))!;
        var request = new GenerationRequest(1100, 1102, snapshot.Document.Revisions["1100"]);
        var selection = new ModuleGenerationSelection("departments", request.PageId, request.ExpectedRevision);
        var registrations = new ReactListTargetProvider(server);
        var targets = new TargetContractProvider(server);
        var modelTargets = new TypeScriptModelTargetProvider(server);
        var templates = new TemplateRepository(server);
        var engine = new ScribanTemplateEngine(templates);
        var baseline = new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName));
        var schemaResolver = new FormSchemaResolver(targets, new FormFieldResolver());
        var validator = new FormSchemaValidator();
        var formResolver = new FormTsxResolver(schemaResolver, validator, new FormTsxTargetProvider(server));
        var modelResolver = new TypeScriptModelResolver(modelTargets);
        var listResolver = new ReactListResolver(registrations);
        var detailResolver = new ReactDetailResolver(modelResolver, registrations);
        var planner = new GenerationPlanner(server, registrations, targets, templates);
        var catalog = new ReviewedArtifactCatalog(new TestEnvironment(server), registrations);
        var modules = new ModuleArtifactService(catalog, new ReviewedModuleRenderer(engine), engine, baseline,
            new ModuleFieldContractResolver(modelTargets, modelResolver), registrations, modelTargets, new SqlPhysicalContractProvider(server));
        var schema = schemaResolver.Resolve(snapshot, request);
        var form = formResolver.Resolve(snapshot, request);
        var model = modelResolver.Resolve(snapshot, request);
        var list = listResolver.Resolve(snapshot, request with { ChildTabId = 1101 });
        var detail = detailResolver.Resolve(snapshot, request);
        PreparedArtifact[] prepared = [new("departments", "FormSchema", schema), new("departments", "FormTsx", form),
            new("departments", "TypeScriptModel", model), new("departments", "ReactList", list), new("departments", "ReactDetail", detail)];
        using var capture = planner.CaptureInputs();
        var plan = planner.Build(prepared, "dec01-react-fixture", new PathOverrides(new(), new()));
        PlannedArtifact Planned(string type) => plan.Artifacts.Single(a => a.Action == "Generate" && a.Artifact.ArtifactType == type);
        // Render-only fixture: null repository is never used by these Render methods.
        RenderedArtifact[] core = [
            new GenerationService(null!, schemaResolver, validator, new FormSchemaRenderer(engine, baseline), engine, baseline, new GeneratedSourceValidator()).Render(snapshot, schema, Planned("FormSchema"), default),
            new FormTsxGenerationService(null!, formResolver, new FormTsxRenderer(engine), engine, baseline).Render(snapshot, form, Planned("FormTsx"), default),
            new TypeScriptModelGenerationService(new TypeScriptModelRenderer(engine), engine, baseline).Render(snapshot, model, Planned("TypeScriptModel"), default),
            new ReactListGenerationService(new ReactListRenderer(engine), engine, baseline).Render(snapshot, list, Planned("ReactList"), default),
            new ReactDetailGenerationService(new ReactDetailRenderer(engine), engine, baseline).Render(snapshot, detail, Planned("ReactDetail"), default)
        ];
        var types = Dec01DepartmentReactReview.ArtifactTypes();
        modules.ValidateSelection([selection], types);
        var selected = modules.Expand(types);
        var snapshots = new Dictionary<int, FormSchemaSnapshot> { [1100] = snapshot };
        var preflight = modules.PlanAdditions(plan, [selection], selected, dec01ReactReview: true);
        var result = modules.Render(new(plan, core), snapshots, [selection], selected, planner.Contracts(), default, dec01ReactReview: true);
        DependencyGraph.ValidateRenderedPlan(preflight, result.Plan, result.Artifacts.Select(a => a.RelativePath));
        var reviewed = Dec01DepartmentReactReview.Compare(result.Artifacts, baseline);
        Require(reviewed.Count == 14, "Fourteen exact review paths");
        Require(result.Plan.Artifacts.Single(a => a.Action == "Generate" && a.Artifact.ArtifactType == "Module").FileDependencies!.Contains(Dec01DepartmentReactReview.ToolbarPath), "Toolbar dependency included in preflight and render");
        foreach (var artifact in reviewed.Where(a => a.ArtifactType is not ("FormSchema" or "FormTsx" or "ListHook")))
            Require(Normalize(artifact.Content) == Normalize(artifact.OriginalContent!), "Latest source parity: " + artifact.RelativePath);
        var hook = reviewed.Single(a => a.ArtifactType == "ListHook").Content;
        Require(hook.IndexOf("deleting.current = true;", StringComparison.Ordinal) < hook.IndexOf("await confirmApp(", StringComparison.Ordinal), "Existing deletion race guard retained");
        var legacyModule = modules.Render(new(plan, core), snapshots, [selection], selected, planner.Contracts(), default).Artifacts.Single(a => a.ArtifactType == "Module");
        Require(Normalize(legacyModule.Content) == Normalize(baseline.Read(legacyModule.RelativePath).Content), "Default legacy toolbar behavior unchanged");
        Reject(() => Dec01DepartmentReactReview.Compare(reviewed.Skip(1).ToArray(), baseline), "DEC01_REACT_REVIEW_SCOPE");
        Reject(() => Dec01DepartmentReactReview.Compare(reviewed.Select((a, i) => i == 0 ? a with { RelativePath = "client/src/app/config/sidebarMenu.ts" } : a).ToArray(), baseline), "DEC01_REACT_REVIEW_SCOPE");
        Reject(() => baseline.ReadDec01DepartmentPreview(Dec01DepartmentReactReview.Prefix + "popups/DepartmentManagePopup.tsx"), "BASELINE_FILE");
        Reject(() => schemaResolver.Resolve(snapshot, request with { ExpectedRevision = "stale" }), "STALE_REVISION");
        planner.VerifyCapturedInputs();
        foreach (var artifact in reviewed)
        {
            var output = Path.Combine(root, "generated", "dec01-react-native", artifact.RelativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(output)!);
            File.WriteAllText(output, artifact.Content);
        }
        Console.WriteLine("PASS native fixture React render, reviewed artifact scope, toolbar dependency, legacy parity and comparison guards. No live SQL or HTTP.");
    }

    private static string Normalize(string value) => value.Replace("\r\n", "\n").TrimEnd() + "\n";
    private static void Require(bool condition, string message) { if (!condition) throw new InvalidOperationException(message); }
    private static void Reject(Action action, string code)
    {
        try { action(); }
        catch (GenerationException ex) when (ex.Code == code) { return; }
        throw new InvalidOperationException("Expected diagnostic " + code);
    }
    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "Dec01DepartmentReactChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
