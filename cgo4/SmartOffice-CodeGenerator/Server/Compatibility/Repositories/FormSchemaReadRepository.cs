using System.Data;
using CodeGenerator.Api.Data;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Generation;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

public sealed class FormSchemaReadRepository(DbConnectionFactory factory)
{
    public Task<FormSchemaSnapshot?> LoadAsync(int pageId, CancellationToken cancellationToken) =>
        ReadAsync(pageId, false, cancellationToken);

    public Task<FormSchemaSnapshot?> LoadModelAsync(int pageId, CancellationToken cancellationToken) =>
        ReadAsync(pageId, true, cancellationToken);

    private async Task<FormSchemaSnapshot?> ReadAsync(int pageId, bool fullPrimaryTable, CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(
            IsolationLevel.Serializable, cancellationToken);

        var snapshot = await ReadPageAsync(connection, transaction, pageId, fullPrimaryTable, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return snapshot;
    }

    public async Task<IReadOnlyDictionary<int, FormSchemaSnapshot>> LoadProjectAsync(IEnumerable<int> pageIds, CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var result = new Dictionary<int, FormSchemaSnapshot>();
        foreach (var id in pageIds.Distinct().OrderBy(x => x))
            result.Add(id, await ReadPageAsync(connection, transaction, id, true, cancellationToken) ??
                throw new CodeGenerator.Api.Generation.Models.GenerationException("PAGE_NOT_FOUND", $"Saved page {id} not found."));
        await transaction.CommitAsync(cancellationToken);
        return result;
    }

    /// <summary>Prepare the standard module contract from committed layout and actual dbo table metadata.</summary>
    public async Task<ModuleMetadataSnapshot> LoadModuleMetadataAsync(int pageId, CancellationToken ct)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(ct);
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var snapshot = await ReadPageAsync(connection, tx, pageId, true, ct)
            ?? throw new CodeGenerator.Api.Generation.Models.GenerationException("PAGE_NOT_FOUND", $"Saved page {pageId} not found.");
        var tableId = snapshot.Document.AppPages.Single(page => page.PageID == pageId).PrimaryTableID;
        var table = await connection.QuerySingleOrDefaultAsync<AppTable>(new CommandDefinition(
            "SELECT TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName, IsStandardGridSource FROM dbo.AppTables WHERE TableId=@TableId;",
            new { TableId = tableId }, tx, cancellationToken: ct))
            ?? throw new CodeGenerator.Api.Generation.Models.GenerationException("TABLE_NOT_FOUND", "Assign a registered table before generation.");
        var physical = (await connection.QueryAsync<PhysicalColumnMetadata>(new CommandDefinition("""
            SELECT c.name AS Name, TYPE_NAME(c.system_type_id) AS SqlType, c.max_length AS MaxLength,
                c.precision AS [Precision], c.scale AS Scale, c.is_nullable AS Nullable, c.is_identity AS [Identity],
                c.is_computed AS Computed, CONVERT(int,c.generated_always_type) AS GeneratedAlwaysType,
                dc.definition AS DefaultDefinition,
                c.collation_name AS CollationName, CONVERT(varchar(100),identity_column.seed_value) AS IdentitySeed,
                CONVERT(varchar(100),identity_column.increment_value) AS IdentityIncrement,
                CONVERT(bit,CASE WHEN EXISTS (SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic
                    ON ic.object_id=i.object_id AND ic.index_id=i.index_id
                    WHERE i.object_id=t.object_id AND i.is_primary_key=1 AND ic.column_id=c.column_id AND ic.key_ordinal=1
                    AND (SELECT COUNT(*) FROM sys.index_columns x WHERE x.object_id=i.object_id AND x.index_id=i.index_id AND x.key_ordinal>0)=1)
                    THEN 1 ELSE 0 END) AS PrimaryKey,
                CONVERT(bit,CASE WHEN EXISTS (SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic
                    ON ic.object_id=i.object_id AND ic.index_id=i.index_id
                    WHERE i.object_id=t.object_id AND i.is_unique=1 AND i.is_disabled=0 AND i.has_filter=0 AND i.is_hypothetical=0
                    AND ic.column_id=c.column_id AND ic.key_ordinal=1 AND (SELECT COUNT(*) FROM sys.index_columns x
                        WHERE x.object_id=i.object_id AND x.index_id=i.index_id AND x.key_ordinal>0)=1)
                    THEN 1 ELSE 0 END) AS SingleColumnUnique
            FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id
            JOIN sys.columns c ON c.object_id=t.object_id
            LEFT JOIN sys.default_constraints dc ON dc.object_id=c.default_object_id
            LEFT JOIN sys.identity_columns identity_column ON identity_column.object_id=c.object_id AND identity_column.column_id=c.column_id
            WHERE s.name=N'dbo' AND t.name=@TableName ORDER BY c.column_id;
            """, new { table.TableName }, tx, cancellationToken: ct))).ToArray();
        var primary = snapshot.Columns.SingleOrDefault(column => column.TableId == table.TableId && column.ColumnId == table.PrimaryKeyColumnId);
        var eligible = primary is not null && primary.DataType == "integer" &&
            await connection.ExecuteScalarAsync<int>(new CommandDefinition(StandardGridSourcePolicy.PhysicalEligibilitySql,
                new { table.TableName, KeyName = primary.ColumnName, table.SoftDeleteColumnName }, tx, cancellationToken: ct)) == 1;
        // Exact fresh DDL cannot be inferred from column definitions alone. Only allow the simple
        // physical profile when SQL catalog inspection proves no omitted structural dependency.
        var simple = await connection.ExecuteScalarAsync<int>(new CommandDefinition("""
            SELECT COUNT(*) FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id
            WHERE s.name=N'dbo' AND t.name=@TableName AND t.temporal_type=0 AND t.is_memory_optimized=0
                AND t.is_filetable=0 AND ISNULL(t.filestream_data_space_id,0)=0 AND t.lob_data_space_id IN (0,1)
                AND NOT EXISTS (SELECT 1 FROM sys.columns c WHERE c.object_id=t.object_id AND
                    (c.is_computed=1 OR c.is_sparse=1 OR c.is_filestream=1 OR c.is_hidden=1 OR c.is_column_set=1 OR
                     c.encryption_type IS NOT NULL OR c.generated_always_type<>0 OR c.user_type_id<>c.system_type_id OR
                     c.is_rowguidcol=1 OR c.rule_object_id<>0 OR c.is_masked=1))
                AND NOT EXISTS (SELECT 1 FROM sys.foreign_keys f WHERE f.parent_object_id=t.object_id)
                AND NOT EXISTS (SELECT 1 FROM sys.check_constraints k WHERE k.parent_object_id=t.object_id)
                AND NOT EXISTS (SELECT 1 FROM sys.triggers tr WHERE tr.parent_id=t.object_id)
                AND NOT EXISTS (SELECT 1 FROM sys.indexes i WHERE i.object_id=t.object_id AND i.index_id>0 AND
                    (i.is_disabled=1 OR i.is_hypothetical=1 OR i.has_filter=1 OR i.type NOT IN (1,2) OR
                     (i.is_primary_key=0 AND i.is_unique_constraint=0) OR
                     (SELECT COUNT(*) FROM sys.index_columns ic WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND ic.key_ordinal>0)<>1 OR
                     EXISTS (SELECT 1 FROM sys.index_columns ic WHERE ic.object_id=i.object_id AND ic.index_id=i.index_id AND (ic.is_descending_key=1 OR ic.is_included_column=1))))
                AND NOT EXISTS (SELECT 1 FROM sys.partitions p WHERE p.object_id=t.object_id AND (p.partition_number<>1 OR p.data_compression<>0));
            """, new { table.TableName }, tx, cancellationToken: ct)) == 1;
        var keys = (await connection.QueryAsync<PhysicalKeyMetadata>(new CommandDefinition("""
            SELECT i.name AS Name, c.name AS ColumnName, i.is_primary_key AS PrimaryKey, CONVERT(bit,CASE WHEN i.type=1 THEN 1 ELSE 0 END) AS [Clustered]
            FROM sys.tables t JOIN sys.schemas s ON s.schema_id=t.schema_id
            JOIN sys.indexes i ON i.object_id=t.object_id JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
            JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
            WHERE s.name=N'dbo' AND t.name=@TableName AND (i.is_primary_key=1 OR i.is_unique_constraint=1) AND ic.key_ordinal>0
            ORDER BY i.index_id, ic.key_ordinal;
            """, new { table.TableName }, tx, cancellationToken: ct))).ToArray();
        var requestedGroups = snapshot.Columns.Where(c => c.TableId == table.TableId && c.ChoiceGroupId is not null)
            .Select(c => c.ChoiceGroupId!.Value).Distinct().ToArray();
        int[] groups = requestedGroups.Length == 0 ? [] : (await connection.QueryAsync<int>(new CommandDefinition(
            "SELECT Id FROM dbo.AppChoicesGroups WHERE IsActive=1 AND IsDeleted=0 AND Id IN @Groups ORDER BY Id;",
            new { Groups = requestedGroups }, tx, cancellationToken: ct))).ToArray();
        await tx.CommitAsync(ct);
        return new(snapshot, table, physical, eligible, new(simple, keys), groups);
    }

