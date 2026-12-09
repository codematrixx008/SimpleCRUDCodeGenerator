using System.Text.Json;
using System.Text.RegularExpressions;
using System.IO.Compression;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Templating;

internal static class P13SqlChecks
{
    public static void Run(string root)
    {
        var server = Path.Combine(root, "Server");
        var resolver = new SqlGenerationResolver(new ReactListTargetProvider(server),
            new TypeScriptModelResolver(new TypeScriptModelTargetProvider(server)), new SqlPhysicalContractProvider(server));
        var repository = new TemplateRepository(server);
        var renderer = new SqlGenerationRenderer(new ScribanTemplateEngine(repository));
        var baseline = new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName));
        var service = new SqlGenerationService(resolver, renderer, baseline);
        var planner = new GenerationPlanner(server, new ReactListTargetProvider(server), new TargetContractProvider(server), repository);
        var original = new ProjectGenerationResult(planner.Build([], "fixture"), []);
        var snapshots = new Dictionary<int, FormSchemaSnapshot>();
        var selections = new List<ModuleGenerationSelection>();
        foreach (var module in new[] { "countries", "departments" })
        {
            var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root, "tests", "fixtures", "react-list", module + ".json")))!;
            var page = snapshot.Document.AppPages.Single();
            var selection = new ModuleGenerationSelection(module, page.PageID, snapshot.Document.Revisions[page.PageID.ToString()]);
            snapshots.Add(page.PageID, snapshot);
            selections.Add(selection);
            var model = resolver.Resolve(module, snapshot, selection);
            var table = renderer.RenderTable(model, default);
            Require(Normalize(table) == Normalize(baseline.Read("database/Tables/" + model.TableFileName).Content), "Physical DDL parity: " + module);
            var grid = renderer.RenderGridMetadata(model, default);
            Require(grid.Contains("BEGIN TRANSACTION;") && grid.Contains("ROLLBACK TRANSACTION;") && grid.Contains("THROW 51001"), "Fresh metadata transaction and duplicate guard");
            Require(model.SeedStatements.Count(s => s.StartsWith("INSERT dbo.AppGridColumns", StringComparison.Ordinal)) == snapshot.Document.AppGridColumns.Length, "Grid column count");
            var changed = snapshot with { Document = snapshot.Document with { AppGridColumns = snapshot.Document.AppGridColumns.Select((c, i) => i == 0 ? c with { ColumnHeader = "Owner's title" } : c).ToArray() } };
            Require(renderer.RenderGridMetadata(resolver.Resolve(module, changed, selection), default).Contains("N'Owner''s title'"), "Unicode literal escaping");
            Require(renderer.RenderTable(resolver.Resolve(module, changed, selection), default) == table, "Presentation metadata must not alter DDL");
            Reject(() => resolver.Resolve(module, snapshot, selection with { ExpectedRevision = "stale" }), "STALE_REVISION");
            var wrongGrid = snapshot with { Document = snapshot.Document with { AppGridSources = [] } };
            Reject(() => resolver.Resolve(module, wrongGrid, selection), "SQL_CONTRACT");
        }
        Require(SqlLiteralSerializer.Text("a\nGO\n:r $(name)").StartsWith("CONVERT(nvarchar(max), 0x", StringComparison.Ordinal), "SQLCMD text isolation");
        Require(SqlLiteralSerializer.Text(null) == "NULL" && SqlLiteralSerializer.Text("O'Brien") == "N'O''Brien'", "Null and apostrophe");
        var result = service.Render(original, snapshots, selections, default);
        var repeat = service.Render(original, snapshots, selections.AsEnumerable().Reverse().ToArray(), default);
        Require(result.Artifacts.Count == 7 && result.Plan.Fingerprint == repeat.Plan.Fingerprint, "Seven deterministic SQL artifacts");
        var single = service.Render(original, snapshots, [selections[0]], default);
        Require(single.Artifacts.Count == 5 && single.Artifacts.Any(a => a.RelativePath == "database/Review/Modules/countries/Fresh/Complete_Setup.sql") &&
            !single.Artifacts.Any(a => a.RelativePath == "database/Review/Fresh/Complete_Setup.sql"), "Single-module bundle cannot replace pair bundle");
        var upgrade = result.Artifacts.Single(a => a.ArtifactType == "SqlMetadataUpgrade").Content;
        Require(upgrade.Contains("SERIALIZABLE") && upgrade.Contains("#DeploymentLayout") && upgrade.Contains("ROLLBACK TRANSACTION") && upgrade.Contains("AppColumnProperties") && upgrade.Contains("AppLayoutProperties"), "Guarded metadata deployment");
        Require(!upgrade.Contains("DELETE FROM", StringComparison.OrdinalIgnoreCase), "No automatic removal");
        var structural = result.Artifacts.Single(a => a.ArtifactType == "SqlStructuralMetadataUpgrade").Content;
        Require(structural.Contains("@ApproveSelectedStructureReplacement bit = 0") && structural.Contains("DELETE FROM dbo.AppGridColumns") && structural.Contains("sp_getapplock"), "Explicitly guarded structural metadata replacement");
        var fresh = result.Artifacts.Single(a => a.ArtifactType == "SqlFreshSetup").Content;
        var pinnedSetup = baseline.Read("database/Utilities/Combined_Setup.sql").Content;
        var generatedTables = result.Artifacts.Where(a => a.ArtifactType == "SqlTable")
            .ToDictionary(a => "Tables/" + Path.GetFileName(a.RelativePath), a => a.Content, StringComparer.Ordinal);
        var assembled = SqlFreshSetupAssembler.Assemble(pinnedSetup, generatedTables, baseline);
        Require(fresh.StartsWith(assembled.TrimEnd(), StringComparison.Ordinal) && fresh.Contains("DELETE FROM dbo.AppGridColumns", StringComparison.Ordinal) && fresh.Contains("Fresh seeded database only", StringComparison.Ordinal), "Generated selected physical tables in pinned setup order then scoped seeded metadata replacement");
        var sections = new Regex(@"(?ms)^-- Source: (?<path>[^\r\n]+)\r?\n(?<body>.*?)(?=^-- Source: |\z)");
        var beforeSections = sections.Matches(pinnedSetup).Cast<Match>().ToArray();
        var afterSections = sections.Matches(assembled).Cast<Match>().ToArray();
        Require(beforeSections.Length == afterSections.Length, "SQL section count unchanged");
        for (var i = 0; i < beforeSections.Length; i++)
        {
            var path = beforeSections[i].Groups["path"].Value;
            Require(path == afterSections[i].Groups["path"].Value, "SQL section order unchanged");
            if (!generatedTables.ContainsKey(path)) Require(beforeSections[i].Value == afterSections[i].Value, "Unselected SQL section changed: " + path);
        }
        Reject(() => SqlFreshSetupAssembler.Assemble(pinnedSetup, new Dictionary<string, string> { ["Tables/missing.sql"] = "SELECT 1;" }, baseline), "SQL_SETUP_SECTION");
        var bytes = new GeneratedProjectZipWriter(baseline).Create(result, "GeneratedFilesOnly");
        using var archive = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read);
        Require(archive.Entries.Count == 8 && archive.Entries.Count(e => e.FullName.EndsWith(".sql", StringComparison.Ordinal)) == 7, "SQL ZIP and manifest");
        Console.WriteLine("PASS: native P13 reviewed SQL table, GridID seed, stale revision, literal escaping, deterministic plan and ZIP.");
    }

    private static string Normalize(string text) => Regex.Replace(Regex.Replace(text, @"(?m)^--[^\r\n]*", ""), @"\s+", "");
    private static void Require(bool value, string message) { if (!value) throw new Exception(message); }
    private static void Reject(Action action, string code)
    {
        try { action(); }
        catch (GenerationException ex) when (ex.Code == code) { return; }
        throw new Exception("Expected " + code);
    }
}
