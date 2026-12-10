using System.Data;
using CodeGenerator.Api.Data;
using CodeGenerator.Api.Models.Designer;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

/// <summary>Atomic multi-page persistence. A failed validation or SQL command rolls back every write.</summary>
public sealed class DesignerRepository(DbConnectionFactory factory)
{
    public async Task<DesignerDocument> SaveAsync(DesignerDocument request, CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        await DesignerSchemaPrerequisites.RequireAsync(connection, transaction, cancellationToken);
        var db = new DesignerWriteContext(connection, transaction, cancellationToken);
        await db.ExecuteAsync("SET XACT_ABORT ON;");
        await MetadataTransactionLock.AcquireAsync(connection, transaction, cancellationToken);

        // An identical request can be replayed after a lost HTTP response without allocating new IDs.
        var replay = await DesignerSaveReceipt.TryReplayAsync(db, connection, transaction, request, cancellationToken);
        if (replay is not null)
        {
            var replayed = Combine(replay, request with { AppLayoutMappings = replay.SelectMany(item => item.AppLayoutMappings).ToArray() });
            await transaction.CommitAsync(cancellationToken);
            return replayed;
        }

        // 01. Re-read the committed scope under the transaction and verify its revision.
        var previous = new List<DesignerDocument>();
        foreach (var pageId in request.AppPages.Where(row => row.PageID > 0).Select(row => row.PageID).Concat(request.DeletedPageIDs))
        {
            var stored = await DesignerReadRepository.ReadAsync(connection, transaction, pageId, cancellationToken);
            if (stored is null || !request.Revisions.TryGetValue(pageId.ToString(), out var revision) ||
                stored.Revisions[pageId.ToString()] != revision)
            {
                var name = stored?.AppPages.Single().PageName;
                var label = name is null ? $"design #{pageId}" : $"design '{name}' (#{pageId})";
                throw new MetadataConflictException($"The saved revision of {label} changed. Review the latest SQL design before saving.");
            }
            previous.Add(stored);
        }
        if (previous.SelectMany(d => d.AppPages).Any(p => p.CrudModuleID.HasValue && request.DeletedPageIDs.Contains(p.PageID)))
            throw new MetadataValidationException("MPM registered page deletion requires the reviewed shared artifact retirement workflow; not enabled in this checkpoint.");
        var externalGrids = await CheckOwnershipAsync(db, request, previous, connection, transaction, cancellationToken);

        // 02. Allocate IDs centrally. Existing positive IDs have already been checked against the scope.
        var allocated = await AllocateAsync(db, request);
        var resolved = await CrudModuleMetadataRepository.ResolveAsync(connection, transaction, allocated, previous, cancellationToken);
        var document = DesignerSaveReceipt.Stamp(request, resolved);
        var ownedTabs = previous.SelectMany(item => item.AppTabs.Tabs.Concat(item.AppTabs.ChildTabs)).Select(item => item.TabID).ToArray();
        var ownedSections = previous.SelectMany(item => item.AppSections).Select(item => item.SectionID).ToArray();

        // 03. Persist referenced definitions, then parent-first layouts and toolbar actions.
        foreach (var page in document.AppPages.Where(page => page.PrimaryTableID.HasValue))
        {
            if (await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTables WHERE TableID = @PrimaryTableID;", page) != 1)
                throw new MetadataValidationException("Invalid registered primary table.");
        }
        foreach (var column in document.AppColumns.DbColumns)
        {
            if (await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE ColumnID = @ColumnID AND TableID = @TableID;", column) != 1)
                throw new MetadataValidationException("Invalid registered column reference.");
        }
        await DesignerGridWriter.WriteAsync(db, document, previous, ownedTabs, ownedSections, externalGrids);
        await DesignerHierarchyWriter.WriteAsync(db, document, previous, externalGrids);
        await DesignerToolbarWriter.WriteAsync(db, document, previous);
        await DesignerHierarchyWriter.RemoveUnusedDefinitionsAsync(db, document, previous);
        foreach (var pageId in request.DeletedPageIDs)
        {
            var removed = await db.ExecuteAsync("""
                DELETE FROM dbo.AppPages WHERE PageID = @PageID
                    AND NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings WHERE PageID = @PageID);
                """, new { PageID = pageId });
            if (removed != 1) throw new MetadataValidationException("The requested page could not be removed.");
        }

        await DesignerRelatedGridWriter.ValidateAsync(db, document);
        await DesignerRelatedGridWriter.VerifyReferencesAsync(db);

        // 04. Capture relational readback before committing, retaining the caller's client keys for selection.
        var saved = new List<DesignerDocument>();
        foreach (var page in document.AppPages)
        {
            var stored = await DesignerReadRepository.ReadAsync(connection, transaction, page.PageID, cancellationToken)
                ?? throw new MetadataValidationException("The saved page could not be read back.");
            saved.Add(stored);
        }
        var result = Combine(saved, document);
        DesignerReadbackVerifier.Verify(document, result);
        // Seal the relational state under the same transaction. Read the new
        // revisions after stamping, so the client does not receive stale hashes.
        if (request.SaveRequestId.HasValue)
        {
            foreach (var stored in saved)
                await DesignerSaveReceipt.SealAsync(db, stored);
            saved.Clear();
            foreach (var page in document.AppPages)
            {
                var stored = await DesignerReadRepository.ReadAsync(connection, transaction, page.PageID, cancellationToken)
                    ?? throw new MetadataValidationException("The sealed page could not be read back.");
                saved.Add(stored);
            }
            result = Combine(saved, document);
        }
        await transaction.CommitAsync(cancellationToken);
        return result;
        // Disposing an uncommitted transaction rolls back on exceptions and cancellation.
    }

    private static void CheckIds(IEnumerable<int> requested, IEnumerable<int> allowed, string label)
    {
        var known = allowed.ToHashSet();
        if (requested.Any(id => id > 0 && !known.Contains(id)))
            throw new MetadataValidationException($"{label} does not belong to the loaded page scope.");
    }

    private static async Task<HashSet<int>> CheckOwnershipAsync(DesignerWriteContext db, DesignerDocument request,
        IReadOnlyList<DesignerDocument> previous, SqlConnection connection, SqlTransaction transaction, CancellationToken cancellationToken)
    {
        var oldLayouts = previous.SelectMany(item => item.AppLayoutMappings).ToDictionary(item => item.LayoutID);
        var deletedLayouts = previous.Where(item => item.AppPages.Any(page => request.DeletedPageIDs.Contains(page.PageID)))
            .SelectMany(item => item.AppLayoutMappings).Select(item => item.LayoutID).ToHashSet();
        if (request.AppLayoutMappings.Any(item => deletedLayouts.Contains(item.LayoutID)))
            throw new MetadataValidationException("A deleted page's placements cannot be reused in this save.");
        var oldTabs = previous.SelectMany(item => item.AppTabs.Tabs.Concat(item.AppTabs.ChildTabs)).Select(item => item.TabID).Distinct().ToArray();
        var oldSections = previous.SelectMany(item => item.AppSections).Select(item => item.SectionID).Distinct().ToArray();
        CheckIds(request.AppLayoutMappings.Select(item => item.LayoutID), oldLayouts.Keys, "LayoutID");
        CheckIds(request.AppTabs.Tabs.Concat(request.AppTabs.ChildTabs).Select(item => item.TabID), oldTabs, "TabID");
        CheckIds(request.AppSections.Select(item => item.SectionID), oldSections, "SectionID");
        var knownGrids = previous.SelectMany(item => item.AppGrids).Select(item => item.GridID).ToHashSet();
        var externalGrids = new HashSet<int>();
        foreach (var grid in request.AppGrids.Where(item => item.GridID > 0 && !knownGrids.Contains(item.GridID)))
        {
            var registered = await DesignerReadRepository.ReadGridAsync(connection, transaction, grid.GridID, cancellationToken);
            if (registered is null || registered.Grid != grid ||
                !registered.Columns.OrderBy(item => item.ColumnID).SequenceEqual(request.AppGridColumns.Where(item => item.GridID == grid.GridID).OrderBy(item => item.ColumnID)) ||
                !registered.Sources.OrderBy(item => item.SourceID).SequenceEqual(request.AppGridSources.Where(item => item.GridID == grid.GridID).OrderBy(item => item.SourceID)))
                throw new MetadataConflictException();
            externalGrids.Add(grid.GridID);
        }
        CheckIds(request.AppGridSources.Where(item => !externalGrids.Contains(item.GridID)).Select(item => item.SourceID),
            previous.SelectMany(item => item.AppGridSources).Select(item => item.SourceID), "SourceID");
        foreach (var row in request.AppLayoutMappings.Where(item => item.LayoutID > 0))
        {
            var old = oldLayouts[row.LayoutID];
            if (old.LayoutType != row.LayoutType || old.PageID != row.PageID || old.TabID != row.TabID || old.SectionID != row.SectionID)
                throw new MetadataValidationException("A saved placement cannot be reassigned to a different entity.");
        }
        // Existing definition records may be referenced elsewhere. Do not edit them from this scope.
        var shared = await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppLayoutMappings
            WHERE LayoutID NOT IN @Layouts AND (TabID IN @Tabs OR SectionID IN @Sections);
            """, new { Layouts = oldLayouts.Keys.ToArray(), Tabs = oldTabs, Sections = oldSections });
        if (shared > 0) throw new MetadataValidationException("The design contains shared tab or section definitions. They must be resolved before editing.");
        foreach (var page in request.AppPages)
        {
            var conflictingPageCount = await db.ScalarAsync<int>("""
                SELECT COUNT(*) FROM dbo.AppPages
                WHERE PageID <> @PageID AND (PageKey = @PageKey OR PageName = @PageName);
                """, page);
            if (conflictingPageCount > 0)
                throw new MetadataConflictException();
        }
        foreach (var row in request.AppGridSources.Where(item => item.SourceID > 0 && !externalGrids.Contains(item.GridID)))
        {
            if (!previous.SelectMany(item => item.AppGridSources).Contains(row))
                throw new MetadataValidationException("Existing grid source relationships cannot be changed in this editor.");
        }
        return externalGrids;
    }

    private static async Task<DesignerDocument> AllocateAsync(DesignerWriteContext db, DesignerDocument request)
    {
        var pages = new DesignerIdentityAllocator(request.AppPages.Select(row => row.PageID), await db.IdsAsync("SELECT PageID FROM dbo.AppPages;"));
        var tabs = new DesignerTabIdentityAllocator(request, await db.IdsAsync("SELECT TabID FROM dbo.AppTabs UNION SELECT OpenTabId FROM dbo.AppGrids WHERE OpenTabId IS NOT NULL UNION SELECT ChildTabId FROM dbo.ToolbarActions;"));
        var sections = new DesignerIdentityAllocator(request.AppSections.Select(row => row.SectionID), await db.IdsAsync("SELECT SectionID FROM dbo.AppSections;"));
        var layouts = new DesignerIdentityAllocator(request.AppLayoutMappings.Select(row => row.LayoutID), await db.IdsAsync("SELECT LayoutID FROM dbo.AppLayoutMappings;"));
        var grids = new DesignerIdentityAllocator(request.AppGrids.Select(row => row.GridID), await db.IdsAsync("SELECT GridID FROM dbo.AppGrids;"), 1042, 1999);
        var sources = new DesignerIdentityAllocator(request.AppGridSources.Select(row => row.SourceID), await db.IdsAsync("SELECT SourceID FROM dbo.AppGridSources UNION SELECT ParentSourceId FROM dbo.AppGridSources WHERE ParentSourceId IS NOT NULL;"));
        DesignerTab MapTab(DesignerTab row) => row with { TabID = tabs.Resolve(row.TabID), GridID = grids.Resolve(row.GridID) };
        return request with
        {
            AppPages = request.AppPages.Select(row => row with { PageID = pages.Resolve(row.PageID) }).ToArray(),
            AppTabs = new(request.AppTabs.Tabs.Select(MapTab).ToArray(), request.AppTabs.ChildTabs.Select(MapTab).ToArray()),
            AppSections = request.AppSections.Select(row => row with { SectionID = sections.Resolve(row.SectionID), GridID = grids.Resolve(row.GridID) }).ToArray(),
            AppLayoutMappings = request.AppLayoutMappings.Select(row => row with
            {
                LayoutID = layouts.Resolve(row.LayoutID), ParentLayoutID = layouts.Resolve(row.ParentLayoutID),
                PageID = pages.Resolve(row.PageID), TabID = tabs.Resolve(row.TabID), SectionID = sections.Resolve(row.SectionID),
            }).ToArray(),
            AppLayoutProperties = request.AppLayoutProperties.Select(row => row with { LayoutID = layouts.Resolve(row.LayoutID), Settings = DesignerRelatedGridWriter.Resolve(row.Settings, pages) }).ToArray(),
            AppGrids = request.AppGrids.Select(row => row with { GridID = grids.Resolve(row.GridID), OpenTabId = tabs.Resolve(row.OpenTabId), ExecutionMode = row.GridID < 0 ? "Standard" : row.ExecutionMode, ExecutionRouteKey = row.GridID < 0 ? null : row.ExecutionRouteKey }).ToArray(),
            AppGridColumns = request.AppGridColumns.Select(row => row with { GridID = grids.Resolve(row.GridID) }).ToArray(),
            AppGridSources = request.AppGridSources.Select(row => row with
            {
                SourceID = sources.Resolve(row.SourceID), GridID = grids.Resolve(row.GridID), ParentSourceId = sources.Resolve(row.ParentSourceId),
            }).ToArray(),
            ToolbarActions = request.ToolbarActions.Select(row => row with { ChildTabId = tabs.Resolve(row.ChildTabId) }).ToArray(),
        };
    }

    private static DesignerDocument Combine(IReadOnlyList<DesignerDocument> documents, DesignerDocument request)
    {
        var keys = request.AppLayoutMappings.ToDictionary(row => row.LayoutID, row => row.ClientKey);
        return new DesignerDocument(3,
            documents.SelectMany(item => item.Revisions).ToDictionary(item => item.Key, item => item.Value),
            documents.SelectMany(item => item.AppPages).ToArray(),
            new(documents.SelectMany(item => item.AppTabs.Tabs).Distinct().ToArray(), documents.SelectMany(item => item.AppTabs.ChildTabs).Distinct().ToArray()),
            documents.SelectMany(item => item.AppSections).Distinct().ToArray(),
            new(documents.SelectMany(item => item.AppColumns.DbColumns).Distinct().ToArray()),
            documents.SelectMany(item => item.AppLayoutMappings).Select(row => row with { ClientKey = keys[row.LayoutID] }).ToArray(),
            documents.SelectMany(item => item.AppLayoutProperties).ToArray(),
            documents.SelectMany(item => item.AppGrids).Distinct().ToArray(),
            documents.SelectMany(item => item.AppGridColumns).Distinct().ToArray(),
            documents.SelectMany(item => item.AppGridSources).Distinct().ToArray(),
            documents.SelectMany(item => item.ToolbarActions).Distinct().ToArray());
    }
}
