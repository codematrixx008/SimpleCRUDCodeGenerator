using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Repositories;

/// <summary>Validates new Standard roots against the Dec01 runtime policy. Existing specialized routes are untouched.</summary>
internal static class StandardGridSourcePolicy
{
    internal const string PhysicalEligibilitySql = """
        SELECT COUNT(*) FROM sys.tables t
        JOIN sys.schemas s ON s.schema_id=t.schema_id
        JOIN sys.columns c ON c.object_id=t.object_id
        WHERE s.name=N'dbo' AND t.name=@TableName AND c.name=@KeyName
          AND TYPE_NAME(c.system_type_id)=N'int' AND c.is_nullable=0
          AND t.name NOT IN (N'Users',N'Roles',N'UserRoles',N'ApplicationLogs',N'Phones',N'Addresses',
              N'Documents',N'Notes',N'AppChoices',N'AppChoicesGroups',N'FileAsset',N'UserSessions')
          AND t.name NOT LIKE N'App%' AND t.name NOT LIKE N'User%' AND t.name NOT LIKE N'Notification%'
          AND t.name NOT LIKE N'Document%' AND t.name NOT LIKE N'Profile%'
          AND EXISTS (SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic
              ON ic.object_id=i.object_id AND ic.index_id=i.index_id
              WHERE i.object_id=t.object_id AND i.is_unique=1 AND i.is_disabled=0
                AND i.has_filter=0 AND i.is_hypothetical=0 AND ic.column_id=c.column_id AND ic.key_ordinal=1
                AND (SELECT COUNT(*) FROM sys.index_columns k WHERE k.object_id=i.object_id
                    AND k.index_id=i.index_id AND k.key_ordinal>0)=1)
          AND (@SoftDeleteColumnName IS NULL OR EXISTS (SELECT 1 FROM sys.columns d
              WHERE d.object_id=t.object_id AND d.name=@SoftDeleteColumnName
                AND TYPE_NAME(d.system_type_id)=N'bit' AND d.is_nullable=0));
        """;

    internal static async Task ValidateNewGridAsync(DesignerWriteContext db, DesignerGrid grid, DesignerGridSource[] sources)
    {
        if (grid.GridID is < 1042 or > 1999 || grid.ExecutionMode != "Standard" || grid.ExecutionRouteKey is not null ||
            sources.Length != 1 || sources[0].TableID != grid.TableID || sources[0].ParentSourceId is not null || sources[0].RelationId is not null)
            throw new MetadataValidationException("New Standard grids require an unused ID from 1042–1999 and exactly one root source.");
        var eligible = await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppTables t JOIN dbo.AppColumns c
                ON c.TableID=t.TableID AND c.ColumnID=t.PrimaryKeyColumnId
            WHERE t.TableID=@TableID AND t.IsStandardGridSource=1 AND c.ColumnID=@RowIdColumnId AND c.DataType=N'integer';
            """, grid);
        if (eligible != 1) throw new MetadataValidationException("Authorize the registered table as a Standard Grid Source first.");
        var valid = await db.ScalarAsync<int>("""
            DECLARE @TableName sysname, @KeyName sysname, @SoftDeleteColumnName sysname;
            SELECT @TableName=a.TableName, @KeyName=k.ColumnName, @SoftDeleteColumnName=a.SoftDeleteColumnName
            FROM dbo.AppTables a JOIN dbo.AppColumns k ON k.TableID=a.TableID AND k.ColumnID=a.PrimaryKeyColumnId
            WHERE a.TableID=@TableID;
            """ + "\n" + PhysicalEligibilitySql, grid);
        if (valid != 1) throw new MetadataValidationException("The physical table is not an eligible Standard root.");
    }
}
