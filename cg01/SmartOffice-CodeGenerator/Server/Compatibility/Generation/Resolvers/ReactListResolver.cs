using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

public sealed class ReactListResolver(ReactListTargetProvider targets)
{
    public ReactListGenerationModel Resolve(FormSchemaSnapshot snapshot, GenerationRequest request, ReactListTargetContract? standard = null)
    {
        var document = snapshot.Document;
        if (document.SchemaVersion != 3 || request.PageId <= 0 || request.ChildTabId <= 0 ||
            string.IsNullOrWhiteSpace(request.ExpectedRevision) ||
            !document.Revisions.TryGetValue(request.PageId.ToString(), out var revision))
            throw Invalid("A committed page and List tab are required.");
        if (revision != request.ExpectedRevision)
            throw new GenerationException("STALE_REVISION", "Saved design changed. Reload before generation.");
        var page = document.AppPages.SingleOrDefault(p => p.PageID == request.PageId)
            ?? throw Invalid("Page not found.");
        var target = standard ?? targets.Resolve(page.PrimaryTableID ?? throw Invalid("Primary table is missing."));
        if (target.TableId != page.PrimaryTableID) throw Invalid("Resolved List belongs to another table.");
        var root = document.AppLayoutMappings.SingleOrDefault(p => p.PageID == page.PageID && p.LayoutType == "Page" && p.ParentLayoutID is null)
            ?? throw Invalid("Page root missing.");
        var tab = document.AppTabs.ChildTabs.SingleOrDefault(t => t.TabID == request.ChildTabId && t.TabType == "List")
            ?? throw Invalid("Choose a saved List tab.");
        var child = document.AppLayoutMappings.SingleOrDefault(p => p.TabID == tab.TabID && p.LayoutType == "Tab")
            ?? throw Invalid("List placement missing.");
        var parent = document.AppLayoutMappings.SingleOrDefault(p => p.LayoutID == child.ParentLayoutID && p.LayoutType == "Tab" && p.ParentLayoutID == root.LayoutID)
            ?? throw Invalid("Parent placement missing.");
        if (!document.AppTabs.Tabs.Any(t => t.TabID == parent.TabID)) throw Invalid("Explicit Parent Tab required.");
        var settings = document.AppLayoutProperties.SingleOrDefault(p => p.LayoutID == parent.LayoutID)?.Settings;
        if (settings is { } config && config.TryGetProperty("TableID", out var table) && table.ValueKind != JsonValueKind.Null &&
            (table.ValueKind != JsonValueKind.Number || !table.TryGetInt32(out var selectedTable) || selectedTable != target.TableId))
            throw Invalid("Related-module lists are outside current scope.");
        if (document.AppLayoutMappings.Any(p => p.ParentLayoutID == child.LayoutID))
            throw Invalid("The reviewed list is a single page-level grid, not a section or mixed layout.");
        // Existing target hooks, module IDs and SQL executor are tied to the registered identities.
        if (page.PageID != target.PageId || page.PageKey != target.ModuleKey || tab.TabID != target.ListTabId || tab.GridID != target.GridId)
            throw new GenerationException("LIST_REGISTRATION_MISMATCH", "Select the existing registered page/List/GridID. New IDs require a separate target registry and SQL executor update.");
        var detail = document.AppTabs.ChildTabs.SingleOrDefault(t => t.TabID == target.DetailTabId && t.TabType == "Detail");
        if (detail is null || !document.AppLayoutMappings.Any(p => p.TabID == detail.TabID && p.LayoutType == "Tab" && p.ParentLayoutID == parent.LayoutID))
            throw new GenerationException("LIST_NAVIGATION_MISMATCH", "Registered Detail tab must belong to the same Parent Tab.");
        var matchingGrids = document.AppGrids.Where(g => g.GridID == tab.GridID).ToArray();
        if (matchingGrids.Length != 1)
            throw new GenerationException("LIST_GRID_MISSING", "Expected exactly one committed GridID definition.");
        var grid = matchingGrids[0];
        if (grid.TableID != target.TableId || grid.RowIdColumnId != target.RowIdColumnId || grid.OpenTabId != target.DetailTabId || grid.SchemaVersion < 1)
            throw new GenerationException("LIST_GRID_CONTRACT", "Grid table, row identity or open tab differs from the reviewed target.");
        if (standard is not null && (grid.ExecutionMode != "Standard" || grid.ExecutionRouteKey is not null || grid.GridID is < 1042 or > 1999))
            throw Invalid("Standard execution metadata is invalid.");
        var sources = document.AppGridSources.Where(s => s.GridID == grid.GridID).ToArray();
        if (sources.Length != 1 || (standard is null && sources[0].SourceID != target.GridId) || sources[0].TableID != target.TableId || sources[0].ParentSourceId is not null || sources[0].RelationId is not null)
            throw new GenerationException("LIST_GRID_SOURCE", "Only the reviewed single-table runtime source is supported.");
        var columns = document.AppGridColumns.Where(c => c.GridID == grid.GridID).ToArray();
        if (!columns.Any(c => c.ColumnID == grid.RowIdColumnId) || columns.Select(c => c.ColumnID).Distinct().Count() != columns.Length ||
            columns.Select(c => c.ColumnOrder).Distinct().Count() != columns.Length ||
            columns.Any(c => c.ColumnOrder < 0 || !document.AppColumns.DbColumns.Any(d => d.ColumnID == c.ColumnID && d.TableID == target.TableId)))
            throw new GenerationException("LIST_GRID_COLUMNS", "Grid columns must include the registered row ID and belong to the primary table.");
        // Column details and toolbar definitions remain runtime metadata, never emitted as static schema.
        return new(target, grid.GridID, columns.Length);
    }

    private static GenerationException Invalid(string message) => new("INVALID_LAYOUT", message);
}
