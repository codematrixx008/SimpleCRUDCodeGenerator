using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;

/// <summary>Fresh isolated renderer checks. No database or workspace writes.</summary>
internal static class RelatedSectionGenerationChecks
{
    private static JsonElement Json(string value) => JsonDocument.Parse(value).RootElement.Clone();
    private static void Check(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    public static void Run(string root)
    {
        var baseline = new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName));
        var service = new DesignComponentGenerationService(null!, baseline); // pure rendering only, not repository access
        var phone = Child(5002, 8320, "PhoneAddEdit", new[] { (83203, "phoneType", "CMB"), (83204, "fullPhone", "TEL"), (83205, "dial", "CHK"), (83206, "remarks", "TXT") });
        var address = Child(5003, 8330, "AddressAddEdit", new[] { (83303, "addressType", "CMB"), (83304, "completeAddress", "TXA"), (83305, "map", "CHK") });
        foreach (var mode in new[] { "popup", "inline", "inline-outside" })
        {
            var parent = Parent(mode);
            var snapshots = new Dictionary<int, FormSchemaSnapshot> { [1000] = parent, [5002] = phone, [5003] = address };
            var request = new DesignGenerationRequest(1000, 930004, "parent-rev", true);
            var result = RelatedSectionGeneration.Render(snapshots, request, baseline, (snapshot, childRequest) => service.RenderPair(snapshot, childRequest, true));
            Check(result.Artifacts.Length == 8, "Both component pairs, both host patches, dialog adapter and one shared registration are required.");
            var registration = result.Artifacts.Single(a => a.ArtifactType == "RelatedSectionRegistration").Content;
            Check(registration.Contains($"editorMode=\"{mode}\"") && registration.Contains("FormComponent={PhoneAddEditForm}") && registration.Contains("FormComponent={AddressAddEditForm}"), "Registration missing or mode lost.");
            Check(registration.Contains("appSectionId={100204}") && registration.Contains("layoutId={930004}") && registration.Contains("SaveEmployeeFirst"), "Placement or saved-owner guard missing.");
            Check(result.Artifacts.Count(a => a.ArtifactType == "RelatedSectionHost") == 2 && registration.Contains("relatedEditorOptions="), "Host options not registered.");
            Check(registration.Contains("\"allowAdd\":false") && registration.Contains("\"allowDelete\":false") && registration.Contains("\"width\":720") && registration.Contains("\"height\":480") && registration.Contains("\"closeOnEscape\":false"), "Custom host policy was lost.");
            foreach (var form in result.Artifacts.Where(a => a.ArtifactType == "FormTsx"))
            {
                Check(!form.Content.Contains("BsDialogBox") && !form.Content.Contains("isOpen"), "Form must not own the dialog.");
                Check(!form.Content.Contains("-crud-heading") && form.Content.Contains("role=\"group\""), "Header/footer presentation lost.");
                Check(form.Content.IndexOf("role=\"group\"", StringComparison.Ordinal) < form.Content.IndexOf("{form.loading ? (", StringComparison.Ordinal), "No-footer actions must be in the body.");
                Check(form.Content.Contains("CrudSessionProps") && form.Content.Contains("form.save()") && form.Content.Contains("form.cancel") && form.Content.Contains("gridTemplateColumns"), "Host/session/geometry contract missing.");
            }
            try { RelatedSectionGeneration.Render(snapshots, request with { ExpectedRevision = "stale" }, baseline, (snapshot, childRequest) => service.RenderPair(snapshot, childRequest, true)); throw new InvalidOperationException("Stale revision was accepted."); }
            catch (GenerationException ex) { Check(ex.Code == "STALE_REVISION", "Wrong stale revision error."); }
            if (mode == "popup" && Environment.GetEnvironmentVariable("RSG_RENDER_TEST_OUTPUT") is { Length: > 0 } folder)
            {
                foreach (var artifact in result.Artifacts)
                {
                    var path = Path.Combine(folder, artifact.RelativePath);
                    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                    File.WriteAllText(path, artifact.Content);
                }
            }
            Console.WriteLine($"PASS native renderer for both modules: {mode}");
        }
    }

    private static FormSchemaSnapshot Child(int pageId, int tableId, string name, (int Id, string Field, string Alias)[] fields)
    {
        var rootId = pageId * 10;
        var sectionId = pageId * 10 + 1;
        var layouts = new List<DesignerLayout> {
            new(rootId, "Popup", null, pageId, null, null, null, 0, null, null, null, null),
            new(sectionId, "Section", rootId, null, null, sectionId, null, 0, 1, 1, 1, 12)
        };
        layouts.AddRange(fields.Select((f, i) => new DesignerLayout(sectionId + i + 1, "Control", sectionId, null, null, null, f.Id, i, i + 1, 1, 1, 6)));
        var doc = new DesignerDocument(3, new() { [pageId.ToString()] = "child-rev" },
            [new(pageId, name, name, name, tableId, false, 1, true)], new([], []),
            [new(sectionId, "general", "General Information", "Form", null, null, 1, false, true, true)],
            new(fields.Select(f => new DesignerColumn(f.Id, tableId)).ToArray()), layouts.ToArray(),
            [new(rootId, Json("{\"LayoutUnits\":12,\"DesignPurpose\":\"AddEdit\",\"Presentation\":{\"Width\":720,\"Height\":480,\"Position\":\"Right\",\"ShowHeader\":false,\"ShowFooter\":false,\"ShowCloseButton\":false,\"CloseOnEscape\":false,\"CloseOnOutsideClick\":true}}")), new(sectionId, Json("{\"SectionColumns\":12}"))], [], [], [], []);
        return new(doc, fields.Select(f => new AppColumn { ColumnId = f.Id, TableId = tableId, ColumnName = f.Field, FieldName = f.Field, ControlType = f.Alias }).ToArray());
    }

    private static FormSchemaSnapshot Parent(string mode)
    {
        JsonElement Binding(int owner, int target, bool address) => JsonSerializer.SerializeToElement(new
        {
            RelatedGrid = new Dictionary<string, object> { ["ParentColumnID"] = 83701, ["RelatedColumnID"] = owner,
                ["AddEditDesignPageID"] = target, ["EditorMode"] = mode, ["AllowAdd"] = address, ["AllowEdit"] = true,
                ["AllowDelete"] = !address, ["RequireSavedParent"] = true, ["RefreshAfterSave"] = true, ["RefreshAfterDelete"] = true,
                ["OwnerTypeBinding"] = address ? new { RelatedColumnID = 83402, EntityTypeCode = "EMP" } : new { RelatedColumnID = 0, EntityTypeCode = "" } }
        });
        return new(new DesignerDocument(3, new() { ["1000"] = "parent-rev" },
            [new(1000, "Employee", "Employees", "employees", 8370, true, 1, true)], new([], []),
            [new(100204, "employee-phone-numbers", "Phone Numbers", "Grid", null, 1005, 1, true, true, true),
             new(100205, "postal-addresses", "Postal Addresses", "Grid", null, 1006, 2, true, true, true)], new([]),
            [new(910000, "Page", null, 1000, null, null, null, 0, null, null, null, null),
             new(930004, "Section", 910000, null, null, 100204, null, 0, 1, 1, 1, 12),
             new(930005, "Section", 910000, null, null, 100205, null, 1, 2, 1, 1, 12)],
            [new(930004, Binding(83202, 5002, false)), new(930005, Binding(83302, 5003, true))],
            [new(1005, 8320, 83201, null, 1), new(1006, 8330, 83301, null, 1)], [], [], []), []);
    }
}
