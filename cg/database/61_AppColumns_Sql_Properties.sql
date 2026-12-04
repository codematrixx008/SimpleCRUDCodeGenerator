/* CG-Rebuild-V1: user-approved application metadata extension.
   Run manually against the common isolated development database before starting updated API.
   Only dbo.AppColumns schema is changed; existing rows retain NULL (unknown).
   COL_LENGTH checks this application-owned metadata table for idempotence only.
   No business-table catalog discovery, SQL generation or automatic migration. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_ID() <= 4 THROW 51061, 'Select a user database.', 1;
IF @@TRANCOUNT <> 0 THROW 51061, 'Use a dedicated connection.', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @LockResult61 int;
    EXEC @LockResult61 = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 10000;
    IF @LockResult61 < 0 THROW 51061, 'Cannot acquire metadata lock.', 1;
    IF COL_LENGTH(N'dbo.AppColumns', N'SqlDataType') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlDataType] nvarchar(32) NULL;
    IF COL_LENGTH(N'dbo.AppColumns', N'SqlIsNullable') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlIsNullable] bit NULL;
    IF COL_LENGTH(N'dbo.AppColumns', N'SqlIsIdentity') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlIsIdentity] bit NULL;
    IF COL_LENGTH(N'dbo.AppColumns', N'SqlDefaultExpression') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlDefaultExpression] nvarchar(2000) NULL;
    IF COL_LENGTH(N'dbo.AppColumns', N'SqlIsComputed') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlIsComputed] bit NULL;
    IF COL_LENGTH(N'dbo.AppColumns', N'SqlComputedExpression') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlComputedExpression] nvarchar(2000) NULL;
    IF COL_LENGTH(N'dbo.AppColumns', N'SqlIsRowVersion') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlIsRowVersion] bit NULL;
    IF COL_LENGTH(N'dbo.AppColumns', N'SqlScale') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlScale] int NULL;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
