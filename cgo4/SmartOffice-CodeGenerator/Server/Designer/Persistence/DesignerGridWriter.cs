using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Repositories;

/// <summary>Writes grid definitions and settings without modifying user preferences.</summary>
internal static class DesignerGridWriter
{
    public static async Task WriteAsync(DesignerWriteContext db, DesignerDocument document,
        IReadOnlyList<DesignerDocument> previous, int[] ownedTabs, int[] ownedSections, IReadOnlySet<int> externalGrids)
    {
        foreach (var grid in document.AppGrids)
        {
            if (externalGrids.Contains(grid.GridID)) continue;
            var old = previous.SelectMany(item => item.AppGrids).FirstOrDefault(item => item.GridID == grid.GridID);
            var columns = document.AppGridColumns.Where(item => item.GridID == grid.GridID).OrderBy(item => item.ColumnID).ToArray();
            var sources = document.AppGridSources.Where(item => item.GridID == grid.GridID).OrderBy(item => item.SourceID).ToArray();
            var oldColumns = previous.SelectMany(item => item.AppGridColumns).Where(item => item.GridID == grid.GridID).Distinct().OrderBy(item => item.ColumnID).ToArray();
            var oldSources = previous.SelectMany(item => item.AppGridSources).Where(item => item.GridID == grid.GridID).Distinct().OrderBy(item => item.SourceID).ToArray();
            var changed = old is null || old != grid || !columns.SequenceEqual(oldColumns) || !sources.SequenceEqual(oldSources);
            if (!changed) continue;
            if (grid.OpenTabId is int openTab && !document.AppTabs.ChildTabs.Any(tab => tab.TabID == openTab) && old?.OpenTabId != openTab)
                throw new MetadataValidationException("A grid navigation target outside the saved design cannot be reassigned.");
            if (old is null)
                await StandardGridSourcePolicy.ValidateNewGridAsync(db, grid, sources);
            if (old is not null)
            {
                if (grid.ExecutionMode != old.ExecutionMode || grid.ExecutionRouteKey != old.ExecutionRouteKey)
                    throw new MetadataValidationException("Existing grid execution routes cannot be changed by the Designer.");
                if (grid.ExecutionMode == "Standard" && (sources.Length != 1 || sources[0].TableID != grid.TableID || sources[0].ParentSourceId is not null || sources[0].RelationId is not null))
                    throw new MetadataValidationException("Standard grids require exactly one root source.");
                // Never silently modify an arbitrary shared grid. A canonical SectionList is the sole editable owner.
                var shared = await db.ScalarAsync<int>("""
                    SELECT (SELECT COUNT(*) FROM dbo.AppTabs WHERE GridID = @GridID AND TabID NOT IN @Tabs)
                         + (SELECT COUNT(*) FROM dbo.AppSections WHERE GridID = @GridID AND SectionID NOT IN @Sections);
                    """, new { grid.GridID, Tabs = ownedTabs, Sections = ownedSections });
                if (shared > 0 && !await CanEditCanonicalGridAsync(db, document, previous, grid))
                    throw new MetadataValidationException("This grid is shared by another design; changes were not saved.");
                if (grid.ExecutionMode == "Standard")
                {
                    // Preserve filters required by committed placements, including unloaded hosts.
                    var required = await db.ScalarAsync<int>("""
                        SELECT COUNT(*) FROM dbo.AppSections s
                        JOIN dbo.AppLayoutMappings l ON l.SectionID=s.SectionID
                        JOIN dbo.AppLayoutProperties lp ON lp.LayoutID=l.LayoutID
                        WHERE s.GridID=@GridID AND JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID') IS NOT NULL
                        AND (ISNULL(TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.RelatedColumnID')),-1) NOT IN @Columns
                        OR (JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.OwnerTypeBinding.RelatedColumnID') IS NOT NULL
                        AND ISNULL(TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.OwnerTypeBinding.RelatedColumnID')),-1) NOT IN @Columns));
                        """, new { grid.GridID, Columns = columns.Select(c => c.ColumnID).DefaultIfEmpty(-1).ToArray() });
                    if (required > 0) throw new MetadataValidationException("Shared grid owner filter columns cannot be removed.");
                }
                if (old.TableID != grid.TableID || old.RowIdColumnId != grid.RowIdColumnId)
                    throw new MetadataValidationException("Changing an existing grid's root table or row identity is not supported.");
            }
            var primaryValid = await db.ScalarAsync<int>("""
                SELECT COUNT(*) FROM dbo.AppTables t INNER JOIN dbo.AppColumns c
                    ON c.TableID = t.TableID AND c.ColumnID = t.PrimaryKeyColumnId
                WHERE t.TableID = @TableID AND c.ColumnID = @RowIdColumnId;
                """, grid);
            if (primaryValid != 1) throw new MetadataValidationException("Invalid grid primary key reference.");
            var saved = grid with { SchemaVersion = old is null ? 1 : checked(old.SchemaVersion + 1) };
            // OpenTabId is populated after tabs exist (the baseline currently has no FK for it).
            await db.ExecuteAsync("""
                IF EXISTS (SELECT 1 FROM dbo.AppGrids WHERE GridID = @GridID)
                    UPDATE dbo.AppGrids SET SchemaVersion = @SchemaVersion WHERE GridID = @GridID;
                ELSE
                    INSERT dbo.AppGrids (GridID, TableID, RowIdColumnId, OpenTabId, SchemaVersion, ExecutionMode, ExecutionRouteKey)
                    VALUES (@GridID, @TableID, @RowIdColumnId, NULL, @SchemaVersion, @ExecutionMode, @ExecutionRouteKey);
                """, saved);
            var sourceById = sources.ToDictionary(row => row.SourceID);
            // A new join must reuse a relation already registered against the same two tables.
            foreach (var source in sources.OrderBy(row => SourceDepth(row, sourceById)))
            {
                if (source.ParentSourceId is not null || source.RelationId is not null)
                {
                    if (!oldSources.Contains(source))
                    {
                        if (source.ParentSourceId is not int parentId || !sourceById.TryGetValue(parentId, out var parent))
                            throw new MetadataValidationException("Invalid joined source parent.");
                        var registered = await db.ScalarAsync<int>("""
                            SELECT COUNT(*) FROM dbo.AppGridSources child
                            INNER JOIN dbo.AppGridSources parent ON parent.SourceID = child.ParentSourceId AND parent.GridID = child.GridID
                            WHERE parent.TableID = @ParentTableID AND child.TableID = @TableID AND child.RelationId = @RelationId;
                            """, new { ParentTableID = parent.TableID, source.TableID, source.RelationId });
                        if (registered == 0) throw new MetadataValidationException("New joined grid sources require a registered relationship.");
                    }
                }
                await db.ExecuteAsync("""
                    IF NOT EXISTS (SELECT 1 FROM dbo.AppGridSources WHERE SourceID = @SourceID)
                        INSERT dbo.AppGridSources (SourceID, GridID, TableID, ParentSourceId, RelationId)
                        VALUES (@SourceID, @GridID, @TableID, @ParentSourceId, @RelationId);
                    """, source);
            }
            foreach (var column in columns)
            {
                var valid = await db.ScalarAsync<int>("""
                    SELECT COUNT(*) FROM dbo.AppColumns c
                    WHERE c.ColumnID = @ColumnID AND EXISTS
                    (
                        SELECT 1 FROM dbo.AppGridSources s WHERE s.GridID = @GridID AND s.SourceID IN @SourceIds AND s.TableID = c.TableID
                    );
                    """, new { column.ColumnID, column.GridID, SourceIds = sources.Select(row => row.SourceID).ToArray() });
                // Existing joined columns may be supported by the target's fixed source mapping.
                if (valid == 0 && !oldColumns.Any(item => item.ColumnID == column.ColumnID))
                    throw new MetadataValidationException("Grid column does not belong to a registered source.");
                await db.ExecuteAsync("""
                    IF EXISTS (SELECT 1 FROM dbo.AppGridColumns WHERE GridID = @GridID AND ColumnID = @ColumnID)
                        UPDATE dbo.AppGridColumns SET ColumnHeader = @ColumnHeader, ColumnOrder = @ColumnOrder,
                            IsHidden = @IsHidden, IsLink = @IsLink, DisplayType = @DisplayType, RendererKey = @RendererKey,
                            ColumnWidth = @ColumnWidth, MinWidth = @MinWidth, Align = @Align, HeaderAlignment = @HeaderAlignment,
                            Searchable = @Searchable, OptionsJson = @OptionsJson, Pinned = @Pinned, ValueKind = @ValueKind, FormatJson = @FormatJson
                        WHERE GridID = @GridID AND ColumnID = @ColumnID;
                    ELSE
                        INSERT dbo.AppGridColumns (GridID, ColumnID, ColumnHeader, ColumnOrder, IsHidden, IsLink,
                            DisplayType, RendererKey, ColumnWidth, MinWidth, Align, HeaderAlignment, Searchable, OptionsJson, Pinned, ValueKind, FormatJson)
                        VALUES (@GridID, @ColumnID, @ColumnHeader, @ColumnOrder, @IsHidden, @IsLink,
                            @DisplayType, @RendererKey, @ColumnWidth, @MinWidth, @Align, @HeaderAlignment, @Searchable, @OptionsJson, @Pinned, @ValueKind, @FormatJson);
                    """, column);
            }
            // Grid settings are a complete snapshot within the verified, non-shared grid scope.
            await db.ExecuteAsync("""
                DELETE FROM dbo.AppGridColumns
                WHERE GridID = @GridID AND ColumnID NOT IN @Columns;
                """, new { grid.GridID, Columns = columns.Select(item => item.ColumnID).ToArray() });
            var removed = oldSources.Where(item => !sources.Any(current => current.SourceID == item.SourceID)).ToArray();
            foreach (var source in removed)
            {
                if (source.ParentSourceId is null) throw new MetadataValidationException("The root source cannot be removed.");
                if (sources.Any(row => row.ParentSourceId == source.SourceID))
                    throw new MetadataValidationException("Remove child sources before removing their parent.");
                var used = await db.ScalarAsync<int>("""
                    SELECT COUNT(*) FROM dbo.AppGridColumns gc INNER JOIN dbo.AppColumns c ON c.ColumnID = gc.ColumnID
                    WHERE gc.GridID = @GridID AND c.TableID = @TableID;
                    """, source);
                if (used > 0 && !sources.Any(row => row.TableID == source.TableID))
                    throw new MetadataValidationException("Remove dependent columns before removing a joined source.");
            }
            var oldSourceById = oldSources.ToDictionary(row => row.SourceID);
            foreach (var source in removed.OrderByDescending(row => SourceDepth(row, oldSourceById)))
            {
                await db.ExecuteAsync("DELETE FROM dbo.AppGridSources WHERE GridID = @GridID AND SourceID = @SourceID;", source);
            }
        }
    }

