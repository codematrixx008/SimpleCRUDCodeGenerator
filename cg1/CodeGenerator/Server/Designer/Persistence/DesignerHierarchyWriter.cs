using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Repositories;

/// <summary>Persists definitions, placements and scoped removals in foreign-key order.</summary>
internal static class DesignerHierarchyWriter
{
    public static int Depth(DesignerLayout row, IReadOnlyDictionary<int, DesignerLayout> layouts)
    {
        var depth = 0;
        while (row.ParentLayoutID is int parent)
        {
            if (++depth > 64 || !layouts.TryGetValue(parent, out var next))
                throw new MetadataValidationException("Invalid layout ancestry.");
            row = next;
        }
        return depth;
    }

    public static async Task WriteAsync(DesignerWriteContext db, DesignerDocument document,
        IReadOnlyList<DesignerDocument> previous, IReadOnlySet<int> externalGrids)
    {
        foreach (var page in document.AppPages)
        {
            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.AppPages WHERE PageID = @PageID)
                    UPDATE dbo.AppPages SET PageName = @PageName, PageTitle = @PageTitle, PageKey = @PageKey,
                        PrimaryTableID = @PrimaryTableID, ShowInMenu = @ShowInMenu, SortOrder = @SortOrder, IsActive = @IsActive
                    WHERE PageID = @PageID;
                ELSE
                    INSERT dbo.AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive)
                    VALUES (@PageID, @PageName, @PageTitle, @PageKey, @PrimaryTableID, @ShowInMenu, @SortOrder, @IsActive);
                """, page);
            // The module link is saved in the same transaction as the Page and its layout.
            if (page.CrudModuleID.HasValue)
                await db.ExecuteAsync("UPDATE dbo.AppPages SET CrudModuleID=@CrudModuleID WHERE PageID=@PageID;", page);
        }
        foreach (var tab in document.AppTabs.Tabs.Concat(document.AppTabs.ChildTabs))
        {
            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.AppTabs WHERE TabID = @TabID)
                    UPDATE dbo.AppTabs SET TabName = @TabName, TabTitle = @TabTitle, TabType = @TabType,
                        SortOrder = @SortOrder, FormID = @FormID, GridID = @GridID, IsVisible = @IsVisible, IsActive = @IsActive
                    WHERE TabID = @TabID;
                ELSE
                    INSERT dbo.AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive)
                    VALUES (@TabID, @TabName, @TabTitle, @TabType, @SortOrder, @FormID, @GridID, @IsVisible, @IsActive);
                """, tab);
        }
        foreach (var section in document.AppSections)
        {
            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.AppSections WHERE SectionID = @SectionID)
                    UPDATE dbo.AppSections SET SectionName = @SectionName, SectionTitle = @SectionTitle,
                        SectionType = @SectionType, FormID = @FormID, GridID = @GridID, SortOrder = @SortOrder,
                        IsCollapsible = @IsCollapsible, DefaultExpanded = @DefaultExpanded, IsVisible = @IsVisible
                    WHERE SectionID = @SectionID;
                ELSE
                    INSERT dbo.AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID,
                        SortOrder, IsCollapsible, DefaultExpanded, IsVisible)
                    VALUES (@SectionID, @SectionName, @SectionTitle, @SectionType, @FormID, @GridID,
                        @SortOrder, @IsCollapsible, @DefaultExpanded, @IsVisible);
                """, section);
        }
        var layoutMap = document.AppLayoutMappings.ToDictionary(item => item.LayoutID);
        foreach (var row in document.AppLayoutMappings.OrderBy(item => Depth(item, layoutMap)))
        {
            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID = @LayoutID)
                    UPDATE dbo.AppLayoutMappings SET LayoutType = @LayoutType, ParentLayoutID = @ParentLayoutID,
                        PageID = @PageID, TabID = @TabID, SectionID = @SectionID, ColumnID = @ColumnID,
                        PositionIndex = @PositionIndex, RowNo = @RowNo, ColumnNo = @ColumnNo, RowSpan = @RowSpan, ColSpan = @ColSpan
                    WHERE LayoutID = @LayoutID;
                ELSE
                    INSERT dbo.AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID,
                        ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan)
                    VALUES (@LayoutID, @LayoutType, @ParentLayoutID, @PageID, @TabID, @SectionID,
                        @ColumnID, @PositionIndex, @RowNo, @ColumnNo, @RowSpan, @ColSpan);
                """, row);
        }
        foreach (var property in document.AppLayoutProperties)
        {
            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.AppLayoutProperties WHERE LayoutID = @LayoutID)
                    UPDATE dbo.AppLayoutProperties SET LayoutSettingsJson = @Json WHERE LayoutID = @LayoutID;
                ELSE
                    INSERT dbo.AppLayoutProperties (LayoutID, LayoutSettingsJson) VALUES (@LayoutID, @Json);
                """, new { property.LayoutID, Json = property.Settings.GetRawText() });
        }
        // Omitted pages are outside the save scope. Only placements from included pages may be removed.
        var oldLayouts = previous.SelectMany(item => item.AppLayoutMappings).Distinct().ToDictionary(item => item.LayoutID);
        foreach (var row in oldLayouts.Values.Where(item => !layoutMap.ContainsKey(item.LayoutID))
            .OrderByDescending(item => Depth(item, oldLayouts)))
        {
            await db.ExecuteAsync("""
                DELETE FROM dbo.AppLayoutProperties WHERE LayoutID = @LayoutID;
                DELETE FROM dbo.AppLayoutMappings WHERE LayoutID = @LayoutID;
                """, row);
        }
        foreach (var grid in document.AppGrids.Where(grid => !externalGrids.Contains(grid.GridID)))
            await db.ExecuteAsync("UPDATE dbo.AppGrids SET OpenTabId = @OpenTabId WHERE GridID = @GridID AND (OpenTabId <> @OpenTabId OR (OpenTabId IS NULL AND @OpenTabId IS NOT NULL) OR (OpenTabId IS NOT NULL AND @OpenTabId IS NULL));", grid);
    }

    public static async Task RemoveUnusedDefinitionsAsync(DesignerWriteContext db, DesignerDocument document,
        IReadOnlyList<DesignerDocument> previous)
    {
        var sections = document.AppSections.Select(item => item.SectionID).ToHashSet();
        foreach (var id in previous.SelectMany(item => item.AppSections).Select(item => item.SectionID).Distinct().Where(id => !sections.Contains(id)))
            await db.ExecuteAsync("DELETE FROM dbo.AppSections WHERE SectionID = @Id AND NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings WHERE SectionID = @Id);", new { Id = id });
        var tabs = document.AppTabs.Tabs.Concat(document.AppTabs.ChildTabs).Select(item => item.TabID).ToHashSet();
        var previousTabs = previous.SelectMany(item => item.AppTabs.Tabs.Concat(item.AppTabs.ChildTabs)).Select(item => item.TabID).Distinct().ToArray();
        var previousSections = previous.SelectMany(item => item.AppSections).Select(item => item.SectionID).Distinct().ToArray();
        var previousGrids = previous.SelectMany(item => item.AppGrids).Select(item => item.GridID).Distinct().ToArray();
        foreach (var id in previousTabs.Where(id => !tabs.Contains(id)))
            await db.ExecuteAsync("""
                IF NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings WHERE TabID = @Id)
                BEGIN
                    UPDATE g SET OpenTabId = NULL, SchemaVersion = SchemaVersion + 1
                    FROM dbo.AppGrids g
                    WHERE g.OpenTabId = @Id AND g.GridID IN @Grids
                        AND NOT EXISTS (SELECT 1 FROM dbo.AppTabs t WHERE t.GridID = g.GridID AND t.TabID NOT IN @Tabs)
                        AND NOT EXISTS (SELECT 1 FROM dbo.AppSections s WHERE s.GridID = g.GridID AND s.SectionID NOT IN @Sections);
                    IF EXISTS (SELECT 1 FROM dbo.AppGrids WHERE OpenTabId = @Id)
                        THROW 51010, 'A grid still references the removed tab.', 1;
                    DELETE FROM dbo.ToolbarActions WHERE ChildTabId = @Id;
                    DELETE FROM dbo.AppTabs WHERE TabID = @Id;
                END;
                """, new { Id = id, Grids = previousGrids, Tabs = previousTabs, Sections = previousSections });
    }
}
