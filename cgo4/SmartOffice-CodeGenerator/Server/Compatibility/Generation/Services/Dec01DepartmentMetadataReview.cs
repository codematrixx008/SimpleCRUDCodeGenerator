namespace CodeGenerator.Api.Generation.Services;

/// <summary>Wrap the existing same-identity metadata renderer for the installed Dec01 contract.
/// This emits text only. The generator never executes the script.</summary>
internal static class Dec01DepartmentMetadataReview
{
    public static string Wrap(string metadata) => """
        -- Department metadata: separate compatible development database only.
        -- Shared metadata database: Final Save already persisted these values; do not run this script.
        -- Back up the destination and review all values before enabling the update.
        -- No business records, physical schema, grid/option dispatch, or toolbar actions are changed.
        -- Existing layout and grid identities must match, including the explicit Parent Tab.
        SET NOCOUNT ON;
        SET XACT_ABORT ON;
        DECLARE @TargetDatabase sysname = N'';
        DECLARE @ApproveMetadataUpdate bit = 0;
        IF DB_ID() <= 4 OR ISNULL(@TargetDatabase, N'') = N'' OR DB_NAME() <> @TargetDatabase
            THROW 51030, N'Select and explicitly name the separate development database.', 1;
        IF ISNULL(@ApproveMetadataUpdate, 0) <> 1
            THROW 51031, N'Review and back up destination metadata before approving this update.', 1;
        IF @@TRANCOUNT <> 0 THROW 51022, N'Use a dedicated connection without an open transaction.', 1;
        SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
        BEGIN TRY
            BEGIN TRANSACTION;
            DECLARE @MetadataLockResult int;
            EXEC @MetadataLockResult = sys.sp_getapplock
                @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
                @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 10000;
            IF @MetadataLockResult < 0 THROW 51024, N'Cannot acquire application metadata lock.', 1;
            IF OBJECT_ID(N'dbo.usp_Grid_Execute', N'P') IS NULL
               OR OBJECT_ID(N'dbo.usp_Grid_ExecuteCore', N'P') IS NULL
               OR OBJECT_ID(N'dbo.SP_AppDropdownOptions_Get', N'P') IS NULL
               OR OBJECT_ID(N'dbo.usp_AppColumnMetadata_Get', N'P') IS NULL
               OR OBJECT_ID(N'dbo.vw_AppColumnMetadata', N'V') IS NULL
               OR COL_LENGTH(N'dbo.AppTables', N'IsStandardGridSource') IS NULL
               OR COL_LENGTH(N'dbo.AppGrids', N'ExecutionMode') IS NULL
               OR COL_LENGTH(N'dbo.AppGrids', N'ExecutionRouteKey') IS NULL
                THROW 51032, N'Installed Dec01 metadata/grid/options contract is missing.', 1;
            IF OBJECT_ID(N'dbo.Department', N'U') IS NULL
                THROW 51033, N'Existing Department physical table is required.', 1;
            IF EXISTS (
                SELECT * FROM (VALUES
                    (N'Id',56,4,0,1), (N'Code',231,60,0,0), (N'Name',231,300,0,0),
                    (N'CityName',231,300,1,0), (N'IsActive',104,1,0,0),
                    (N'CreatedUtc',42,7,0,0), (N'RowVersion',189,8,0,0), (N'Category',231,60,1,0)
                ) AS expected(ColumnName, TypeId, ByteLength, IsNullable, IsIdentity)
                EXCEPT
                SELECT name, CONVERT(int, system_type_id), CONVERT(int, max_length),
                    CONVERT(int, is_nullable), CONVERT(int, is_identity)
                FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Department')
            ) OR (SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Department')) <> 8
                THROW 51033, N'Department physical columns differ; reviewed migration required.', 1;
            IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Department') AND name = N'CreatedUtc' AND scale = 3)
                THROW 51033, N'Department UTC timestamp precision differs.', 1;
            IF NOT EXISTS (
                SELECT 1 FROM sys.indexes i
                JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
                JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                WHERE i.object_id = OBJECT_ID(N'dbo.Department') AND i.is_primary_key = 1
                    AND ic.key_ordinal = 1 AND c.name = N'Id'
                    AND NOT EXISTS (SELECT 1 FROM sys.index_columns x WHERE x.object_id = i.object_id AND x.index_id = i.index_id AND x.key_ordinal > 1)
            ) THROW 51033, N'Department primary key differs.', 1;
        """ + "\n" + metadata + "\n" + """
            COMMIT TRANSACTION;
        END TRY
        BEGIN CATCH
            IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
            SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
            THROW;
        END CATCH;
        SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
        GO
        """ + "\n";
}
