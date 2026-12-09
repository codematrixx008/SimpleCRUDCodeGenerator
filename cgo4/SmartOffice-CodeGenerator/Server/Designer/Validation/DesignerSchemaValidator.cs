using System.Text.Json;
using System.Diagnostics.CodeAnalysis;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Repositories;

namespace CodeGenerator.Api.Services.Designer;

/// <summary>Validates the graph before any SQL write is attempted.</summary>
public sealed class DesignerSchemaValidator
{
    private static void Require([DoesNotReturnIf(false)] bool condition, string message)
    {
        if (!condition) throw new MetadataValidationException(message);
    }

    private static void Unique(IEnumerable<int> ids, string name)
    {
        var values = ids.ToArray();
        Require(values.All(id => id != 0) && values.Distinct().Count() == values.Length,
            $"Invalid or duplicate {name}.");
    }

    private static void RequireRows<T>(IEnumerable<T> rows, string name) where T : class
    {
        Require(rows.All(row => row is not null), $"Null row in {name}.");
    }

    public void Validate(DesignerDocument document)
    {
        Require(document.SchemaVersion == 3, "Unsupported Designer schema version.");
        Require(document.AppPages is not null && document.AppTabs is not null && document.AppSections is not null &&
            document.AppColumns is not null && document.AppLayoutMappings is not null && document.AppLayoutProperties is not null &&
            document.AppGrids is not null && document.AppGridColumns is not null && document.AppGridSources is not null &&
            document.ToolbarActions is not null && document.Revisions is not null, "Incomplete Designer document.");
        var pages = document.AppPages!;
        var tabs = document.AppTabs!;
        var sections = document.AppSections!;
        var layouts = document.AppLayoutMappings!;
        var properties = document.AppLayoutProperties!;
        var grids = document.AppGrids!;
        Require(tabs.Tabs is not null && tabs.ChildTabs is not null && document.AppColumns!.DbColumns is not null,
            "Incomplete definition collections.");
        RequireRows(pages, "AppPages");
        Require(pages.All(p => p.CrudModuleID is null || (p.CrudModuleID > 0 && p.PrimaryTableID > 0)), "A CRUD module association requires positive registered module and table IDs.");
        RequireRows(tabs.Tabs, "parent tabs");
        RequireRows(tabs.ChildTabs, "child tabs");
        RequireRows(sections, "AppSections");
        RequireRows(layouts, "AppLayoutMappings");
        RequireRows(properties, "AppLayoutProperties");
        RequireRows(grids, "AppGrids");
        RequireRows(document.AppColumns!.DbColumns, "AppColumns");
        RequireRows(document.AppGridColumns!, "AppGridColumns");
        RequireRows(document.AppGridSources!, "AppGridSources");
        RequireRows(document.ToolbarActions!, "ToolbarActions");

        Require(document.DeletedPageIDs is not null && document.DeletedPageIDs.All(id => id > 0) &&
            document.DeletedPageIDs.Distinct().Count() == document.DeletedPageIDs.Length &&
            !pages.Any(page => document.DeletedPageIDs.Contains(page.PageID)), "Invalid explicit page deletion scope.");
        Require((pages.Length > 0 || document.DeletedPageIDs.Length > 0) && layouts.Length <= 10000, "No pages or document too large.");
        Require(pages.All(page => !string.IsNullOrWhiteSpace(page.PageName) && page.PageName.Length <= 128 &&
            !string.IsNullOrWhiteSpace(page.PageTitle) && page.PageTitle.Length <= 200 &&
            !string.IsNullOrWhiteSpace(page.PageKey) && page.PageKey.Length <= 128) &&
            pages.Select(page => page.PageKey.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() == pages.Length &&
            pages.Select(page => page.PageName.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() == pages.Length,
            "Missing or duplicate page names or keys.");
        Unique(pages.Select(row => row.PageID), "PageID");
        Unique(tabs.Tabs.Concat(tabs.ChildTabs).Select(row => row.TabID), "TabID");
        Require(tabs.Tabs.Concat(tabs.ChildTabs).All(row =>
            !string.IsNullOrWhiteSpace(row.TabName) && row.TabName.Length <= 128 &&
            !string.IsNullOrWhiteSpace(row.TabTitle) && row.TabTitle.Length <= 200), "Invalid tab name or title.");
        Require(sections.All(row => !string.IsNullOrWhiteSpace(row.SectionName) && row.SectionName.Length <= 100 &&
            !string.IsNullOrWhiteSpace(row.SectionTitle) && row.SectionTitle.Length <= 200), "Invalid section name or title.");
        Unique(sections.Select(row => row.SectionID), "SectionID");
        Unique(layouts.Select(row => row.LayoutID), "LayoutID");
        Unique(properties.Select(row => row.LayoutID), "layout properties");
        Unique(grids.Select(row => row.GridID), "GridID");
        Unique(document.AppGridSources!.Select(row => row.SourceID), "SourceID");
        Unique(document.AppColumns!.DbColumns.Select(row => row.ColumnID), "ColumnID reference");
        Require(document.AppColumns.DbColumns.All(row => row.ColumnID > 0 && row.TableID > 0),
            "Invalid registered column reference.");
        Require(grids.All(row => (row.GridID < 0 || row.GridID is >= 1001 and <= 1999) &&
            row.TableID > 0 && row.RowIdColumnId > 0 && row.SchemaVersion > 0), "Invalid grid identity or revision.");
        Require(sections.Select(row => row.SectionName.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() == sections.Length,
            "Duplicate section keys.");
        Require(layouts.All(row => !string.IsNullOrWhiteSpace(row.ClientKey)) &&
            layouts.Select(row => row.ClientKey).Distinct().Count() == layouts.Length, "Duplicate or missing client keys.");
        var byId = layouts.ToDictionary(row => row.LayoutID);
        var props = properties.ToDictionary(row => row.LayoutID, row => row.Settings);
        Require(properties.Length == layouts.Length && properties.All(row => byId.ContainsKey(row.LayoutID) &&
            row.Settings.ValueKind == JsonValueKind.Object), "Invalid layout settings.");
        var parents = tabs.Tabs.Select(row => row.TabID).ToHashSet();
        var children = tabs.ChildTabs.Select(row => row.TabID).ToHashSet();
        var pageIds = pages.Select(row => row.PageID).ToHashSet();
        var sectionIds = sections.Select(row => row.SectionID).ToHashSet();
        var gridIds = grids.Select(row => row.GridID).ToHashSet();
        var columnIds = document.AppColumns!.DbColumns.Select(row => row.ColumnID).ToHashSet();
        foreach (var row in layouts)
        {
            var parent = row.ParentLayoutID is int id && byId.TryGetValue(id, out var found) ? found : null;
            var identityCount = new[] { row.PageID, row.TabID, row.SectionID, row.ColumnID }.Count(value => value.HasValue);
            var valid = row.LayoutType switch
            {
                "Page" or "Popup" or "Component" or "Drawer" => row.ParentLayoutID is null && row.PageID is int p && pageIds.Contains(p) && identityCount == 1,
                "Tab" when row.TabID is int t && parents.Contains(t) => DesignerRootRules.IsRoot(parent?.LayoutType) && identityCount == 1,
                "Tab" when row.TabID is int t && children.Contains(t) => parent?.TabID is int pt && parents.Contains(pt) && identityCount == 1,
                "Section" => ((parent?.TabID is int ct && children.Contains(ct)) || DesignerRootRules.IsComponent(parent?.LayoutType)) && row.SectionID is int s && sectionIds.Contains(s) && identityCount == 1,
                "Control" => parent?.LayoutType == "Section" && row.ColumnID is int c && columnIds.Contains(c) && identityCount == 1,
                "CustomControl" => parent?.LayoutType == "Section" && identityCount == 0 && props[row.LayoutID].TryGetProperty("CustomControl", out var custom) && custom.ValueKind == JsonValueKind.Object,
                _ => false,
            };
            Require(valid, $"Invalid hierarchy or identity at layout {row.LayoutID}.");
            if (row.LayoutType == "Page")
                Require(layouts.Any(item => item.ParentLayoutID == row.LayoutID && item.LayoutType == "Tab" &&
                    item.TabID is int parentTabId && parents.Contains(parentTabId)),
                    "A Page requires at least one Parent Tab.");
            Require(row.PositionIndex is >= 0, "Invalid layout order.");
            if (DesignerRootRules.IsRoot(row.LayoutType) && props[row.LayoutID].TryGetProperty("LayoutUnits", out var layoutUnits))
                Require(layoutUnits.TryGetInt32(out var pageWidth) && pageWidth is 8 or 12, "Invalid page canvas width.");
            if (DesignerRootRules.IsComponent(row.LayoutType))
            {
                var definition = pages.Single(page => page.PageID == row.PageID);
                Require(!definition.ShowInMenu, "Non-page designs cannot appear in the application menu.");
                var direct = layouts.Where(item => item.ParentLayoutID == row.LayoutID).ToArray();
                Require(!direct.Any(item => item.LayoutType == "Tab") || !direct.Any(item => item.LayoutType == "Section"),
                    "A component must use direct sections or tabs, not both.");
                Require(props[row.LayoutID].TryGetProperty("DesignPurpose", out var purpose) && purpose.ValueKind == JsonValueKind.String &&
                    (purpose.GetString() is "Main" or "AddEdit" or "Search" or "Lookup" or "Preview" or "Custom"), "Select a valid design purpose.");
                if (props[row.LayoutID].TryGetProperty("Presentation", out var presentation))
                {
                    Require(presentation.ValueKind == JsonValueKind.Object, "Invalid presentation settings.");
                    if (presentation.TryGetProperty("Width", out var widthValue))
                        Require(widthValue.ValueKind == JsonValueKind.Number && widthValue.TryGetInt32(out var popupWidth) && popupWidth is >= 240 and <= 2400, "Invalid presentation width.");
                    if (presentation.TryGetProperty("Height", out var height))
                        Require((height.ValueKind == JsonValueKind.String && height.GetString() == "Auto") ||
                            (height.ValueKind == JsonValueKind.Number && height.TryGetInt32(out var fixedHeight) && fixedHeight is >= 120 and <= 2400), "Invalid presentation height.");
                    if (presentation.TryGetProperty("Position", out var position))
                        Require(position.ValueKind == JsonValueKind.String && (position.GetString() is "Center" or "Right"), "Invalid presentation position.");
                    foreach (var key in new[] { "ShowHeader", "ShowFooter", "ShowCloseButton", "CloseOnEscape", "CloseOnOutsideClick" })
                        if (presentation.TryGetProperty(key, out var flag))
                            Require(flag.ValueKind is JsonValueKind.True or JsonValueKind.False, "Invalid presentation flag: " + key);
                }
                if (purpose.GetString() is "Main" or "AddEdit" or "Search" or "Lookup")
                    Require(definition.PrimaryTableID is > 0, "A primary table is required for this design purpose.");
            }
            if (row.LayoutType == "Page" && props[row.LayoutID].TryGetProperty("DesignPurpose", out var pagePurpose) &&
                pagePurpose.ValueKind == JsonValueKind.String && (pagePurpose.GetString() is "Main" or "AddEdit" or "Search" or "Lookup"))
                Require(pages.Single(page => page.PageID == row.PageID).PrimaryTableID is > 0, "A primary table is required.");
            if (row.LayoutType == "CustomControl")
            {
                var customSettings = props[row.LayoutID].GetProperty("CustomControl");
                foreach (var name in new[] { "name", "table", "field", "dataType" })
                    Require(customSettings.TryGetProperty(name, out var field) && field.ValueKind == JsonValueKind.String, "Incomplete custom control definition.");
            }
            if (DesignerRootRules.IsRoot(row.LayoutType) || row.LayoutType == "Tab")
                Require(row.RowNo is null && row.ColumnNo is null && row.RowSpan is null && row.ColSpan is null, "Page and tab placements must not have canvas geometry.");
            if (row.LayoutType is "Section" or "Control" or "CustomControl")
            {
                var root = row;
                var depth = 0;
                while (root.ParentLayoutID is int ancestor)
                {
                    Require(++depth <= 5 && byId.ContainsKey(ancestor), "Invalid layout ancestry.");
                    root = byId[ancestor];
                }
                if (DesignerRootRules.IsComponent(root.LayoutType) && parent?.LayoutType == "Section")
                    Require(sections.Single(section => section.SectionID == parent.SectionID).SectionType == "Form", "Grid sections cannot contain form controls.");
                if (row.LayoutType == "Control" && DesignerRootRules.IsComponent(root.LayoutType))
                {
                    var definition = pages.Single(page => page.PageID == root.PageID);
                    Require(document.AppColumns.DbColumns.Any(column => column.ColumnID == row.ColumnID && column.TableID == definition.PrimaryTableID),
                        "Control does not belong to the primary table.");
                }
                var width = 8;
                if (props[root.LayoutID].TryGetProperty("LayoutUnits", out var units))
                    Require(units.TryGetInt32(out width) && width is 8 or 12, "Invalid canvas width.");
                if (parent?.LayoutType == "Section" && props[parent.LayoutID].TryGetProperty("SectionColumns", out var size))
                    Require(size.TryGetInt32(out width) && width is >= 1 and <= 12, "Invalid inner grid size.");
                Require(row.RowNo is >= 1 && row.ColumnNo is >= 1 && row.RowSpan is >= 1 && row.ColSpan is >= 1 &&
                    (long)row.ColumnNo.Value + row.ColSpan.Value <= width + 1, $"Invalid geometry at layout {row.LayoutID}.");
            }
        }
        Require(layouts.Where(row => row.PageID.HasValue).Select(row => row.PageID!.Value).Order().SequenceEqual(pageIds.Order()) &&
            layouts.Where(row => row.TabID.HasValue).Select(row => row.TabID!.Value).Order().SequenceEqual(parents.Concat(children).Order()) &&
            layouts.Where(row => row.SectionID.HasValue).Select(row => row.SectionID!.Value).Order().SequenceEqual(sectionIds.Order()),
            "Every definition must have exactly one placement.");
        foreach (var group in layouts.Where(row => row.RowNo.HasValue).GroupBy(row => row.ParentLayoutID))
        {
            var ordered = group.ToArray();
            for (var i = 0; i < ordered.Length; i++)
            for (var j = i + 1; j < ordered.Length; j++)
            {
                var a = ordered[i]; var b = ordered[j];
                Require(!(a.RowNo < (long)b.RowNo!.Value + b.RowSpan!.Value && b.RowNo < (long)a.RowNo!.Value + a.RowSpan!.Value &&
                    a.ColumnNo < (long)b.ColumnNo!.Value + b.ColSpan!.Value && b.ColumnNo < (long)a.ColumnNo!.Value + a.ColSpan!.Value),
                    "Overlapping sibling layouts.");
            }
        }
        Require(layouts.GroupBy(row => (row.ParentLayoutID, row.PositionIndex)).All(group => group.Count() == 1),
            "Duplicate sibling layout order.");
        Require(tabs.Tabs.All(row => row.TabType == "Tab" && row.GridID is null) &&
            tabs.ChildTabs.All(row => row.TabType is "List" or "Detail" or "Section") &&
            sections.All(row => row.SectionType is "Form" or "Grid"), "Invalid definition type.");
        Require(tabs.ChildTabs.All(row => row.GridID is null || gridIds.Contains(row.GridID.Value)) &&
            sections.All(row => row.GridID is null || gridIds.Contains(row.GridID.Value)), "Missing grid definition.");
        var referencedGrids = tabs.ChildTabs.Select(row => row.GridID).Concat(sections.Select(row => row.GridID))
            .Where(id => id.HasValue).Select(id => id!.Value).ToHashSet();
        Require(gridIds.SetEquals(referencedGrids), "Unreferenced grid definitions are not part of the page save scope.");
        Require(grids.All(row => row.OpenTabId is null || row.OpenTabId > 0 || children.Contains(row.OpenTabId.Value)),
            "Invalid grid detail target.");
        Require(document.AppGridColumns!.All(row => gridIds.Contains(row.GridID) && row.ColumnID > 0 && row.ColumnOrder >= 0) &&
            document.AppGridColumns.GroupBy(row => (row.GridID, row.ColumnID)).All(group => group.Count() == 1) &&
            document.AppGridColumns.GroupBy(row => (row.GridID, row.ColumnOrder)).All(group => group.Count() == 1), "Invalid grid columns.");
        foreach (var grid in grids)
        {
            Require(document.AppGridColumns.Any(row => row.GridID == grid.GridID && row.ColumnID == grid.RowIdColumnId),
                "The grid must retain its registered row identity column.");
        }
        foreach (var column in document.AppGridColumns)
        {
            Require(!string.IsNullOrWhiteSpace(column.ColumnHeader) && column.ColumnHeader.Length <= 150 &&
                !string.IsNullOrWhiteSpace(column.DisplayType) && column.DisplayType.Length <= 32 &&
                (column.ColumnWidth is null or > 0) && (column.MinWidth is null or > 0) &&
                (column.Align is null or "left" or "center" or "right") &&
                (column.HeaderAlignment?.Length ?? 0) <= 10 &&
                (column.RendererKey?.Length ?? 0) <= 60 &&
                (column.ValueKind?.Length ?? 0) <= 24 &&
                (column.Pinned?.Length ?? 0) <= 10, "Invalid grid column display settings.");
            foreach (var json in new[] { column.OptionsJson, column.FormatJson })
            {
                if (json is null) continue;
                try
                {
                    using var parsed = JsonDocument.Parse(json);
                    Require(parsed.RootElement.ValueKind is JsonValueKind.Object or JsonValueKind.Array,
                        "Grid column JSON must be an object or array.");
                }
                catch (JsonException)
                {
                    throw new MetadataValidationException("Invalid grid column JSON settings.");
                }
            }
        }
        Require(document.AppGridSources!.All(row => gridIds.Contains(row.GridID)) && grids.All(grid =>
            document.AppGridSources.Count(row => row.GridID == grid.GridID && row.ParentSourceId is null && row.TableID == grid.TableID) == 1), "Invalid grid sources.");
        Require(document.AppGridSources.GroupBy(row => (row.GridID, row.TableID)).All(group => group.Count() == 1),
            "Repeated source tables are ambiguous without source-specific grid column identities.");
        var sourceIds = document.AppGridSources.ToDictionary(row => row.SourceID);
        foreach (var source in document.AppGridSources)
        {
            Require(source.TableID > 0, "Invalid grid source table.");
            Require((source.ParentSourceId is null) == (source.RelationId is null) &&
                (source.RelationId is null or > 0), "Invalid grid source relationship.");
            var cursor = source;
            var visitedSources = new HashSet<int> { cursor.SourceID };
            while (cursor.ParentSourceId is int parentId)
            {
                if (!sourceIds.TryGetValue(parentId, out var parent) || parent.GridID != source.GridID || !visitedSources.Add(parentId))
                    throw new MetadataValidationException("Invalid or cyclic grid source ancestry.");
                cursor = parent;
            }
            Require(grids.Any(grid => grid.GridID == source.GridID && grid.TableID == cursor.TableID), "Invalid root grid source.");
        }
        Require(document.ToolbarActions!.All(row => children.Contains(row.ChildTabId) && row.ActionId > 0 && row.ActionOrder >= 0 && row.SectionId is not null && row.SectionId.Length <= 100) &&
            document.ToolbarActions.GroupBy(row => (row.ChildTabId, row.SectionId, row.ActionId)).All(group => group.Count() == 1) &&
            document.ToolbarActions.GroupBy(row => (row.ChildTabId, row.SectionId, row.ActionOrder)).All(group => group.Count() == 1), "Invalid toolbar actions.");
    }
}