    // Read the parent and all referenced editors under one consistent SQL transaction.
    public async Task<IReadOnlyDictionary<int, FormSchemaSnapshot>> LoadRelatedAsync(int pageId, CancellationToken ct)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(ct);
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var parent = await ReadPageAsync(connection, tx, pageId, true, ct)
            ?? throw new CodeGenerator.Api.Generation.Models.GenerationException("PAGE_NOT_FOUND", "Saved parent not found.");
        var result = new Dictionary<int, FormSchemaSnapshot> { [pageId] = parent };
        foreach (var item in parent.Document.AppLayoutProperties)
        {
            if (!item.Settings.TryGetProperty("RelatedGrid", out var binding) ||
                !binding.TryGetProperty("AddEditDesignPageID", out var target) || !target.TryGetInt32(out var id) || id <= 0 || result.ContainsKey(id)) continue;
            result.Add(id, await ReadPageAsync(connection, tx, id, false, ct)
                ?? throw new CodeGenerator.Api.Generation.Models.GenerationException("PAGE_NOT_FOUND", $"Referenced design {id} not found."));
        }
        await tx.CommitAsync(ct);
        return result;
    }

    private static async Task<FormSchemaSnapshot?> ReadPageAsync(SqlConnection connection, SqlTransaction transaction, int pageId,
        bool fullPrimaryTable, CancellationToken cancellationToken)
    {
        var document = await DesignerReadRepository.ReadAsync(connection, transaction, pageId, cancellationToken);
        if (document is null) return null;
        if (document.AppPages.Any(p => p.CrudModuleID.HasValue))
            throw new CodeGenerator.Api.Generation.Models.GenerationException("MPM_SHARED_RENDERER_PENDING", "Registered MPM pages cannot use the legacy generation path. Shared rendering and ownership phases are pending.");

        var columnIds = document.AppLayoutMappings
            .Where(layout => layout.LayoutType == "Control" && layout.ColumnID.HasValue)
            .Select(layout => layout.ColumnID!.Value)
            .Distinct()
            .ToArray();

        var tableId = document.AppPages.Single(p => p.PageID == pageId).PrimaryTableID;
        var columns = fullPrimaryTable && tableId.HasValue
            ? (await connection.QueryAsync<AppColumn>(new CommandDefinition(
                AppColumnsRepository.SelectSql + " WHERE c.TableId = @TableId ORDER BY c.ColumnId;",
                new { TableId = tableId.Value }, transaction, cancellationToken: cancellationToken))).ToArray()
            : columnIds.Length == 0
            ? Array.Empty<AppColumn>()
            : (await connection.QueryAsync<AppColumn>(new CommandDefinition(
                AppColumnsRepository.SelectSql + " WHERE c.ColumnId IN @ColumnIds ORDER BY c.TableId, c.ColumnId;",
                new { ColumnIds = columnIds }, transaction, cancellationToken: cancellationToken))).ToArray();

        return new FormSchemaSnapshot(document, columns);
    }
}
