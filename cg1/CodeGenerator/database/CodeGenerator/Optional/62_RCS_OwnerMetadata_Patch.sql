-- Native-reviewed 8 December 2026. Scope: seven missing SQL type facts only.
-- Prerequisites and conflict guards are enforced below. Test on a backup first.
-- Native isolated SQL Server 2022: first run 7 rows; second run 0; conflict rollback passed.
-- No business rows, layout definitions, API routes, tables or keys are changed.
-- This patch fixes related-owner validation; it does NOT complete Employee generation metadata.
-- Before execution, retain the current SqlDataType values for the seven identities listed in @Expected.
-- Rollback: restore ONLY values changed by this execution from that before-run record, using
-- the exact (TableID, ColumnID), and only after checking no later metadata edit occurred.
-- Do not blanket-null types or restore a full database over later business changes.
-- If no before-run record exists, use your database backup to recover/review those metadata values.
-- SFP/BPS/DMP/Full Relationship Designer remain on hold.

-- RCS-V1: execute in the CURRENT Code Generator metadata database.
-- Metadata-only, idempotent; no schema changes, design deletion or business data writes.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_ID() <= 4 OR @@TRANCOUNT <> 0 THROW 51000, 'Select the application database and close any existing transaction first.', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'SqlDataType') IS NULL THROW 51000, 'Required AppColumns SQL properties missing. Apply the existing 61_AppColumns_Sql_Properties.sql first.', 1;
IF COL_LENGTH(N'dbo.AppGrids', N'ExecutionRouteKey') IS NULL THROW 51000, 'Registered grid execution metadata missing; stop and inspect database version.', 1;
DECLARE @Expected TABLE(TableID int, ColumnID int, TableName sysname, ColumnName sysname, SqlType nvarchar(32), PRIMARY KEY(TableID,ColumnID));
INSERT @Expected VALUES
(8370,83701,N'Employee',N'EmployeeId',N'int'),
(8330,83301,N'Addresses',N'addressId',N'int'),
(8330,83302,N'Addresses',N'entityId',N'nvarchar'),
(8330,83402,N'Addresses',N'entityTypeId',N'int'),
(8330,83303,N'Addresses',N'addressType',N'nvarchar'),
(8330,83304,N'Addresses',N'completeAddress',N'nvarchar'),
(8330,83305,N'Addresses',N'map',N'bit');
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @LockResult int;
    EXEC @LockResult=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=10000;
    IF @LockResult < 0 THROW 51000, 'Unable to acquire metadata lock. Retry when Designer saves have stopped.', 1;
    IF EXISTS(SELECT 1 FROM @Expected e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables t WHERE t.TableID=e.TableID AND t.TableName=e.TableName) OR NOT EXISTS(SELECT 1 FROM dbo.AppColumns c WHERE c.TableID=e.TableID AND c.ColumnID=e.ColumnID AND c.ColumnName=e.ColumnName) OR NOT EXISTS(SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS p WHERE p.TABLE_SCHEMA='dbo' AND p.TABLE_NAME=e.TableName AND p.COLUMN_NAME=e.ColumnName AND p.DATA_TYPE=e.SqlType))
        THROW 51000, 'Metadata identities or physical SQL types differ from the reviewed Employee/Addresses contract. No changes applied.', 1;
    IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableID=8370 AND PrimaryKeyColumnId=83701) OR NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableID=8330 AND PrimaryKeyColumnId=83301)
        THROW 51000, 'Registered primary key differs from the reviewed contract.', 1;
    IF NOT EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridID=1006 AND TableID=8330 AND RowIdColumnId=83301 AND ExecutionMode='Specialized' AND ExecutionRouteKey='OwnerAddresses')
        THROW 51000, 'GridID 1006 does not match the registered OwnerAddresses contract.', 1;
    IF (SELECT COUNT(*) FROM dbo.EntityTypes WHERE entityTypeCode='EMP' AND isActive=1)<>1
        THROW 51000, 'Expected exactly one active EMP entity type. Review EntityTypes; no changes applied.', 1;
    IF EXISTS(SELECT 1 FROM @Expected e JOIN dbo.AppColumns c ON c.TableID=e.TableID AND c.ColumnID=e.ColumnID WHERE NULLIF(LTRIM(RTRIM(c.SqlDataType)),N'') IS NOT NULL AND c.SqlDataType<>e.SqlType)
        THROW 51000, 'An existing SQL type conflicts with the reviewed physical schema. No existing type overwritten.', 1;
    UPDATE c SET SqlDataType=e.SqlType
    FROM dbo.AppColumns c JOIN @Expected e ON c.TableID=e.TableID AND c.ColumnID=e.ColumnID
    WHERE NULLIF(LTRIM(RTRIM(c.SqlDataType)),N'') IS NULL;
    DECLARE @Updated int=@@ROWCOUNT;
    COMMIT TRANSACTION;
    SELECT DB_NAME() AS DatabaseName,@Updated AS UpdatedMetadataRows;
    SELECT c.TableID,c.ColumnID,c.ColumnName,c.SqlDataType FROM dbo.AppColumns c JOIN @Expected e ON c.TableID=e.TableID AND c.ColumnID=e.ColumnID ORDER BY c.TableID,c.ColumnID;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
