using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Templating;

internal static class GmgPhaseOneChecks
{
    private static void Require(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
    }

    public static void Run(string root)
    {
        var server = Path.Combine(root, "Server");
        var planner = new GenerationPlanner(server, new ReactListTargetProvider(server), new TargetContractProvider(server), new TemplateRepository(server));
        var first = Build("Designation", "designation", 9100, 2501, 1401);
        var second = Build("Grade", "grade", 9200, 2502, 1402);
        foreach (var fixture in new[] { first, second })
        {
            var selection = new ModuleGenerationSelection(fixture.Layout.Document.AppPages[0].PageKey,
                fixture.Layout.Document.AppPages[0].PageID, "fresh-fixture-revision");
            var contract = ModuleContractResolver.Resolve(fixture, selection);
            Require(contract.VisibleFormColumnIds.Length == 2, "Both regular Sections must be read");
            Require(contract.Model.HasRowVersion, "RowVersion physical type must be recognized");
            Require(contract.PendingCapabilities.Length == 0, "Supported standard source has no invented pending capabilities");
            Require(contract.WritableCandidateColumnIds.Length == 2, "Primary key and RowVersion are not writable candidates");
            Require(contract.Model.FormFields.Single(field => field.FieldName == "effectiveDate").DataType == "date", "Retain metadata DataType");
            var plan = planner.PreviewStandardContract(contract);
            Require(plan.ArtifactPaths.Length == 23 && plan.ArtifactPaths.All(path => path.StartsWith("client/src/modules/" + selection.ModuleId + "/") || path.StartsWith("server/ptsOffice.Api/Modules/" + contract.Registration.ServerModuleNamespace + "/")), "Existing planner naming and scope");
            Require(plan.Fingerprint == planner.PreviewStandardContract(ModuleContractResolver.Resolve(fixture, selection)).Fingerprint, "Deterministic contract");
            Reject(() => ModuleContractResolver.Resolve(fixture, selection with { ExpectedRevision = "stale" }), "STALE_REVISION");
            Reject(() => ModuleContractResolver.Resolve(fixture with { PhysicalSourceEligible = false }, selection), "STANDARD_MODULE_CONTRACT");
            var layout = fixture.Layout.Document;
            var moved = layout.AppLayoutMappings.Select(row => row.ColumnID == fixture.Table.PrimaryKeyColumnId + 2 ? row with { ParentLayoutID = 7, RowNo = 2 } : row).ToArray();
            var changed = fixture with { Layout = fixture.Layout with { Document = layout with { AppLayoutMappings = moved } } };
            var updated = ModuleContractResolver.Resolve(changed, selection);
            Require(updated.WritableCandidateColumnIds.SequenceEqual(contract.WritableCandidateColumnIds), "Layout does not redefine persistence membership");
            Require(planner.PreviewStandardContract(updated).Fingerprint != plan.Fingerprint, "Layout changes fingerprint");
        }
        Console.WriteLine("PASS GMG Phase 1: independent committed-shaped contracts, physical fields, deterministic planner and validation (fixture only).");
    }

    private static void Reject(Action operation, string code)
    {
        try { operation(); }
        catch (GenerationException ex) when (ex.Code == code) { return; }
        throw new Exception("Expected rejection: " + code);
    }

    internal static ModuleMetadataSnapshot Build(string name, string module, int tableId, int pageId, int gridId)
    {
        var pk = tableId * 10 + 1;
        var nameId = pk + 1;
        var dateId = pk + 2;
        var parent = pageId * 100;
        var list = parent + 1;
        var detail = parent + 2;
        var table = new AppTable { TableId = tableId, TableName = name, TableLabel = name, PrimaryKeyColumnId = pk, IsStandardGridSource = true };
        AppColumn[] columns = [
            new() { TableId = tableId, ColumnId = pk, ColumnName = "Id", DataType = "integer" },
            new() { TableId = tableId, ColumnId = nameId, ColumnName = "Name", DataType = "text", FieldName = "name", ControlType = "TXT", ColumnHeader = "Name" },
            new() { TableId = tableId, ColumnId = dateId, ColumnName = "EffectiveDate", DataType = "date", FieldName = "effectiveDate", ControlType = "DAT", ColumnHeader = "Effective date" }
        ];
        var document = new DesignerDocument(3, new() { [pageId.ToString()] = "fresh-fixture-revision" },
            [new(pageId, name, name, module, tableId, true, 1, true)],
            new([new(parent, "Parent", "Parent", "Tab", 1, null, null, false, true)],
                [new(list, "List", "List", "List", 1, null, gridId, true, true), new(detail, "Detail", "Detail", "Detail", 2, 1, null, true, true)]),
            [new(501, "main", "Main", "Form", 1, null, 1, false, true, true), new(502, "extra", "Extra", "Form", 1, null, 2, false, true, true)],
            new(columns.Select(c => new DesignerColumn(c.ColumnId, c.TableId)).ToArray()),
            [new(1, "Page", null, pageId, null, null, null, 0, null, null, null, null),
             new(2, "Tab", 1, null, parent, null, null, 0, null, null, null, null),
             new(3, "Tab", 2, null, list, null, null, 0, null, null, null, null),
             new(4, "Tab", 2, null, detail, null, null, 1, null, null, null, null),
             new(7, "Section", 4, null, null, 501, null, 0, 1, 1, 2, 6),
             new(8, "Section", 4, null, null, 502, null, 1, 1, 7, 2, 6),
             new(9, "Control", 7, null, null, null, nameId, 0, 1, 1, 1, 6),
             new(10, "Control", 8, null, null, null, dateId, 0, 1, 1, 1, 6)],
            [], [new(gridId, tableId, pk, detail, 1, "Standard", null)],
            [new(gridId, pk, "Id", 0, true, false, "integer", null, null, null, null, null, false, null, null, null, null),
             new(gridId, nameId, "Name", 1, false, true, "text", null, null, null, null, null, true, null, null, null, null)],
            [new(gridId+2000, gridId, tableId, null, null)], []);
        PhysicalColumnMetadata[] physical = [
            new() { Name = "Id", SqlType = "int", PrimaryKey = true, SingleColumnUnique = true, Identity = true },
            new() { Name = "Name", SqlType = "nvarchar", MaxLength = 200 },
            new() { Name = "EffectiveDate", SqlType = "date", Nullable = true },
            new() { Name = "RowVersion", SqlType = "timestamp" }
        ];
        return new(new(document, columns), table, physical, true);
    }
}