    // Only a revision-checked, existing canonical definition may update a grid
    // shared exclusively through links to that definition. No legacy/tab or foreign
    // component consumers may be bypassed. All queries run in the save transaction.
    private static async Task<bool> CanEditCanonicalGridAsync(DesignerWriteContext db, DesignerDocument document,
        IReadOnlyList<DesignerDocument> previous, DesignerGrid grid)
    {
        var candidates = (from prior in previous
                          from root in prior.AppLayoutMappings
                          where root.LayoutType == "Component" && root.ParentLayoutID == null && root.PageID != null
                          where prior.AppLayoutProperties.Any(p => p.LayoutID == root.LayoutID &&
                              p.Settings.TryGetProperty("ComponentName", out _) && p.Settings.TryGetProperty("OwningModulePageID", out _))
                          from child in prior.AppLayoutMappings
                          where child.ParentLayoutID == root.LayoutID && child.LayoutType == "Section"
                          where prior.AppSections.Any(s => s.SectionID == child.SectionID && s.GridID == grid.GridID)
                          select (Root: root, Child: child)).ToArray();
        if (candidates.Length != 1) return false;
        var (r, c) = candidates[0];
        if (!document.AppPages.Any(p => p.PageID == r.PageID && p.IsActive && p.PrimaryTableID == grid.TableID) ||
            !document.AppLayoutMappings.Any(l => l.LayoutID == r.LayoutID && l.PageID == r.PageID && l.LayoutType == "Component" && l.ParentLayoutID == null) ||
            !document.AppLayoutMappings.Any(l => l.LayoutID == c.LayoutID && l.ParentLayoutID == r.LayoutID && l.SectionID == c.SectionID && l.LayoutType == "Section") ||
            !document.AppSections.Any(s => s.SectionID == c.SectionID && s.GridID == grid.GridID)) return false;
        return await db.ScalarAsync<int>("""
            SELECT (SELECT COUNT(*) FROM dbo.AppTabs WHERE GridID=@GridID)
                 + (SELECT COUNT(*) FROM dbo.AppSections s WHERE s.GridID=@GridID AND
                    (NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l WHERE l.SectionID=s.SectionID)
                     OR EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l
                       LEFT JOIN dbo.AppLayoutProperties lp ON lp.LayoutID=l.LayoutID
                       WHERE l.SectionID=s.SectionID AND NOT (
                         (s.SectionID=@SectionID AND l.LayoutID=@LayoutID)
                         OR (s.SectionID<>@SectionID AND ISNULL(TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID')),-1)=@PageID)))));
            """, new { grid.GridID, SectionID = c.SectionID, LayoutID = c.LayoutID, PageID = r.PageID }) == 0;
    }

    private static int SourceDepth(DesignerGridSource source, IReadOnlyDictionary<int, DesignerGridSource> sources)
    {
        var depth = 0;
        var visited = new HashSet<int> { source.SourceID };
        while (source.ParentSourceId is int parentId)
        {
            if (!sources.TryGetValue(parentId, out var parent) || !visited.Add(parentId))
                throw new MetadataValidationException("Invalid grid source ancestry.");
            source = parent;
            depth++;
        }
        return depth;
    }
}
