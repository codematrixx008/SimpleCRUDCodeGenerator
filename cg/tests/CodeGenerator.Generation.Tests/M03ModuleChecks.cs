using System.Text.Json;
using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;
using System.IO.Compression;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Templating;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class M03ModuleChecks
{
    public static void Run(string root)
    {
        ProjectPlannerChecks.Run(root);
        var server = Path.Combine(root, "Server");
        var environment = new Environment(server);
        var templates = new TemplateRepository(server);
        var engine = new ScribanTemplateEngine(templates);
        var baseline = new BaselineSourceReader(Directory.GetFiles(Path.Combine(root, "baseline"), "*.zip").Single());
        var catalog = new ReviewedArtifactCatalog(environment);
        var service = new ModuleArtifactService(catalog, new ReviewedModuleRenderer(engine), engine, baseline,
            new CodeGenerator.Api.Generation.Resolvers.ModuleFieldContractResolver(new TypeScriptModelTargetProvider(server),
                new CodeGenerator.Api.Generation.Resolvers.TypeScriptModelResolver(new TypeScriptModelTargetProvider(server))), new ReactListTargetProvider(server), new TypeScriptModelTargetProvider(server), new SqlPhysicalContractProvider(server));
        var native = JsonSerializer.Deserialize<ProjectGenerationResult>(File.ReadAllText(Path.Combine(root, "generated/native-project-planner/result.json")), new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        var snapshots = new Dictionary<int, FormSchemaSnapshot>();
        var selections = new List<ModuleGenerationSelection>();
        foreach (var module in new[] { "countries", "departments" })
        {
            var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root, "tests/fixtures/react-list", module + ".json")))!;
            var page = snapshot.Document.AppPages.Single().PageID;
            snapshots.Add(page, snapshot);
            selections.Add(new(module, page, snapshot.Document.Revisions[page.ToString()]));
        }
        var planner = new GenerationPlanner(server, new ReactListTargetProvider(server), new TargetContractProvider(server), templates);
        var result = service.Render(native, snapshots, selections, service.Expand(["ReactModule", "CSharpModule"]), planner.Contracts(), default);
        var preflight = service.PlanAdditions(native.Plan, selections, service.Expand(["ReactModule", "CSharpModule"]));
        DependencyGraph.ValidateRenderedPlan(preflight, result.Plan);
        if (result.Artifacts.Count != 59) throw new Exception("Expected ten existing, 47 reviewed module and two registration artifacts.");
        foreach (var artifact in result.Artifacts.Where(a => !GenerationPlanner.SupportedTypes.Contains(a.ArtifactType) && a.ArtifactType is not ("ReactRegistration" or "CSharpRegistration")))
        {
            var expected = baseline.Read(artifact.RelativePath).Content.Replace("\r\n", "\n").TrimEnd() + "\n";
            if (artifact.RelativePath.EndsWith(".cs", StringComparison.Ordinal)
                ? !Microsoft.CodeAnalysis.CSharp.SyntaxFactory.AreEquivalent(Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree.ParseText(artifact.Content).GetRoot(), Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree.ParseText(expected).GetRoot())
                : artifact.Content != expected) throw new Exception("Native reviewed contract parity: " + artifact.RelativePath);
        }
        // A partial selection must not replace the navigation or DI companion.
        var referencePlan = native.Plan with
        {
            Artifacts = native.Plan.Artifacts.Select(a => a with { Action = "Reference" }).ToArray()
        };
        var references = new ProjectGenerationResult(referencePlan, []);
        var country = selections.Single(s => s.ModuleId == "countries");
        var department = selections.Single(s => s.ModuleId == "departments");
        var contracts = planner.Contracts();
        var partial = service.Render(references, snapshots, [country], service.Expand(["Api"]), contracts, default);
        if (partial.Artifacts.Count != 1 || partial.Artifacts.Any(a => a.ArtifactType == "ReactRegistration"))
            throw new Exception("Partial artifact generation must not publish a module registration.");

        var countryReactIds = catalog.Read().Artifacts.Where(a => a.ModuleId == "countries" && !a.Server).Select(a => a.ArtifactId)
            .Concat(GenerationPlanner.SupportedTypes.Select(type => GenerationPlanner.Id("countries", type))).ToArray();
        var departmentServer = service.Render(references, snapshots, [department], service.Expand(["CSharpModule"]), contracts, default, countryReactIds);
        var registration = departmentServer.Artifacts.Single(a => a.ArtifactType == "CSharpRegistration").Content;
        if (registration.Contains("CountryRepository", StringComparison.Ordinal) || !registration.Contains("DepartmentRepository", StringComparison.Ordinal))
            throw new Exception("React ownership must not register an absent C# layer.");

        var countryServerIds = catalog.Read().Artifacts.Where(a => a.ModuleId == "countries" && a.Server).Select(a => a.ArtifactId).ToArray();
        var bothServer = service.Render(references, snapshots, [department], service.Expand(["CSharpModule"]), contracts, default, countryServerIds);
        registration = bothServer.Artifacts.Single(a => a.ArtifactType == "CSharpRegistration").Content;
        if (!registration.Contains("CountryRepository", StringComparison.Ordinal) || !registration.Contains("DepartmentRepository", StringComparison.Ordinal))
            throw new Exception("Regeneration must preserve a complete installed server layer.");

        var relocatedPath = "client/src/modules/countries/pages/custom/CountryList.tsx";
        var relocatedPlan = referencePlan with
        {
            Artifacts = referencePlan.Artifacts.Select(a => a.Artifact.ArtifactId == "countries.ReactList"
                ? a with { Artifact = a.Artifact with { RelativePath = relocatedPath } } : a).ToArray()
        };
        var relocated = service.Render(new(relocatedPlan, []), snapshots, [country], service.Expand(["Module"]), contracts, default);
        if (!relocated.Artifacts.Single().Content.Contains("import('./pages/custom/CountryList')", StringComparison.Ordinal) ||
            !relocated.Plan.Artifacts.Single(a => a.Artifact.ArtifactId == "countries.Module").FileDependencies!.Contains(relocatedPath))
            throw new Exception("Dynamic route import and file dependency must follow the planned destination.");

        var disabledLookup = contracts.Select(c => c.ModuleId == "countries" ? c with
        {
            Operations = c.Operations.ToDictionary(pair => pair.Key, pair => pair.Key == "lookup"
                ? pair.Value with { Enabled = false } : pair.Value, StringComparer.Ordinal)
        } : c).ToArray();
        try
        {
            service.Render(references, snapshots, [country], service.Expand(["Lookup"]), disabledLookup, default);
            throw new Exception("Unreviewed disabled lookup combination was accepted.");
        }
        catch (GenerationException exception) when (exception.Code == "OPERATION_NOT_REVIEWED") { }

        // Current M04 combined export uses the same rendered module result, not historical files.
        var sql = new SqlGenerationService(new SqlGenerationResolver(new ReactListTargetProvider(server),
            new TypeScriptModelResolver(new TypeScriptModelTargetProvider(server)), new SqlPhysicalContractProvider(server)), new SqlGenerationRenderer(engine), baseline);
        var withSql = sql.Render(result, snapshots, selections, default);
        var sqlPlan = SqlGenerationService.PlanAdditions(preflight, sql.Prepare(snapshots, selections, default));
        DependencyGraph.ValidateRenderedPlan(sqlPlan, withSql.Plan);
        var preflightCurated = WorkspaceGenerationSource.Combine(new ProjectSkeletonProvider(environment, templates).Plan("SmartOffice", default), new(sqlPlan, []));
        DependencyGraph.ValidateCuratedFiles(preflightCurated.Plan, preflightCurated.Plan.Artifacts.Where(a => a.Action == "Generate").Select(a => a.Artifact.RelativePath));
        try
        {
            DependencyGraph.ValidateRenderedPlan(sqlPlan, withSql.Plan with { Artifacts = withSql.Plan.Artifacts.Where(a => a.Artifact.ArtifactId != "shared.SqlFreshSetup").ToArray() });
            throw new Exception("Renderer omission was accepted.");
        }
        catch (GenerationException exception) when (exception.Code == "PLAN_RENDER_MISMATCH") { }
        var curated = WorkspaceGenerationSource.Combine(new ProjectSkeletonProvider(environment, templates).Plan("SmartOffice", default), withSql);
        DependencyGraph.ValidateCuratedFiles(curated.Plan, curated.Artifacts.Select(a => a.RelativePath));
        if (curated.Artifacts.Count != 1107) throw new Exception("Expected 1,043 skeleton files, 59 module outputs, two shared overlaps and seven SQL outputs.");
        var curatedRepeat = WorkspaceGenerationSource.Combine(new ProjectSkeletonProvider(environment, templates).Plan("SmartOffice", default), sql.Render(result, snapshots, selections.AsEnumerable().Reverse().ToArray(), default));
        if (curated.Plan.Fingerprint != curatedRepeat.Plan.Fingerprint) throw new Exception("Curated project is not deterministic.");
        var curatedBytes = new GeneratedProjectZipWriter(baseline).Create(curated, "CuratedProject");
        using var archive = new ZipArchive(new MemoryStream(curatedBytes), ZipArchiveMode.Read);
        if (archive.Entries.Count != 1108 || archive.GetEntry("database/Review/Fresh/Complete_Setup.sql") is null || archive.GetEntry("database/Review/Upgrade/SelectedModuleMetadata.sql") is null)
            throw new Exception("Curated project ZIP is incomplete.");
        if (archive.Entries.Any(e => e.FullName.StartsWith("client/src/modules/employees/", StringComparison.Ordinal) || e.FullName.StartsWith("server/ptsOffice.Api/Modules/Employees/", StringComparison.Ordinal)))
            throw new Exception("Deferred Employee module must not be generated.");
        try
        {
            DependencyGraph.ValidateCuratedFiles(curated.Plan, curated.Artifacts.Where(a => a.RelativePath != "client/src/modules/countries/ids.ts").Select(a => a.RelativePath));
            throw new Exception("Missing curated dependency was accepted.");
        }
        catch (GenerationException exception) when (exception.Code == "CURATED_DEPENDENCY") { }
        // Operator test runner supplies a new path in its own disposable directory.
        if (System.Environment.GetEnvironmentVariable("M04_CURATED_TEST_ZIP") is { Length: > 0 } exportPath)
        {
            using var stream = new FileStream(exportPath, FileMode.CreateNew, FileAccess.Write, FileShare.None);
            stream.Write(curatedBytes);
        }
        Console.WriteLine("PASS native M04 curated export source fixture: 1,107 artifacts, seven SQL scripts, deterministic plan, missing-file rejection and ZIP.");

        var output = Path.Combine(root, "generated/m03-modules");
        Directory.CreateDirectory(output);
        File.WriteAllText(Path.Combine(output, "result.json"), JsonSerializer.Serialize(result, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
        Console.WriteLine("PASS M03 native: 59 React/.NET artifacts, approved target token/React text parity through the shared Scriban engine.");
    }

    private sealed class Environment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "M03ModuleChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
