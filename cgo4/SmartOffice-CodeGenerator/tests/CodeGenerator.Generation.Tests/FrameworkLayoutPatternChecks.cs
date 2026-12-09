using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Native C# planner + canonical Scriban fixture; no DB or target writes.
internal static class FrameworkLayoutPatternChecks
{
    internal static async Task RunAsync(string root)
    {
        static void Require(bool ok, string label)
        {
            if (!ok) throw new InvalidOperationException(label);
            Console.WriteLine("PASS FLP: " + label);
        }
        static GroupedFormLayout.Row<FormGeometry>[] Plan(int width, bool stack, params FormGeometry[] g) =>
            GroupedFormLayout.Plan(g, width, x => x, x => Array.IndexOf(g, x) + 1, "fixture", stack);
        static bool Spans(GroupedFormLayout.Row<FormGeometry> row, params int[] spans) => row.Columns.Select(x => x.Span).SequenceEqual(spans);
        static void Reject(int width, params FormGeometry[] g)
        {
            try { Plan(width, false, g); }
            catch (InvalidOperationException ex) when (ex.Message.StartsWith("CG_REBUILD_FORM_LAYOUT:") && ex.Message.Contains("layout IDs")) { return; }
            throw new InvalidOperationException("Invalid layout accepted");
        }
        var sameRow = Plan(8, false, new FormGeometry(1, 1, 8, 4), new FormGeometry(1, 5, 2, 4));
        Require(sameRow.Length == 1 && Spans(sameRow[0], 6, 6), "8-column Employee/Addresses unequal heights");
        Require(Spans(Plan(12, false, new FormGeometry(1, 1, 8, 4), new FormGeometry(1, 5, 2, 8))[0], 4, 8), "original 12-column pasted sample");
        Require(Spans(Plan(8, false, new FormGeometry(1, 1, 2, 2), new FormGeometry(1, 3, 1, 6))[0], 3, 9), "unequal widths");
        var multi = Plan(8, false, new FormGeometry(1, 1, 1, 4), new FormGeometry(1, 5, 1, 4), new FormGeometry(5, 1, 3, 8));
        Require(multi.Length == 2 && Spans(multi[0], 6, 6) && Spans(multi[1], 12), "multiple rows, no pixel height or empty vertical rows");
        var stack = Plan(12, true, new FormGeometry(1, 1, 1, 4), new FormGeometry(2, 1, 1, 4), new FormGeometry(3, 1, 1, 4));
        Require(stack.Length == 1 && Spans(stack[0], 4) && stack[0].Columns[0].Items.Length == 3, "original popup partial-width control stack");
        var lanes = Plan(8, false, new FormGeometry(1, 1, 8, 4), new FormGeometry(1, 5, 2, 4), new FormGeometry(3, 5, 2, 4));
        Require(lanes.Length == 1 && Spans(lanes[0], 6, 6) && lanes[0].Columns[1].Rows.Length == 2, "nested lane from overlapping heights");
        var legacy = Plan(12, false, new FormGeometry(1, 1, 1, 6), new FormGeometry(2, 1, 1, 6), new FormGeometry(1, 7, 1, 6), new FormGeometry(4, 7, 1, 6));
        Require(legacy.Length == 1 && Spans(legacy[0], 6, 6) && legacy[0].Columns.All(x => x.Rows.Length == 2), "legacy independent column stacks");
        var partial = Plan(8, false, new FormGeometry(1, 1, 1, 4), new FormGeometry(2, 1, 1, 8));
        Require(partial.Length == 2 && Spans(partial[0], 6) && Spans(partial[1], 12), "partial row boundary");
        Require(Plan(4, true, new FormGeometry(1, 1, 1, 4), new FormGeometry(3, 1, 2, 4))[0].Columns[0].Items.Length == 2, "4-column inner compatibility");
        Reject(8, new FormGeometry(1, 1, 1, 3)); Reject(8, new FormGeometry(1, 2, 1, 4));
        Reject(8, new FormGeometry(1, 1, 2, 4), new FormGeometry(2, 5, 1, 4));
        Reject(8, new FormGeometry(1, 1, 2, 4), new FormGeometry(2, 3, 1, 4));
        Require(true, "fractional, gap, stagger and overlap fail closed");

        var fixture = JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root, "tests/fixtures/ar02-reverse/departments.json")))!;
        var model = GenerationMetadataBuilder.Build(fixture, 1100);
        var detail = model.FormLayout.Sections.Single() with { Geometry = new FormGeometry(1, 1, 8, 4), ChildTabId = model.DetailTabId };
        // Layout fixture only: a synthetic linked placement proves the same generic renderer
        // emits the saved-parent guard and existing related component, not a fake CRUD claim.
        var definition = new SectionGridDefinition(88003, "fixture", 88002, "addresses", "PostalAddressesRelatedSection", 8330, 1006, 83301, 88004);
        var binding = new SectionGridPlacement(88005, 88006, "addresses-fixture", "Addresses", definition,
            model.PrimaryKeyColumnId, 83302, model.Fields.Single(f => f.ColumnId == model.PrimaryKeyColumnId).WireName, "entityId", "popup", 83402, "entityTypeId", "EMP", true, true, true, "Standard", null);
        var related = new FormSectionPlacement(88005, 88006, "addresses-fixture", "Addresses", true, true, true, true, 4, new FormGeometry(1, 5, 2, 4), [], binding, model.DetailTabId);
        var two = model with { FormLayout = new(8, [detail, related]), RelatedSections = [binding] };
        var engine = new ModuleCodeGenerator(Path.Combine(root, "Server"));
        var rendered = await engine.RenderAsync(two);
        var tsx = rendered.Single(f => f.TemplateId == "R05").Content;
        Require(tsx.Split("<BsPageColumn xl={6}>").Length == 3 && tsx.Contains("PostalAddressesRelatedSection") && tsx.Contains("UnavailableOwnerSectionGrid") && tsx.Contains("savedParentId"), "canonical R05 uses two framework columns and owner guard");
        Require(rendered.All(f => !f.RelativePath.EndsWith(".css") && !f.Content.Contains("<style>") && !f.Content.Contains(".generated.css")), "no emitted stylesheets or inline style blocks");
        var independent = new Dictionary<string, string>();
        DetailFormTokenBuilder.Build(model with { FormLayout = new(8, [detail]) }, independent, true);
        Require(independent["detail_form_sections"].Contains("responsive=\"container\"") && independent["detail_form_sections"].Contains("span={6}") && !independent.ContainsKey("detail_form_css"), "independent Add/Edit uses shared planner and existing container props");
        var popup = SectionGridTokenBuilder.Component(new(definition, model, model, "FixtureSectionCrudForm"));
        Require(popup["section_popup_width"] == "\"min(800px,94vw)\"" && !popup.ContainsKey("section_popup_css"), "default popup uses existing props only");
        try { SectionGridTokenBuilder.Component(new(definition, model, model, "FixtureSectionCrudForm", new(Position: "Right"))); }
        catch (InvalidOperationException ex) when (ex.Message.Contains("no generated CSS fallback")) { Require(true, "unsupported popup override rejected"); return; }
        throw new InvalidOperationException("Unsupported popup override accepted");
    }
}
