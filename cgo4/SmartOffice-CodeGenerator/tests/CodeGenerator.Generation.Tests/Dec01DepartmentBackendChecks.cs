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
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

internal static class Dec01DepartmentBackendChecks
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
        var modelResolver = new TypeScriptModelResolver(modelTargets);
        var planner = new GenerationPlanner(server, registrations, targets, templates);
        var catalog = new ReviewedArtifactCatalog(new TestEnvironment(server), registrations);
        var modules = new ModuleArtifactService(catalog, new ReviewedModuleRenderer(engine), engine, baseline,
            new ModuleFieldContractResolver(modelTargets, modelResolver), registrations, modelTargets, new SqlPhysicalContractProvider(server));
        using var capture = planner.CaptureInputs();
        var plan = planner.Build([], "dec01-backend-fixture", new PathOverrides(new(), new()));
        var types = Dec01DepartmentBackendReview.ArtifactTypes();
        modules.ValidateSelection([selection], types);
        var selected = modules.Expand(types);
        var snapshots = new Dictionary<int, FormSchemaSnapshot> { [1100] = snapshot };
        var preflight = modules.PlanAdditions(plan, [selection], selected, dec01BackendReview: true);
        var result = modules.Render(new(plan, []), snapshots, [selection], selected, planner.Contracts(), default, dec01BackendReview: true);
        DependencyGraph.ValidateRenderedPlan(preflight, result.Plan, result.Artifacts.Select(a => a.RelativePath));
        var reviewed = Dec01DepartmentBackendReview.Compare(result.Artifacts, baseline);
        Require(reviewed.Count == 11, "Eleven exact review paths");
        foreach (var artifact in reviewed)
        {
            var generated = CSharpSyntaxTree.ParseText(artifact.Content).GetRoot().NormalizeWhitespace(eol: "\n").ToFullString();
            var original = CSharpSyntaxTree.ParseText(artifact.OriginalContent!).GetRoot().NormalizeWhitespace(eol: "\n").ToFullString();
            Require(generated == original, "Latest C# parity: " + artifact.RelativePath);
            Require(!artifact.Content.Contains("DepartmentOptionsRequest") && !artifact.Content.Contains("DepartmentOptionsResult"), "Retired types excluded");
        }
        Require(!result.Plan.Artifacts.Where(a => a.Action == "Generate").Any(a =>
            (a.FileDependencies ?? []).Any(p => p.EndsWith("DepartmentOptionsRequest.cs", StringComparison.Ordinal))), "Retired dependency excluded");
        Reject(() => Dec01DepartmentBackendReview.Compare(reviewed.Skip(1).ToArray(), baseline), "DEC01_BACKEND_REVIEW_SCOPE");
        Reject(() => Dec01DepartmentBackendReview.Compare(reviewed.Select((a, i) => i == 0 ? a with { RelativePath = "server/ptsOffice.Api/Program.cs" } : a).ToArray(), baseline), "DEC01_BACKEND_REVIEW_SCOPE");
        Reject(() => baseline.ReadDec01DepartmentPreview(Dec01DepartmentBackendReview.Prefix + "Models/Requests/DepartmentOptionsRequest.cs"), "BASELINE_FILE");
        Reject(() => modules.PlanAdditions(plan, [selection], modules.Expand(["CSharpModule"]), dec01BackendReview: true), "DEC01_BACKEND_REVIEW_SCOPE");
        var legacy = modules.Render(new(plan, []), snapshots, [selection], selected, planner.Contracts(), default).Artifacts;
        Require(legacy.Single(a => a.RelativePath.EndsWith("DepartmentsController.cs", StringComparison.Ordinal)).Content.Contains("DepartmentOptionsRequest"), "Legacy endpoint unchanged");
        Reject(() => modules.Render(new(plan, []), snapshots, [selection with { ExpectedRevision = "stale" }], selected, planner.Contracts(), default, dec01BackendReview: true), "STALE_REVISION");
        var sql = new SqlGenerationService(new SqlGenerationResolver(registrations, modelResolver, new SqlPhysicalContractProvider(server)), new SqlGenerationRenderer(engine), baseline);
        var table = sql.PreviewDec01DepartmentTable(snapshot, selection, default);
        Require(table.RelativePath == "database/Review/Fresh/Tables/011_Department.sql" && table.Content.Contains("ROWVERSION") && table.Diagnostics.Any(d => d.Code == "DEC01_SQL_TABLE_REVIEW_ONLY"), "Fresh SQL DDL review only");
        Reject(() => sql.PreviewDec01DepartmentTable(snapshot, selection with { ExpectedRevision = "stale" }, default), "STALE_REVISION");
        var metadata = sql.PreviewDec01DepartmentMetadata(snapshot, selection, default);
        Require(metadata.RelativePath == "database/Review/Modules/departments/Upgrade/Department_Metadata.sql", "Metadata review path");
        foreach (var expected in new[] { "@ApproveMetadataUpdate bit = 0", "@TargetDatabase sysname = N''", "ExecutionMode = 'Standard'", "ExecutionRouteKey IS NULL", "IsStandardGridSource = 1", "SP_AppDropdownOptions_Get", "usp_Grid_ExecuteCore", "UPDATE dbo.[AppGridColumns]", "UPDATE dbo.[AppLayoutMappings]", "ROLLBACK TRANSACTION", "Layout identities differ" })
            Require(metadata.Content.Contains(expected, StringComparison.Ordinal), "Missing metadata guard: " + expected);
        Require(!metadata.Content.Contains("INSERT dbo.AppTables", StringComparison.Ordinal) &&
            !metadata.Content.Contains("INSERT dbo.AppGrids", StringComparison.Ordinal) &&
            !metadata.Content.Contains("DELETE FROM dbo.AppGridColumns", StringComparison.Ordinal) &&
            !metadata.Content.Contains("CREATE TABLE dbo.Department", StringComparison.Ordinal), "Existing-only SQL review");
        Require(metadata.Diagnostics.Any(d => d.Code == "DEC01_METADATA_MANUAL_ONLY"), "Manual execution boundary");
        Reject(() => sql.PreviewDec01DepartmentMetadata(snapshot, selection with { ExpectedRevision = "stale" }, default), "STALE_REVISION");
        planner.VerifyCapturedInputs();
        foreach (var artifact in reviewed.Append(table).Append(metadata))
        {
            var output = Path.Combine(root, "generated", "dec01-backend-native", artifact.RelativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(output)!);
            File.WriteAllText(output, artifact.Content);
        }
        Console.WriteLine("PASS native fixture C# render, exact review paths, legacy compatibility, stale revisions, physical SQL and same-identity metadata SQL parser. No live SQL or HTTP.");
    }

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
        public string ApplicationName { get; set; } = "Dec01DepartmentBackendChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
