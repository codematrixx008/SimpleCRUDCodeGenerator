-- Run ONLY in a disposable, fresh SmartOffice_GridReuseTest database after Combined_Setup.sql.
-- This fixture is intentionally outside database/ and never included in production SQL.
SET NOCOUNT ON;
IF DB_NAME()<>N'SmartOffice_GridReuseTest'
    THROW 52000,'Use the isolated SmartOffice_GridReuseTest database only',1;
IF OBJECT_ID(N'dbo.GridReuseSample',N'U') IS NOT NULL
    OR EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId=1090)
    OR EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=9900)
    OR EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId BETWEEN 99001 AND 99005)
    OR EXISTS(SELECT 1 FROM dbo.AppGridSources WHERE SourceId=1090)
    THROW 52000,'Test fixture identifiers are already in use',1;
BEGIN TRY
    CREATE TABLE dbo.GridReuseSample
    (
        Id int NOT NULL PRIMARY KEY,
        Name nvarchar(60) NOT NULL,
        Amount decimal(12,2) NOT NULL,
        EffectiveDate date NOT NULL,
        IsDeleted bit NOT NULL
    );
    INSERT dbo.GridReuseSample VALUES(1,N'Alpha',10.50,'20260101',0),
        (2,N'Beta',20.00,'20260102',0),(3,N'Deleted',30.00,'20260103',1);
    INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName,IsStandardGridSource)
        VALUES(9900,N'GridReuseSample',99001,N'Grid reuse sample',N'IsDeleted',1);
    INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES
        (99001,9900,N'Id',N'integer'),(99002,9900,N'Name',N'text'),
        (99003,9900,N'Amount',N'decimal'),(99004,9900,N'EffectiveDate',N'date'),(99005,9900,N'IsDeleted',N'boolean');
    INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
        VALUES(1090,9900,99001,NULL,1,'Standard',NULL);
    INSERT dbo.AppGridSources(SourceId,GridId,TableId) VALUES(1090,1090,9900);
    INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,DisplayType)
        VALUES(1090,99001,N'Id',0,1,N'integer'),(1090,99002,N'Name',1,0,N'text'),
              (1090,99003,N'Amount',2,0,N'decimal'),(1090,99004,N'Effective date',3,0,N'date');
    DECLARE @response nvarchar(max), @request nvarchar(max);
    EXEC dbo.USP_Grid_Execute @Operation=N'Chooser',@RequestJson=N'{"GridId":1090}',@ResponseJson=@response OUTPUT;
    IF ISNULL(JSON_VALUE(@response,'$.RowIdColumnId'),'')<>N'99001' THROW 52001,'Chooser contract failed',1;
    SET @request=N'{"GridId":1090,"PageNumber":1,"PageSize":1,"ColumnIds":[99002,99003,99004]}';
    EXEC dbo.USP_Grid_Execute @Operation=N'Query',@RequestJson=@request,@ResponseJson=@response OUTPUT;
    IF ISNULL(TRY_CONVERT(int,JSON_VALUE(@response,'$.Data.TotalCount')),-1)<>2
        OR ISNULL(JSON_VALUE(@response,'$.Data.Rows[0]."99002"'),'')<>N'Alpha'
        OR ISNULL(JSON_VALUE(@response,'$.Data.Rows[0]."99003"'),'')<>N'10.50'
        THROW 52001,'Query pagination/soft delete/decimal contract failed',1;
    SET @request=N'{"GridId":1090,"PageNumber":1,"PageSize":2,"Search":"Beta","ColumnIds":[99002,99003,99004]}';
    EXEC dbo.USP_Grid_Execute @Operation=N'Query',@RequestJson=@request,@ResponseJson=@response OUTPUT;
    IF ISNULL(TRY_CONVERT(int,JSON_VALUE(@response,'$.Data.TotalCount')),-1)<>1 THROW 52001,'Search failed',1;
    EXEC dbo.USP_Grid_Execute @Operation=N'Distinct',@RequestJson=N'{"GridId":1090,"ColumnId":99002}',@ResponseJson=@response OUTPUT;
    IF ISNULL(TRY_CONVERT(int,JSON_VALUE(@response,'$.totalDistinct')),-1)<>2 THROW 52001,'Distinct failed',1;
    BEGIN TRANSACTION;
    UPDATE dbo.AppGridColumns SET ColumnHeader=N'Updated name' WHERE GridId=1090 AND ColumnId=99002;
    UPDATE dbo.AppGrids SET SchemaVersion=2 WHERE GridId=1090;
    COMMIT;
    EXEC dbo.USP_Grid_Execute @Operation=N'Chooser',@RequestJson=N'{"GridId":1090}',@ResponseJson=@response OUTPUT;
    IF ISNULL(JSON_VALUE(@response,'$.SchemaVersion'),'')<>N'2' OR CHARINDEX(N'Updated name',@response)=0
        THROW 52001,'Metadata refresh failed',1;
    BEGIN TRY
        EXEC dbo.USP_Grid_Execute @Operation=N'Export',@RequestJson=N'{"GridId":1090,"Format":"csv"}',@ResponseJson=@response OUTPUT;
        THROW 52002,'Unexpected new Grid export access',1;
    END TRY
    BEGIN CATCH
        IF ERROR_NUMBER()<>51200 THROW;
    END CATCH;
    BEGIN TRY
        EXEC dbo.USP_Grid_Execute @Operation=N'Chooser',@RequestJson=N'{"GridId":1090,"gridid":1024}',@ResponseJson=@response OUTPUT;
        THROW 52002,'Unexpected duplicate GridId acceptance',1;
    END TRY
    BEGIN CATCH
        IF ERROR_NUMBER()<>51202 THROW;
    END CATCH;
    UPDATE dbo.AppColumns SET DataType=N'integer' WHERE ColumnId=99002;
    BEGIN TRY
        EXEC dbo.USP_Grid_Execute @Operation=N'Chooser',@RequestJson=N'{"GridId":1090}',@ResponseJson=@response OUTPUT;
        THROW 52002,'Unexpected mismatched projection type acceptance',1;
    END TRY
    BEGIN CATCH
        IF ERROR_NUMBER()<>51207 THROW;
    END CATCH;
    UPDATE dbo.AppColumns SET DataType=N'text' WHERE ColumnId=99002;
    BEGIN TRY
        UPDATE dbo.AppGrids SET ExecutionMode='Standard',ExecutionRouteKey=NULL WHERE GridId=1024;
        THROW 52002,'Unexpected protected GridId downgrade',1;
    END TRY
    BEGIN CATCH
        IF ERROR_NUMBER()<>547 THROW;
    END CATCH;
    UPDATE dbo.AppTables SET IsStandardGridSource=0 WHERE TableId=9900;
    BEGIN TRY
        EXEC dbo.USP_Grid_Execute @Operation=N'Chooser',@RequestJson=N'{"GridId":1090}',@ResponseJson=@response OUTPUT;
        THROW 52002,'Unexpected unapproved source access',1;
    END TRY
    BEGIN CATCH
        IF ERROR_NUMBER()<>51207 THROW;
    END CATCH;
    DELETE dbo.AppGridUserPreferences WHERE GridId=1090;
    DELETE dbo.AppGridColumns WHERE GridId=1090;
    DELETE dbo.AppGridSources WHERE GridId=1090;
    DELETE dbo.AppGrids WHERE GridId=1090;
    DELETE dbo.AppColumns WHERE TableId=9900;
    DELETE dbo.AppTables WHERE TableId=9900;
    DROP TABLE dbo.GridReuseSample;
    PRINT 'Grid reuse SQL smoke passed.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT>0 ROLLBACK;
    DELETE dbo.AppGridUserPreferences WHERE GridId=1090;
    DELETE dbo.AppGridColumns WHERE GridId=1090;
    DELETE dbo.AppGridSources WHERE GridId=1090;
    DELETE dbo.AppGrids WHERE GridId=1090;
    DELETE dbo.AppColumns WHERE TableId=9900;
    DELETE dbo.AppTables WHERE TableId=9900;
    DROP TABLE IF EXISTS dbo.GridReuseSample;
    THROW;
END CATCH;
