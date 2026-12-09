using System.Data;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Grids;
/// <summary>Read fresh preference-validation metadata; no TableRelations or SQL query planner.</summary>
internal sealed class GridMetadataLoader(SqlConnectionFactory connections, IUtilLog? appLog = null, IOptionsMonitor<GridQueryOptions>? options = null)
{
    internal async Task<GridCatalog> LoadAsync(int gridId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridMetadataLoader), nameof(LoadAsync));
        try
        {
            await using var db = connections.Create();
            await db.OpenAsync(ct);
            return MethodLogScope.Result<GridCatalog>(_methodLog, await LoadAsync(db, null, gridId, ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal async Task<GridCatalog> LoadAsync(SqlConnection db, IDbTransaction? transaction, int gridId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridMetadataLoader), nameof(LoadAsync));
        try
        {
            using var result = await db.QueryMultipleAsync(new CommandDefinition(Sql, new
            {
                GridId = gridId
            }, transaction: transaction, commandTimeout: options?.CurrentValue.MetadataTimeoutSeconds ?? 30, cancellationToken: ct));
            var grid = await result.ReadSingleOrDefaultAsync<GridMetadata>() ?? throw new ApiProblem(404, "Unregistered GridId");
            var columns = (await result.ReadAsync<GridColumn>()).ToList().AsReadOnly();
            var tables = (await result.ReadAsync<GridTable>()).ToList().AsReadOnly();
            var tc = (await result.ReadAsync<GridTableColumn>()).ToList().AsReadOnly();
            var sources = (await result.ReadAsync<GridSource>()).ToList().AsReadOnly();
            var physical = (await result.ReadAsync<GridPhysicalColumn>()).ToList().AsReadOnly();
            var catalog = new GridCatalog(grid, columns, tables, tc, sources, physical);
            Validate(catalog);
            return MethodLogScope.Result<GridCatalog>(_methodLog, catalog);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private static void Validate(GridCatalog c)
    {
        if (c.Grid.ExecutionMode == "Standard")
        {
            ValidateStandard(c);
            return;
        }
        if (c.Grid.ExecutionMode != "Specialized")
            throw new InvalidOperationException("Unknown Grid execution mode");
        // Only approved, structurally known roots. SQL metadata remains authoritative
        // for individual columns, but cannot redirect the root or stable RowId.
        var (rootTable, tableName, rowIdName, rowId) = c.Grid.GridId switch
        {
            1003 => (8320, "Phones", "phoneId", 83201),
            1004 => (8330, "Addresses", "addressId", 83301),
            1005 => (8320, "Phones", "phoneId", 83201),
            1006 => (8330, "Addresses", "addressId", 83301),
            1007 => (8350, "AppChoices", "Id", 83501),
            1008 => (8350, "AppChoices", "Id", 83501),
            1009 => (8360, "AppChoicesGroups", "Id", 83601),
            1016 => (8370, "Employee", "EmployeeId", 83701),
            1017 => (8410, "State", "Id", 84101),
            1018 => (8420, "City", "Id", 84201),
            1019 => (8430, "Documents", "DocumentId", 84301),
            1020 => (8440, "Notes", "NoteId", 84401),
            1021 or 1022 => (8450, "ApplicationLogs", "ApplicationLogId", 84501),
            1024 => (8470, "Users", "UserId", 84701),
            1025 => (8480, "Roles", "Id", 84801),
            1026 => (8490, "UserSessionRecords", "Id", 84901),
            1027 => (8500, "UserAccountActivity", "Id", 85001),
            1028 or 1029 => (8510, "UserRoleAssignments", "UserRoleId", 85101),
            1039 or 1041 => (8640, "NotificationAdminRecipientRows", "UserId", 86401),
            1040 => (8650, "NotificationAdminActivityRows", "HistoryId", 86501),
            1037 or 1038 => (8630, "NotificationPublishedGridRows", "NotificationId", 86301),
            1033 or 1034 or 1035 or 1036 => (8620, "NotificationRecipientGridRows", "NotificationId", 86201),
            _ => throw new ApiProblem(404, "Unregistered GridId")
        };
        if (c.Grid.TableId != rootTable || c.Grid.RowIdColumnId != rowId || c.Grid.SchemaVersion < 1 || c.Columns.Count < 2)
            throw new InvalidOperationException("Invalid approved Grid metadata");
        if (c.Columns.Select(x => x.ColumnId).Distinct().Count() != c.Columns.Count)
            throw new InvalidOperationException("Duplicate Grid ColumnIds");
        if (c.Sources.Count(x => x.ParentSourceId == null) != 1 || !c.Sources.Any(x => x.GridId == c.Grid.GridId && x.TableId == rootTable && x.ParentSourceId == null && x.RelationId == null))
            throw new InvalidOperationException("Invalid root GridSource");
        if (!c.Tables.Any(x => x.TableId == rootTable && x.TableName == tableName && x.PrimaryKeyColumnId == rowId))
            throw new InvalidOperationException("Invalid registered root table");
        if (!c.Columns.Any(x => x.ColumnId == rowId && x.TableId == rootTable && x.ColumnName == rowIdName))
            throw new InvalidOperationException("Invalid RowIdColumnId");
        if (c.Tables.Count != 1 || c.Sources.Count != 1 || c.Columns.Any(column => column.TableId != rootTable))
            throw new InvalidOperationException("Unapproved single-root Grid source");
        if (c.Grid.GridId == 1024 && c.Columns.Any(column => !new[] { "UserId", "UserCode", "DisplayName", "Email", "IsActive", "ActivatedUtc", "CreatedUtc" }.Contains(column.ColumnName)))
            throw new InvalidOperationException("Unapproved account column");
        if (c.Grid.GridId is >= 1033 and <= 1036 && c.Columns.Any(column => !new[]
            { "NotificationId", "Severity", "EventType", "RelatedEntityName", "CreatedUtc", "State", "ReadUtc", "PostponedUntilUtc", "StartsUtc", "ExpiresUtc", "Subject", "Category", "LockMode" }.Contains(column.ColumnName)))
            throw new InvalidOperationException("Unapproved notification column");
        if (c.Grid.GridId is 1037 or 1038 && c.Columns.Any(column => !new[]
            { "NotificationId", "Subject", "Severity", "LockMode", "Category", "SenderUserId", "CreatedUtc", "StartsUtc", "ExpiresUtc", "Recipients", "ReadCount", "AcknowledgedCount", "ClosedCount" }.Contains(column.ColumnName)))
            throw new InvalidOperationException("Unapproved published notification column");
        if (c.Grid.GridId is (1039 or 1041) && c.Columns.Any(column => !new[]
            { "UserId", "NotificationId", "UserCode", "DisplayName", "ReadUtc", "ResolvedUtc", "ClosedUtc", "PostponedUntilUtc", "PostponeCount", "State" }.Contains(column.ColumnName)))
            throw new InvalidOperationException("Unapproved recipient column");
        if (c.Grid.GridId == 1040 && c.Columns.Any(column => !new[]
            { "HistoryId", "NotificationId", "UserId", "UserCode", "ActionName", "OccurredUtc", "Note", "ActorUserId" }.Contains(column.ColumnName)))
            throw new InvalidOperationException("Unapproved notification activity column");
        foreach (var col in c.Columns)
        {
            if (!c.TableColumns.Any(x => x.ColumnId == col.ColumnId && x.TableId == col.TableId && x.ColumnName == col.ColumnName && x.DataType == col.DataType) || !c.Tables.Any(x => x.TableId == col.TableId) || !c.PhysicalColumns.Any(x => x.TableId == col.TableId && x.ColumnName == col.ColumnName))
                throw new InvalidOperationException("Unregistered / missing physical Grid column: " + col.ColumnId);
        }

        // Membership view keys project UserRoles.UserRoleId across primary-key joins,
        // preserving the underlying INT primary key without an indexed view.
        if (c.Grid.GridId is not (1026 or 1028 or 1029 or 1033 or 1034 or 1035 or 1036 or 1037 or 1038 or 1039 or 1040 or 1041) && !c.PhysicalColumns.Any(x => x.TableId == rootTable && x.ColumnName == rowIdName && x.IsUnique))
            throw new InvalidOperationException("Grid RowId is not unique");
    }

    private static void ValidateStandard(GridCatalog c)
    {
        var g = c.Grid;
        if (!IsStandardId(g.GridId) || g.ExecutionRouteKey is not null || g.SchemaVersion < 1
            || c.Tables.Count != 1 || c.Sources.Count != 1 || c.Columns.Count < 2)
            throw new InvalidOperationException("Invalid Standard Grid registration");
        var table = c.Tables[0];
        var source = c.Sources[0];
        if (!table.IsStandardGridSource || IsProtectedRoot(table.TableName) || table.TableId != g.TableId
            || table.PrimaryKeyColumnId != g.RowIdColumnId || source.GridId != g.GridId
            || source.TableId != g.TableId || source.ParentSourceId is not null || source.RelationId is not null)
            throw new InvalidOperationException("Unapproved Standard Grid source");
        var key = c.Columns.SingleOrDefault(x => x.ColumnId == g.RowIdColumnId);
        if (key is null || key.DataType != "integer" || key.TableId != g.TableId
            || !c.PhysicalColumns.Any(x => x.TableId == g.TableId && x.ColumnName == key.ColumnName
                && x.SqlType == "int" && x.IsUnique && !x.IsNullable && x.IsTable))
            throw new InvalidOperationException("Standard RowId must be a non-null unique INT");
        if (table.SoftDeleteColumnName is { } softDelete && !c.PhysicalColumns.Any(x =>
            x.TableId == g.TableId && x.ColumnName == softDelete && x.SqlType == "bit" && !x.IsNullable))
            throw new InvalidOperationException("Invalid Standard soft-delete column");
        if (c.Columns.Select(x => x.ColumnId).Distinct().Count() != c.Columns.Count)
            throw new InvalidOperationException("Duplicate Grid ColumnIds");
        foreach (var col in c.Columns)
        {
            if (col.TableId != g.TableId || !c.TableColumns.Any(x => x.ColumnId == col.ColumnId
                && x.TableId == col.TableId && x.ColumnName == col.ColumnName && x.DataType == col.DataType)
                || !c.PhysicalColumns.Any(x => x.TableId == g.TableId && x.ColumnName == col.ColumnName
                    && x.IsTable && IsCompatibleType(col.DataType, x.SqlType)))
                throw new InvalidOperationException("Invalid Standard projection column: " + col.ColumnId);
        }
    }

    internal static bool IsStandardId(int id) => id is >= 1010 and <= 1015 or >= 1042 and <= 1999;

    internal static bool IsProtectedRoot(string name) =>
        new[] { "Users", "Roles", "UserRoles", "ApplicationLogs", "Phones", "Addresses", "Documents", "Notes",
            "AppChoices", "AppChoicesGroups", "FileAsset", "UserSessions" }.Contains(name, StringComparer.OrdinalIgnoreCase)
        || new[] { "App", "User", "Notification", "Document", "Profile" }.Any(prefix => name.StartsWith(prefix, StringComparison.OrdinalIgnoreCase));

    private static bool IsCompatibleType(string logical, string physical) => logical switch
    {
        "integer" => physical is "int" or "smallint" or "tinyint",
        "boolean" => physical == "bit",
        "decimal" => physical is "decimal" or "numeric" or "money" or "smallmoney",
        "float" => physical is "float" or "real",
        "date" => physical == "date",
        "datetime" => physical is "datetime" or "datetime2" or "smalldatetime",
        "text" => physical is "varchar" or "nvarchar" or "char" or "nchar" or "bigint" or "time"
            or "datetime2" or "datetimeoffset" or "uniqueidentifier",
        _ => false
    };

    private const string Sql = """
        SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey FROM dbo.AppGrids WHERE GridId=@GridId;
        SELECT gc.GridId,gc.ColumnId,tc.TableId,tc.ColumnName,tc.DataType,gc.ColumnHeader,gc.ColumnOrder,gc.IsHidden,gc.IsLink
          FROM dbo.AppGridColumns gc JOIN dbo.AppColumns tc ON gc.ColumnId=tc.ColumnId WHERE gc.GridId=@GridId ORDER BY gc.ColumnOrder;
        SELECT t.TableId,t.TableName,t.PrimaryKeyColumnId,t.TableLabel,t.SoftDeleteColumnName,t.IsStandardGridSource FROM dbo.[AppTables] t
          WHERE EXISTS (SELECT 1 FROM dbo.AppColumns tc JOIN dbo.AppGridColumns gc ON tc.ColumnId=gc.ColumnId
            WHERE tc.TableId=t.TableId AND gc.GridId=@GridId);
        SELECT tc.ColumnId,tc.TableId,tc.ColumnName,tc.DataType FROM dbo.AppColumns tc
          JOIN dbo.AppGridColumns gc ON gc.ColumnId=tc.ColumnId WHERE gc.GridId=@GridId;
        SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM dbo.AppGridSources WHERE GridId=@GridId;
        SELECT t.TableId,c.name AS ColumnName,TYPE_NAME(c.system_type_id) AS SqlType,
          CAST(CASE WHEN EXISTS (
            SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
             WHERE i.object_id=pt.object_id AND i.is_unique=1 AND i.is_disabled=0 AND i.has_filter=0 AND i.is_hypothetical=0 AND ic.column_id=c.column_id AND ic.key_ordinal=1
             AND (SELECT COUNT(*) FROM sys.index_columns allKeys WHERE allKeys.object_id=i.object_id AND allKeys.index_id=i.index_id AND allKeys.key_ordinal>0)=1
          ) THEN 1 ELSE 0 END AS bit) AS IsUnique, c.is_nullable AS IsNullable, CAST(CASE WHEN pt.type='U' THEN 1 ELSE 0 END AS bit) AS IsTable
          FROM dbo.[AppTables] t JOIN sys.objects pt ON pt.type IN ('U','V') AND pt.name=t.TableName AND pt.schema_id=SCHEMA_ID(N'dbo')
          JOIN sys.columns c ON c.object_id=pt.object_id
          WHERE EXISTS (SELECT 1 FROM dbo.AppColumns tc JOIN dbo.AppGridColumns gc ON tc.ColumnId=gc.ColumnId
            WHERE tc.TableId=t.TableId AND gc.GridId=@GridId);
        """;
}
