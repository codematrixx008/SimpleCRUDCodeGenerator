using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Generation.Resolvers;

public sealed class FormSchemaResolver(TargetContractProvider targets, FormFieldResolver fields)
{
    public FormSchemaGenerationModel Resolve(FormSchemaSnapshot snapshot, GenerationRequest request, TargetModuleContract? standard = null)
    {
        var d = snapshot.Document;
        GenerationException Invalid(string message) => new("INVALID_LAYOUT", message);
        if (d.SchemaVersion != 3 || request.PageId <= 0 || request.ChildTabId <= 0 || string.IsNullOrEmpty(request.ExpectedRevision) || !d.Revisions.TryGetValue(request.PageId.ToString(), out var revision))
            throw Invalid("A committed design is required.");
        if (revision != request.ExpectedRevision) throw new GenerationException("STALE_REVISION", "Saved design changed. Reload before generation.");
        var page = d.AppPages.SingleOrDefault(p => p.PageID == request.PageId) ?? throw Invalid("Page not found.");
        var root = d.AppLayoutMappings.SingleOrDefault(p => p.PageID == page.PageID && p.LayoutType == "Page" && p.ParentLayoutID is null) ?? throw Invalid("Page root not found.");
        var tab = d.AppTabs.ChildTabs.SingleOrDefault(t => t.TabID == request.ChildTabId && t.TabType == "Detail") ?? throw Invalid("Choose a saved Detail tab.");
        var child = d.AppLayoutMappings.SingleOrDefault(p => p.TabID == tab.TabID && p.LayoutType == "Tab") ?? throw Invalid("Child placement missing.");
        var settings = d.AppLayoutProperties.ToDictionary(p => p.LayoutID, p => p.Settings);
        var tableId = page.PrimaryTableID;
        // Every Page requires an explicit Parent Tab, regardless of its visibility.
        var parent = d.AppLayoutMappings.SingleOrDefault(p => p.LayoutID == child.ParentLayoutID && p.LayoutType == "Tab" && p.ParentLayoutID == root.LayoutID)
            ?? throw Invalid("Parent Tab placement missing. Final Save the normalized Designer hierarchy first.");
        if (!d.AppTabs.Tabs.Any(t => t.TabID == parent.TabID)) throw Invalid("Explicit Parent Tab required.");
        if (settings.TryGetValue(parent.LayoutID, out var parentSettings) && parentSettings.TryGetProperty("TableID", out var table) && table.ValueKind != JsonValueKind.Null)
            tableId = table.GetInt32();
        // ColumnID is globally unique in the installed AppColumns contract and layout references.
        // Reject corrupt snapshots explicitly rather than leaking a ToDictionary exception.
        if (tableId is null or <= 0 || snapshot.Columns.Any(c => c.ColumnId <= 0 || c.TableId <= 0) ||
            snapshot.Columns.Select(c => c.ColumnId).Distinct().Count() != snapshot.Columns.Length ||
            d.AppColumns.DbColumns.Any(c => c.ColumnID <= 0 || c.TableID <= 0) ||
            d.AppColumns.DbColumns.Select(c => c.ColumnID).Distinct().Count() != d.AppColumns.DbColumns.Length)
            throw Invalid("Invalid or duplicate metadata identity in the committed design.");
        var columns = snapshot.Columns.ToDictionary(c => c.ColumnId);
        var refs = d.AppColumns.DbColumns.ToDictionary(c => c.ColumnID, c => c.TableID);
        IEnumerable<DesignerLayout> Children(int id) => d.AppLayoutMappings.Where(p => p.ParentLayoutID == id).OrderBy(p => p.PositionIndex ?? 0).ThenBy(p => p.LayoutID);
        var selectedControls = new List<DesignerLayout>();
        foreach (var sectionPlacement in Children(child.LayoutID))
        {
            var section = d.AppSections.SingleOrDefault(s => s.SectionID == sectionPlacement.SectionID);
            if (sectionPlacement.LayoutType != "Section" || section is null) throw Invalid("Invalid section placement.");
            if (section.SectionType == "Grid") continue;
            if (section.SectionType != "Form") throw Invalid("Unsupported section type.");
            selectedControls.AddRange(Children(sectionPlacement.LayoutID));
        }
        string? VirtualName(DesignerLayout row) => settings.TryGetValue(row.LayoutID, out var config) &&
            config.TryGetProperty("CustomControl", out var custom) && custom.TryGetProperty("field", out var field) && field.ValueKind == JsonValueKind.String
            ? field.GetString() : null;
        var target = standard ?? targets.Resolve(tableId ?? throw Invalid("Source table not found."),
            selectedControls.Where(c => c.LayoutType == "Control").Select(c => c.ColumnID).OfType<int>(),
            selectedControls.Where(c => c.LayoutType == "CustomControl").Select(VirtualName).OfType<string>());
        if (target.TableId != tableId) throw Invalid("Resolved schema belongs to another table.");
        var result = new List<FormFieldGenerationModel>();
        foreach (var control in selectedControls)
        {
            if (control.LayoutType == "CustomControl")
            {
                if (target.Region is null || !settings.TryGetValue(control.LayoutID, out var customSettings) ||
                    !customSettings.TryGetProperty("CustomControl", out var custom) || !custom.TryGetProperty("field", out var field) || field.ValueKind != JsonValueKind.String)
                    throw Invalid("Unbound/virtual controls require an approved target mapping.");
                var virtualField = target.Region.VirtualFields.SingleOrDefault(v => v.FieldName == field.GetString())
                    ?? throw Invalid("Unreviewed virtual field.");
                if (customSettings.TryGetProperty("Label", out var customLabel) && customLabel.ValueKind == JsonValueKind.String && customLabel.GetString() != virtualField.Properties.GetProperty("ColumnHeader").GetString())
                    throw Invalid("Unreviewed virtual-field label override.");
                var properties = (TsObject)FormFieldResolver.Value(virtualField.Properties);
                result.Add(new(0, virtualField.FieldName, result.Count, properties.Properties, null, []));
                continue;
            }
            if (control.LayoutType != "Control" || control.ColumnID is not int id) throw Invalid("Unbound/virtual controls require an approved target mapping.");
            if (!columns.TryGetValue(id, out var column) || column.TableId != tableId || !refs.TryGetValue(id, out var owner) || owner != tableId) throw Invalid($"Invalid source column {id}.");
            var placement = target.Region?.Guards.SingleOrDefault(g => g.ColumnId == id)?.Placement;
            var label = settings.TryGetValue(control.LayoutID, out var config) && config.TryGetProperty("Label", out var labelValue) && labelValue.ValueKind == JsonValueKind.String
                ? labelValue.GetString() : null;
            if (placement is not null)
            {
                if (label != placement.Header || column.ColumnHeader != placement.BaseHeader || column.LabelKey != placement.BaseLabelKey)
                    throw Invalid($"Column {id} requires its reviewed explicit placement label and unchanged base label metadata.");
            }
            else if (label is not null && label != column.ColumnHeader) throw Invalid($"Column {id} has an unreviewed placement label override.");
            var resolved = fields.Resolve(column, result.Count, target, columns);
            if (placement is not null)
                resolved = resolved with { Properties = resolved.Properties.Select(p => p.Name switch
                {
                    "ColumnHeader" => new TsProperty(p.Name, new TsString(placement.Header)),
                    "LabelKey" => new TsProperty(p.Name, new TsString(placement.LabelKey)),
                    _ => p
                }).ToArray() };
            result.Add(resolved);
        }
        return new(target, result);
    }
}
