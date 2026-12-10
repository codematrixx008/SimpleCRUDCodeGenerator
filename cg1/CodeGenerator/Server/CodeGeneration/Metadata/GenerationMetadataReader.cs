using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Data;
using CodeGenerator.Api.Data;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Repositories;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

public sealed record RegisteredTableMetadata(AppTable Table, AppColumn[] Columns);
public sealed record LinkedDesignSnapshot(int PageId, FormSchemaSnapshot Layout, AppTable Table);
public sealed record AppGenerationSnapshot(FormSchemaSnapshot Layout, AppTable Table, RegisteredTableMetadata[]? RegisteredTables = null,
    LinkedDesignSnapshot[]? LinkedDesigns = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] ModuleIdentity[]? CrudModules = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] LinkedDesignSnapshot[]? CommittedModuleMembers = null);

// One consistent snapshot of application-owned metadata. No business-table or catalog queries.
public sealed class GenerationMetadataReader(DbConnectionFactory factory)
{
    public async Task<AppGenerationSnapshot> ReadAsync(int pageId, CancellationToken ct = default)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(ct);
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var capture = new MetadataCapture(connection, tx);
        var result = await capture.ReadRootAsync(pageId, ct);
        await tx.CommitAsync(ct);
        return result;
    }

    public async Task<ProjectGenerationSnapshot> ReadProjectAsync(CancellationToken ct = default)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(ct);
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var catalog = await DesignerReadRepository.ReadCatalogAsync(connection, tx, ct);
        var scope = ProjectGenerationScope.Classify(catalog);
        var capture = new MetadataCapture(connection, tx);
        var roots = new SortedDictionary<int, AppGenerationSnapshot>();
        long projections = 0;
        foreach (var root in scope.Where(x => x.Status == "Candidate"))
        {
            ct.ThrowIfCancellationRequested();
            // An invalid committed dependency fails the capture, never a truncated plan.
            var projection = await capture.ReadRootAsync(root.PageId, ct);
            projections += 1 + (projection.LinkedDesigns?.Length ?? 0) + (projection.RegisteredTables?.Length ?? 0) + (projection.CommittedModuleMembers?.Length ?? 0);
            if (projections > 16384) throw new InvalidOperationException("Project metadata projection capacity reached.");
            roots.Add(root.PageId, projection);
        }
        // A declared hook-backed SectionList consumes an authored non-Standard Main as metadata
        // only. Do not try to emit ordinary CRUD for that owner; its snapshot is retained in
        // each dependent component/host/popup for fingerprints, validation and SQL export.
        var authoredOwners = new HashSet<int>();
        foreach (var pair in roots)
        {
            if (!pair.Value.Layout.Document.AppLayoutMappings.Any(l => l.PageID == pair.Key && l.ParentLayoutID is null && l.LayoutType == "Component")) continue;
            try
            {
                var definition = SectionGridMetadata.ReadDefinition(pair.Value, pair.Key);
                if (definition.Dependencies is { Length: > 0 } && roots.TryGetValue(definition.OwningModulePageId, out var owner) && !owner.Table.IsStandardGridSource)
                    authoredOwners.Add(definition.OwningModulePageId);
            }
            catch (InvalidOperationException) { /* Invalid component remains a normal blocking candidate. */ }
        }
        foreach (var id in authoredOwners) roots.Remove(id);
        scope = scope.Select(entry => authoredOwners.Contains(entry.PageId)
            ? entry with { Status = "ReferenceOnly", Reason = "Existing authored module; declared SectionList dependency, no ordinary CRUD generation." }
            : entry).ToArray();
        await tx.CommitAsync(ct);
        return new ProjectGenerationSnapshot(scope, roots);
    }

    private const int MaximumDesigns = 512;

    private sealed class MetadataCapture(SqlConnection connection, SqlTransaction tx)
    {
        private readonly SortedDictionary<int, DesignerDocument> documentCache = new();
        private readonly SortedDictionary<int, RegisteredTableMetadata> tableCache = new();

        private async Task<DesignerDocument> ReadDocumentAsync(int id, CancellationToken ct)
        {
            if (documentCache.TryGetValue(id, out var document)) return document;
            if (documentCache.Count >= MaximumDesigns)
                throw new InvalidOperationException("Project committed design capacity reached.");
            document = await DesignerReadRepository.ReadCommittedMetadataAsync(connection, tx, id, ct)
                ?? throw new InvalidOperationException($"Saved design {id} not found.");
            documentCache.Add(id, document);
            return document;
        }

        public async Task<AppGenerationSnapshot> ReadRootAsync(int pageId, CancellationToken ct)
        {
            var documents = new SortedDictionary<int, DesignerDocument>();
            var tables = new SortedDictionary<int, RegisteredTableMetadata>();
            async Task<RegisteredTableMetadata> ReadTable(int id)
            {
                if (tables.TryGetValue(id, out var cached)) return cached;
                if (tableCache.TryGetValue(id, out var shared)) return tables[id] = shared;
                if (tableCache.Count >= MaximumDesigns)
                    throw new InvalidOperationException("Project registered table capacity reached.");
                var table = await connection.QuerySingleOrDefaultAsync<AppTable>(new CommandDefinition(
                    "SELECT TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName, IsStandardGridSource FROM dbo.AppTables WHERE TableId=@TableId;",
                    new { TableId = id }, tx, cancellationToken: ct))
                    ?? throw new InvalidOperationException($"Registered table {id} not found.");
                var columns = (await connection.QueryAsync<AppColumn>(new CommandDefinition(
                    AppColumnsRepository.SelectSql + " WHERE c.TableId = @TableId ORDER BY c.ColumnId;",
                    new { TableId = id }, tx, cancellationToken: ct))).ToArray();
                return tables[id] = tableCache[id] = new(table, columns);
            }
            // Ownership back-references may point to an already-read design. Read each PageID once;
            // loading a dependency does not authorize rendering or applying that page's artifacts.
            var pending = new SortedSet<int> { pageId };
            var expandedModules = new HashSet<int>();
            var memberIds = new SortedSet<int>();
            while (pending.Count > 0)
            {
                ct.ThrowIfCancellationRequested();
                var id = pending.Min;
                pending.Remove(id);
                if (documents.ContainsKey(id)) continue;
                if (documents.Count >= 256) throw new InvalidOperationException("Generation design dependency capacity reached.");
                var document = await ReadDocumentAsync(id, ct);
                var page = document.AppPages.Single(p => p.PageID == id);
                if (!page.IsActive || page.PrimaryTableID is not int tableId)
                    throw new InvalidOperationException($"Assign an active design {id} to a registered table before generation.");
                documents.Add(id, document);
                await ReadTable(tableId);
                // A sibling can have its own related components and write dependencies. Capture
                // the full transitive module/design closure in this same serializable transaction.
                if (page.CrudModuleID is int moduleId && expandedModules.Add(moduleId))
                {
                    var siblings = (await connection.QueryAsync<int>(new CommandDefinition("""
                        SELECT PageID FROM dbo.AppPages WHERE IsActive=1 AND CrudModuleID=@ModuleID ORDER BY PageID;
                        """, new { ModuleID = moduleId }, tx, cancellationToken: ct))).ToArray();
                    if (!siblings.Contains(id)) throw new InvalidOperationException("MPM bound design missing from committed membership.");
                    foreach (var sibling in siblings)
                    {
                        memberIds.Add(sibling);
                        if (!documents.ContainsKey(sibling)) pending.Add(sibling);
                    }
                    if (memberIds.Count > MaximumDesigns)
                        throw new InvalidOperationException("MPM committed module membership capacity reached.");
                }
                foreach (var reference in SectionGridMetadata.DesignReferences(document))
                    if (!documents.ContainsKey(reference)) pending.Add(reference);
                // A directly selected saved Add/Edit design resolves its owning module through existing Component links.
                // Never guess a module from the table name or select an arbitrary owner.
                if (id == pageId && document.AppLayoutMappings.Any(l => l.PageID == id && l.ParentLayoutID is null && l.LayoutType == "Popup"))
                {
                    var components = await connection.QueryAsync<int>(new CommandDefinition("""
                        SELECT DISTINCT p.PageID
                        FROM dbo.AppPages p
                        INNER JOIN dbo.AppLayoutMappings lm ON lm.PageID=p.PageID AND lm.ParentLayoutID IS NULL AND lm.LayoutType='Component'
                        INNER JOIN dbo.AppLayoutProperties lp ON lp.LayoutID=lm.LayoutID
                        WHERE p.IsActive=1 AND p.PrimaryTableID=@TableID
                          AND TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.AddEditDesignPageID'))=@FormID
                          AND JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentName') IS NOT NULL
                        ORDER BY p.PageID;
                        """,new { TableID=tableId,FormID=id },tx,cancellationToken:ct));
                    var linkedComponents = components.ToArray();
                    foreach(var component in linkedComponents) if(!documents.ContainsKey(component))pending.Add(component);
                    if (linkedComponents.Length == 0)
                    {
                        var owners = (await connection.QueryAsync<int>(new CommandDefinition("""
                            SELECT DISTINCT p.PageID FROM dbo.AppPages p
                            JOIN dbo.AppLayoutMappings root ON root.PageID=p.PageID AND root.ParentLayoutID IS NULL AND root.LayoutType='Page'
                            WHERE p.IsActive=1 AND p.PrimaryTableID=@TableID ORDER BY p.PageID;
                            """,new { TableID=tableId },tx,cancellationToken:ct))).ToArray();
                        if (owners.Length != 1) throw new InvalidOperationException("Independent Add/Edit requires one unambiguous owning Page for its registered table. Link it to a SectionList to select the owner explicitly.");
                        pending.Add(owners[0]);
                    }
                }
            }
            var primary = tables[documents[pageId].AppPages.Single().PrimaryTableID!.Value];
            // Resolve explicitly registered write policy dependencies for every loaded design.
            // Snapshot enumeration avoids modifying the dictionary during enumeration.
            var parentIds = tables.Values.SelectMany(t => t.Columns).Where(FormSchemaMetadata.SupportsValidationSettings)
                .Select(c => WritePolicyMetadata.Read(c)).SelectMany(p => new[] { p?.Parent?.TableId, p?.Reference?.TableId })
                .OfType<int>().Distinct().OrderBy(id => id).ToArray();
            foreach (var id in parentIds) await ReadTable(id);
            var linked = documents.Where(p => p.Key != pageId).Select(p => {
                var t = tables[p.Value.AppPages.Single().PrimaryTableID!.Value];
                return new LinkedDesignSnapshot(p.Key, new(p.Value, t.Columns), t.Table);
            }).ToArray();
            // Keep the ordinary single-design snapshot shape (apart from the optional null property).
            var boundIds = documents.Values.SelectMany(d => d.AppPages).Select(p => p.CrudModuleID).OfType<int>().ToHashSet();
            var modules = boundIds.Count == 0 ? null : (await CrudModuleMetadataRepository.ListAsync(connection, tx, ct)).Where(m => boundIds.Contains(m.CrudModuleID)).ToArray();
            // Keep a typed membership projection distinct from related references. Capture
            // includes both closures, but neither capture grants publication authority.
            LinkedDesignSnapshot[]? members = null;
            if (boundIds.Count != 0)
            {
                var membership = new List<LinkedDesignSnapshot>();
                foreach (var memberId in memberIds)
                {
                    ct.ThrowIfCancellationRequested();
                    var member = documents[memberId];
                    var page = member.AppPages.Single(p => p.PageID == memberId);
                    if (!page.IsActive || page.PrimaryTableID is not int tableId || page.CrudModuleID is not int moduleId || !boundIds.Contains(moduleId))
                        throw new InvalidOperationException($"MPM inconsistent committed module member {memberId}.");
                    var metadata = await ReadTable(tableId);
                    membership.Add(new(memberId, new(member, metadata.Columns), metadata.Table));
                }
                members = membership.ToArray();
                if (documents.Values.SelectMany(d => d.AppPages).Any(p => p.CrudModuleID.HasValue && !memberIds.Contains(p.PageID)))
                    throw new InvalidOperationException("MPM bound design missing from committed membership.");
            }
            return new(new(documents[pageId], primary.Columns), primary.Table,
                tables.Values.Where(t => t.Table.TableId != primary.Table.TableId || parentIds.Contains(primary.Table.TableId)).ToArray(),
                linked.Length == 0 ? null : linked, modules, members);
        }
    }
}
