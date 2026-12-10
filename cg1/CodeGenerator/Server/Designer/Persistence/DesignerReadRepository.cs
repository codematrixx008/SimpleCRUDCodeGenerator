using System.Data;
using System.Security.Cryptography;
using System.Text.Json;
using CodeGenerator.Api.Data;
using CodeGenerator.Api.Models.Designer;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

/// <summary>Reads relational metadata and projects a page-scoped document. No local workspace is involved.</summary>
public sealed class DesignerReadRepository(DbConnectionFactory factory)
{
    public async Task<DesignerPage[]> ListAsync(CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        var pages = (await connection.QueryAsync<DesignerPage>(new CommandDefinition(
            "SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM dbo.AppPages ORDER BY SortOrder, PageID",
            cancellationToken: cancellationToken))).ToArray();
        var bindings = await CrudModuleMetadataRepository.ReadBindingsAsync(connection, null, pages.Select(p => p.PageID).ToArray(), cancellationToken);
        return pages.Select(p => bindings.TryGetValue(p.PageID, out var id) ? p with { CrudModuleID = id } : p).ToArray();
    }

    public async Task<DesignerCatalogEntry[]> ListDesignsAsync(CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await DesignerSchemaPrerequisites.RequireAsync(connection, null, cancellationToken);
        if (connection.State != ConnectionState.Open) await connection.OpenAsync(cancellationToken);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var result = await ReadCatalogAsync(connection, transaction, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return result;
    }

    // Shared catalog projection for a caller-owned consistent metadata transaction.
    internal static async Task<DesignerCatalogEntry[]> ReadCatalogAsync(SqlConnection connection,
        SqlTransaction transaction, CancellationToken cancellationToken)
    {
        const string sql = """
            SELECT p.PageID, p.PageName, p.PageTitle, p.PageKey, p.PrimaryTableID,
                   p.ShowInMenu, p.SortOrder, p.IsActive, l.LayoutID AS RootLayoutID, l.LayoutType,
                   JSON_VALUE(lp.LayoutSettingsJson, '$.DesignPurpose') AS DesignPurpose,
                   TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.OwningModulePageID')) AS OwningModulePageID,
                   JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentName') AS ComponentName,
                   TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.AddEditDesignPageID')) AS AddEditDesignPageID
            FROM dbo.AppPages p
            LEFT JOIN dbo.AppLayoutMappings l ON l.PageID = p.PageID AND l.ParentLayoutID IS NULL
            LEFT JOIN dbo.AppLayoutProperties lp ON lp.LayoutID = l.LayoutID
            ORDER BY p.SortOrder, p.PageID;

            ;WITH CatalogTree AS (
                SELECT PageID AS HostPageID, LayoutID, ParentLayoutID, LayoutType, TabID, SectionID, PositionIndex
                FROM dbo.AppLayoutMappings WHERE ParentLayoutID IS NULL AND PageID IS NOT NULL
                UNION ALL
                SELECT parent.HostPageID, child.LayoutID, child.ParentLayoutID, child.LayoutType,
                       child.TabID, child.SectionID, child.PositionIndex
                FROM dbo.AppLayoutMappings child JOIN CatalogTree parent ON child.ParentLayoutID=parent.LayoutID
                WHERE child.LayoutType IN ('Tab','Row','Section')
            )
            SELECT l.HostPageID, l.LayoutID, l.ParentLayoutID, l.LayoutType, l.PositionIndex,
                   COALESCE(s.SectionTitle,s.SectionName,t.TabTitle,t.TabName,l.LayoutType) AS Name,
                   t.TabType, s.SectionType, COALESCE(s.GridID,t.GridID) AS GridID, g.TableID AS GridTableID,
                   CAST(CASE WHEN JSON_QUERY(lp.LayoutSettingsJson,'$.RelatedGrid') IS NULL THEN 0 ELSE 1 END AS bit) AS HasRelatedGrid,
                   TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID')) AS ComponentDesignPageID,
                   TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.AddEditDesignPageID')) AS AddEditDesignPageID
            FROM CatalogTree l
            LEFT JOIN dbo.AppTabs t ON t.TabID=l.TabID AND l.LayoutType='Tab'
            LEFT JOIN dbo.AppSections s ON s.SectionID=l.SectionID AND l.LayoutType='Section'
            LEFT JOIN dbo.AppGrids g ON g.GridID=COALESCE(s.GridID,t.GridID)
            LEFT JOIN dbo.AppLayoutProperties lp ON lp.LayoutID=l.LayoutID
            WHERE l.ParentLayoutID IS NOT NULL
            ORDER BY l.HostPageID,l.PositionIndex,l.LayoutID OPTION (MAXRECURSION 64);
            """;
        DesignerCatalogEntry[] entries;
        DesignerCatalogNode[] nodes;
        using (var rows = await connection.QueryMultipleAsync(new CommandDefinition(sql, transaction: transaction,
            cancellationToken: cancellationToken)))
        {
            entries = (await rows.ReadAsync<DesignerCatalogEntry>()).ToArray();
            nodes = (await rows.ReadAsync<DesignerCatalogNode>()).ToArray();
        }
        var byPage = nodes.ToLookup(node => node.HostPageID);
        var bindings = await CrudModuleMetadataRepository.ReadBindingsAsync(connection, transaction, entries.Select(e => e.PageID).Distinct().ToArray(), cancellationToken);
        return entries.Select(entry => entry with { Nodes = byPage[entry.PageID].ToArray(), CrudModuleID = bindings.TryGetValue(entry.PageID, out var id) ? id : null }).ToArray();
    }

    public async Task<DesignerEntityType[]> ListEntityTypesAsync(CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        return (await connection.QueryAsync<DesignerEntityType>(new CommandDefinition(
            "SELECT entityTypeId AS EntityTypeId, entityTypeCode AS EntityTypeCode, entityTypeName AS EntityTypeName FROM dbo.EntityTypes WHERE isActive=1 ORDER BY entityTypeName, entityTypeId;",
            cancellationToken: cancellationToken))).ToArray();
    }

    public async Task<DesignerGrid[]> ListGridsAsync(CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        return (await connection.QueryAsync<DesignerGrid>(new CommandDefinition(
            "SELECT GridID, TableID, RowIdColumnId, OpenTabId, SchemaVersion, ExecutionMode, ExecutionRouteKey FROM dbo.AppGrids ORDER BY GridID;",
            cancellationToken: cancellationToken))).ToArray();
    }

    public async Task<DesignerGridRelation[]> ListGridRelationsAsync(CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        const string sql = """
            SELECT DISTINCT parent.TableID AS ParentTableID, child.TableID, child.RelationId
            FROM dbo.AppGridSources child
            INNER JOIN dbo.AppGridSources parent
                ON parent.SourceID = child.ParentSourceId AND parent.GridID = child.GridID
            WHERE child.RelationId IS NOT NULL AND child.RelationId > 0
            ORDER BY ParentTableID, child.TableID, child.RelationId;
            """;
        return (await connection.QueryAsync<DesignerGridRelation>(new CommandDefinition(sql,
            cancellationToken: cancellationToken))).ToArray();
    }

    public async Task<DesignerGridCatalogEntry?> LoadGridAsync(int gridId, CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var result = await ReadGridAsync(connection, transaction, gridId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return result;
    }

    internal static async Task<DesignerGridCatalogEntry?> ReadGridAsync(SqlConnection connection,
        SqlTransaction transaction, int gridId, CancellationToken cancellationToken)
    {
        const string sql = """
            SELECT GridID, TableID, RowIdColumnId, OpenTabId, SchemaVersion, ExecutionMode, ExecutionRouteKey
            FROM dbo.AppGrids WHERE GridID = @GridID;
            SELECT GridID, ColumnID, ColumnHeader, ColumnOrder, IsHidden, IsLink, DisplayType, RendererKey,
                   ColumnWidth, MinWidth, Align, HeaderAlignment, Searchable, OptionsJson, Pinned, ValueKind, FormatJson
            FROM dbo.AppGridColumns WHERE GridID = @GridID ORDER BY ColumnID;
            SELECT SourceID, GridID, TableID, ParentSourceId, RelationId
            FROM dbo.AppGridSources WHERE GridID = @GridID ORDER BY SourceID;
            """;
        using var rows = await connection.QueryMultipleAsync(new CommandDefinition(sql,
            new { GridID = gridId }, transaction, cancellationToken: cancellationToken));
        var grid = await rows.ReadSingleOrDefaultAsync<DesignerGrid>();
        var columns = (await rows.ReadAsync<DesignerGridColumn>()).ToArray();
        var sources = (await rows.ReadAsync<DesignerGridSource>()).ToArray();
        return grid is null ? null : new DesignerGridCatalogEntry(grid, columns, sources);
    }

    public async Task<DesignerDocument?> LoadAsync(int pageId, CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var result = await ReadAsync(connection, transaction, pageId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return result;
    }

    internal static async Task<DesignerDocument?> ReadAsync(SqlConnection connection, SqlTransaction transaction,
        int pageId, CancellationToken cancellationToken)
    {
        await DesignerSchemaPrerequisites.RequireAsync(connection, transaction, cancellationToken);
        return await ReadCommittedMetadataAsync(connection, transaction, pageId, cancellationToken);
    }

    // Shared relational projection. Existing Designer callers still run their prerequisite checks.
    // Fresh generation calls this metadata-only reader without catalog inspection.
    internal static async Task<DesignerDocument?> ReadCommittedMetadataAsync(SqlConnection connection, SqlTransaction transaction,
        int pageId, CancellationToken cancellationToken)
    {
        const string sql = """
            SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive
            FROM dbo.AppPages WHERE PageID = @PageID;

            ;WITH LayoutTree AS
            (
                SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID,
                       PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan
                FROM dbo.AppLayoutMappings WHERE PageID = @PageID AND ParentLayoutID IS NULL
                UNION ALL
                SELECT child.LayoutID, child.LayoutType, child.ParentLayoutID, child.PageID, child.TabID,
                       child.SectionID, child.ColumnID, child.PositionIndex, child.RowNo, child.ColumnNo, child.RowSpan, child.ColSpan
                FROM dbo.AppLayoutMappings child
                INNER JOIN LayoutTree parent ON parent.LayoutID = child.ParentLayoutID
            )
            SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID,
                   PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan,
                   CONCAT('layout-', LayoutID) AS ClientKey
            INTO #DesignerLayout
            FROM LayoutTree OPTION (MAXRECURSION 64);

            SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID,
                   PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan, ClientKey
            FROM #DesignerLayout ORDER BY LayoutID;
            SELECT t.TabID, t.TabName, t.TabTitle, t.TabType, t.SortOrder, t.FormID, t.GridID, t.IsVisible, t.IsActive
            FROM dbo.AppTabs t WHERE EXISTS (SELECT 1 FROM #DesignerLayout l WHERE l.TabID = t.TabID) ORDER BY t.TabID;
            SELECT s.SectionID, s.SectionName, s.SectionTitle, s.SectionType, s.FormID, s.GridID,
                   s.SortOrder, s.IsCollapsible, s.DefaultExpanded, s.IsVisible
            FROM dbo.AppSections s WHERE EXISTS (SELECT 1 FROM #DesignerLayout l WHERE l.SectionID = s.SectionID) ORDER BY s.SectionID;
            SELECT p.LayoutID, CASE WHEN component.LayoutID IS NOT NULL THEN
                JSON_MODIFY(p.LayoutSettingsJson,'$.RelatedGrid.AddEditDesignPageID',TRY_CONVERT(int,JSON_VALUE(cp.LayoutSettingsJson,'$.AddEditDesignPageID')))
                ELSE p.LayoutSettingsJson END AS LayoutSettingsJson
            FROM dbo.AppLayoutProperties p
            INNER JOIN #DesignerLayout l ON l.LayoutID = p.LayoutID
            LEFT JOIN dbo.AppLayoutMappings component ON component.PageID=TRY_CONVERT(int,JSON_VALUE(p.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID'))
                AND component.ParentLayoutID IS NULL AND component.LayoutType='Component'
            LEFT JOIN dbo.AppLayoutProperties cp ON cp.LayoutID=component.LayoutID
            ORDER BY p.LayoutID;
            SELECT GridID FROM dbo.AppTabs WHERE TabID IN (SELECT TabID FROM #DesignerLayout) AND GridID IS NOT NULL
            UNION SELECT GridID FROM dbo.AppSections WHERE SectionID IN (SELECT SectionID FROM #DesignerLayout) AND GridID IS NOT NULL;
            SELECT ColumnID, TableID FROM dbo.AppColumns WHERE ColumnID IN (SELECT ColumnID FROM #DesignerLayout) ORDER BY ColumnID;
            SELECT ChildTabId, SectionId, ActionId, ActionOrder, IsVisible FROM dbo.ToolbarActions
            WHERE ChildTabId IN (SELECT TabID FROM #DesignerLayout) ORDER BY ChildTabId, SectionId, ActionOrder;
            DROP TABLE #DesignerLayout;
            """;
        DesignerPage[] pages;
        DesignerLayout[] layouts;
        DesignerTab[] tabs;
        DesignerSection[] sections;
        DesignerLayoutProperty[] properties;
        int[] gridIds;
        DesignerColumn[] columns;
        DesignerToolbarAction[] actions;
        using (var results = await connection.QueryMultipleAsync(new CommandDefinition(sql, new { PageID = pageId }, transaction, cancellationToken: cancellationToken)))
        {
            pages = (await results.ReadAsync<DesignerPage>()).ToArray();
            layouts = (await results.ReadAsync<DesignerLayout>()).ToArray();
            tabs = (await results.ReadAsync<DesignerTab>()).ToArray();
            sections = (await results.ReadAsync<DesignerSection>()).ToArray();
            properties = (await results.ReadAsync<DesignerLayoutPropertyRow>()).Select(row =>
                new DesignerLayoutProperty(row.LayoutID, JsonSerializer.Deserialize<JsonElement>(row.LayoutSettingsJson))).ToArray();
            gridIds = (await results.ReadAsync<int>()).ToArray();
            columns = (await results.ReadAsync<DesignerColumn>()).ToArray();
            actions = (await results.ReadAsync<DesignerToolbarAction>()).ToArray();
        }
        if (pages.Length == 0) return null;
        var bindings = await CrudModuleMetadataRepository.ReadBindingsAsync(connection, transaction, pages.Select(p => p.PageID).ToArray(), cancellationToken);
        pages = pages.Select(p => bindings.TryGetValue(p.PageID, out var id) ? p with { CrudModuleID = id } : p).ToArray();
        // Incorporate the registered module revision into the committed Page revision.
        // A stale Designer draft must not save against a changed shared contract.
        byte[]? moduleRevision = null;
        if (pages.Single().CrudModuleID is int moduleId)
        {
            moduleRevision = await connection.QuerySingleOrDefaultAsync<byte[]>(new CommandDefinition(
                "SELECT Revision FROM dbo.AppCrudModules WHERE CrudModuleID=@ModuleId;",
                new { ModuleId = moduleId }, transaction, cancellationToken: cancellationToken));
            if (moduleRevision is not { Length: 8 }) throw new MetadataValidationException("MPM bound module revision is missing.");
        }
        if (layouts.Count(row => CodeGenerator.Api.Services.Designer.DesignerRootRules.IsRoot(row.LayoutType) && row.ParentLayoutID is null) != 1)
            throw new MetadataValidationException("The page must have exactly one root layout.");
        const string gridSql = """
            SELECT GridID, TableID, RowIdColumnId, OpenTabId, SchemaVersion, ExecutionMode, ExecutionRouteKey FROM dbo.AppGrids WHERE GridID IN @Ids ORDER BY GridID;
            SELECT GridID, ColumnID, ColumnHeader, ColumnOrder, IsHidden, IsLink, DisplayType, RendererKey,
                   ColumnWidth, MinWidth, Align, HeaderAlignment, Searchable, OptionsJson, Pinned, ValueKind, FormatJson
            FROM dbo.AppGridColumns WHERE GridID IN @Ids ORDER BY GridID, ColumnID;
            SELECT SourceID, GridID, TableID, ParentSourceId, RelationId FROM dbo.AppGridSources WHERE GridID IN @Ids ORDER BY SourceID;
            SELECT DISTINCT c.ColumnID, c.TableID FROM dbo.AppColumns c
            INNER JOIN dbo.AppGridColumns gc ON gc.ColumnID = c.ColumnID
            WHERE gc.GridID IN @Ids ORDER BY c.ColumnID;
            """;
        using var gridResults = await connection.QueryMultipleAsync(new CommandDefinition(gridSql, new { Ids = gridIds }, transaction, cancellationToken: cancellationToken));
        var grids = (await gridResults.ReadAsync<DesignerGrid>()).ToArray();
        var gridColumns = (await gridResults.ReadAsync<DesignerGridColumn>()).ToArray();
        var sources = (await gridResults.ReadAsync<DesignerGridSource>()).ToArray();
        columns = columns.Concat(await gridResults.ReadAsync<DesignerColumn>()).Distinct().OrderBy(row => row.ColumnID).ToArray();
        var parentTabs = tabs.Where(tab => tab.TabType == "Tab").ToArray();
        var childTabs = tabs.Where(tab => tab.TabType != "Tab").ToArray();
        var document = new DesignerDocument(3, [], pages, new(parentTabs, childTabs), sections, new(columns), layouts,
            properties, grids, gridColumns, sources, actions);
        var revisionBytes = moduleRevision is null ? JsonSerializer.SerializeToUtf8Bytes(document) :
            JsonSerializer.SerializeToUtf8Bytes(new { Document = document, ModuleRevision = moduleRevision });
        document.Revisions[pageId.ToString()] = Convert.ToHexString(SHA256.HashData(revisionBytes));
        return document;
    }
}
