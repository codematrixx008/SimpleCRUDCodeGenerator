using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Templating;

internal static class Dec01DepartmentGridModelChecks
{
    public static void Run(string root)
    {
        var server = Path.Combine(root, "Server");
        var fixtures = Path.Combine(root, "tests", "fixtures", "dec01-department");
        var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(fixtures, "department.grid.snapshot.json")))!;
        var registrations = new ReactListTargetProvider(server);
        var resolver = new ReactListResolver(registrations);
        var listRequest = new GenerationRequest(1100, 1101, "dec01-offline-fixture-revision");
        var detailRequest = listRequest with { ChildTabId = 1102 };
        var document = snapshot.Document;
        var listModel = resolver.Resolve(snapshot, listRequest);
        var review = GridSchemaReview.Render(snapshot, listModel);
        Require(review.FieldCount == 6 && review.OriginalContent is null, "Six committed grid columns, review only");
        using var json = JsonDocument.Parse(review.Content);
        Require(json.RootElement.GetProperty("reviewOnly").GetBoolean(), "Review only marker");
        Require(json.RootElement.GetProperty("AppGridColumns").EnumerateArray().Select(c => c.GetProperty("ColumnID").GetInt32()).SequenceEqual(Enumerable.Range(83801, 6)), "Grid column order");
        var changed = snapshot with { Document = document with { AppGridColumns = document.AppGridColumns.Select(c => c.ColumnID == 83802 ? c with { ColumnWidth = 180, IsHidden = true, Pinned = "left" } : c).Reverse().ToArray() } };
        var changedReview = GridSchemaReview.Render(changed, resolver.Resolve(changed, listRequest));
        using var changedJson = JsonDocument.Parse(changedReview.Content);
        var name = changedJson.RootElement.GetProperty("AppGridColumns").EnumerateArray().Single(c => c.GetProperty("ColumnID").GetInt32() == 83802);
        Require(name.GetProperty("ColumnWidth").GetInt32() == 180 && name.GetProperty("IsHidden").GetBoolean() && name.GetProperty("Pinned").GetString() == "left", "Preserve committed settings");
        Reject(() => resolver.Resolve(snapshot, listRequest with { ExpectedRevision = "stale" }), "STALE_REVISION");
        Reject(() => resolver.Resolve(snapshot with { Document = document with { AppGrids = [..document.AppGrids, document.AppGrids[0]] } }, listRequest), "LIST_GRID_MISSING");
        Reject(() => resolver.Resolve(snapshot with { Document = document with { AppGridSources = [document.AppGridSources[0] with { SourceID = 999 }] } }, listRequest), "LIST_GRID_SOURCE");
        Reject(() => resolver.Resolve(snapshot with { Document = document with { AppGridColumns = document.AppGridColumns.Where(c => c.ColumnID != 83801).ToArray() } }, listRequest), "LIST_GRID_COLUMNS");
        Reject(() => resolver.Resolve(snapshot with { Document = document with { AppGridColumns = document.AppGridColumns.Select(c => c with { ColumnOrder = 0 }).ToArray() } }, listRequest), "LIST_GRID_COLUMNS");
        var invalidSettings = snapshot with { Document = document with { AppGridColumns = document.AppGridColumns.Select(c => c with { ColumnWidth = 0 }).ToArray() } };
        Reject(() => GridSchemaReview.Render(invalidSettings, resolver.Resolve(invalidSettings, listRequest)), "GRID_REVIEW_METADATA");
        var flat = snapshot with { Document = document with { AppLayoutMappings = document.AppLayoutMappings.Select(l => l.TabID == 1101 ? l with { ParentLayoutID = 900004 } : l).ToArray() } };
        Reject(() => resolver.Resolve(flat, listRequest), "INVALID_LAYOUT");

        var targets = new TypeScriptModelTargetProvider(server);
        var engine = new ScribanTemplateEngine(new TemplateRepository(server));
        var modelResolver = new TypeScriptModelResolver(targets);
        var model = modelResolver.Resolve(snapshot, detailRequest);
        var modelText = new TypeScriptModelRenderer(engine).Render(model);
        var planner = new GenerationPlanner(server, registrations, new TargetContractProvider(server), new TemplateRepository(server));
        var listPlan = planner.Build([new("departments", "ReactList", listModel)], "dec01-grid-fixture");
        var listText = new ReactListRenderer(engine).Render(listModel with { PlannedImports = listPlan.Artifacts.Single(a => a.Action == "Generate").Imports });
        var registration = registrations.Resolve(8380);
        var idsText = new ReviewedModuleRenderer(engine).Render("departments.Ids", new("Department", "ptsOffice.Api",
            new Dictionary<string, string>(), new Dictionary<string, string>(), registration.ServerModuleNamespace,
            registration, targets.Resolve(8380)), CancellationToken.None);
        var comparison = new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName));
        var output = Path.Combine(root, "generated", "dec01-native");
        Directory.CreateDirectory(output);
        foreach (var item in new[] { ("DepartmentModel.ts", "model/DepartmentModel.ts", modelText), ("DepartmentList.tsx", "pages/DepartmentList.tsx", listText) })
        {
            Require(Normalize(item.Item3) == Normalize(comparison.ReadDec01DepartmentPreview("client/src/modules/departments/" + item.Item2).Content), "Latest " + item.Item1 + " parity");
            File.WriteAllText(Path.Combine(output, item.Item1), item.Item3);
        }
        Require(Normalize(idsText) == Normalize(File.ReadAllText(Path.Combine(fixtures, "ids.reference.ts"))), "Latest ID exports");
        File.WriteAllText(Path.Combine(output, "ids.ts"), idsText);
        File.WriteAllText(Path.Combine(output, "grid-1011.schema.json"), review.Content);
        Console.WriteLine("PASS native Department Grid metadata, model/List/IDs parity and invalid snapshot guards.");
    }

    private static string Normalize(string value) => value.Replace("\r\n", "\n").TrimEnd() + "\n";
    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }
    private static void Reject(Action action, string code)
    {
        try { action(); }
        catch (GenerationException ex) when (ex.Code == code) { return; }
        throw new InvalidOperationException("Expected diagnostic " + code);
    }
}
