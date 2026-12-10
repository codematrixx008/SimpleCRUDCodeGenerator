/* SmartOffice CG-V2 HF05 — FULL DESIGNER METADATA RESET
   DEVELOPMENT/TEST database only. Back up first. Stop CG and Real Project.
   Preview by default: @Apply=0. Review counts and DB_NAME(), then set @Apply=1
   and execute this ENTIRE batch. All existing designs (including new designs)
   are intentionally removed. No table, column, constraint or procedure is dropped.
   ToolbarActions, AppTables, AppColumns, AppColumnProperties, catalogs and all
   business data are preserved. Retained toolbar rows can reference old tab IDs.
   @ResetGrids=1 also deletes ALL grid definitions and user grid preferences;
   set to 0 to retain grids (including their old OpenTabId values).
   This is a manual reset, never an automatic startup/fresh-setup migration.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @Apply bit = 0;
DECLARE @ResetGrids bit = 1;
IF DB_ID() <= 4 OR @@TRANCOUNT <> 0
    THROW 51067, 'Select the CG development database; close any open transaction.', 1;
IF @Apply IS NULL OR @ResetGrids IS NULL
    THROW 51067, 'Reset flags must be 0 or 1.', 1;

DECLARE @Plan TABLE (
    Seq int PRIMARY KEY, TableName sysname NOT NULL UNIQUE,
    ObjectID int NULL, RowsBefore bigint NULL, RowsAfter bigint NULL
);
INSERT @Plan (Seq,TableName) VALUES
    (10,N'AppLayoutProperties'),(20,N'AppLayoutMappings'),
    (30,N'AppPages'),(40,N'AppTabs'),(50,N'AppSections');
IF @ResetGrids=1
    INSERT @Plan (Seq,TableName) VALUES
        (60,N'AppGridUserPreferences'),(70,N'AppGridColumns'),
        (80,N'AppGridSources'),(90,N'AppGrids');

BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @lockResult int;
    EXEC @lockResult=sys.sp_getapplock
        @Resource=N'PTSOfficeEmployee.ApplicationMetadata', @LockMode=N'Exclusive',
        @LockOwner=N'Transaction', @LockTimeout=10000;
    IF @lockResult<0 THROW 51067,'Cannot acquire metadata lock. Stop other sessions.',1;

    -- MPM is optional. Never compile a query referencing the optional CrudModuleID column.
    DECLARE @HasBinding bit=CASE WHEN COL_LENGTH(N'dbo.AppPages',N'CrudModuleID') IS NULL THEN 0 ELSE 1 END;
    DECLARE @HasRegistry bit=CASE WHEN OBJECT_ID(N'dbo.AppCrudModules',N'U') IS NULL THEN 0 ELSE 1 END;
    IF @HasBinding<>@HasRegistry
        THROW 51067,'Partial MPM schema detected. Review before resetting.',1;
    IF @HasRegistry=1 INSERT @Plan(Seq,TableName) VALUES(100,N'AppCrudModules');
    UPDATE @Plan SET ObjectID=OBJECT_ID(N'dbo.'+QUOTENAME(TableName),N'U');
    IF EXISTS(SELECT 1 FROM @Plan WHERE ObjectID IS NULL)
        THROW 51067,'Required reset table missing. Verify database and CG prerequisites.',1;
    IF OBJECT_ID(N'dbo.AppTables',N'U') IS NULL OR OBJECT_ID(N'dbo.AppColumns',N'U') IS NULL
       OR OBJECT_ID(N'dbo.AppColumnProperties',N'U') IS NULL OR OBJECT_ID(N'dbo.ToolbarActions',N'U') IS NULL
        THROW 51067,'Required preserved metadata table missing. Verify database.',1;

    -- Fail closed if the live schema differs: never disable constraints or allow
    -- cascades/trigger side effects, including writes to preserved tables.
    IF EXISTS(SELECT 1 FROM sys.foreign_keys fk JOIN @Plan dst ON dst.ObjectID=fk.referenced_object_id
              LEFT JOIN @Plan src ON src.ObjectID=fk.parent_object_id
              WHERE src.ObjectID IS NULL OR fk.delete_referential_action<>0
                 OR (src.ObjectID<>dst.ObjectID AND src.Seq>=dst.Seq))
    BEGIN
        SELECT fk.name AS BlockingForeignKey, OBJECT_SCHEMA_NAME(fk.parent_object_id) AS ReferencingSchema,
               OBJECT_NAME(fk.parent_object_id) AS ReferencingTable, dst.TableName AS ReferencedTable,
               fk.delete_referential_action_desc AS DeleteAction
        FROM sys.foreign_keys fk JOIN @Plan dst ON dst.ObjectID=fk.referenced_object_id
        LEFT JOIN @Plan src ON src.ObjectID=fk.parent_object_id
        WHERE src.ObjectID IS NULL OR fk.delete_referential_action<>0
           OR (src.ObjectID<>dst.ObjectID AND src.Seq>=dst.Seq);
        THROW 51067,'Unexpected FK dependency or cascade. No reset performed.',1;
    END;
    IF EXISTS(SELECT 1 FROM sys.triggers t JOIN @Plan p ON p.ObjectID=t.parent_id
              JOIN sys.trigger_events e ON e.object_id=t.object_id
              WHERE t.is_disabled=0 AND e.type_desc=N'DELETE')
        THROW 51067,'Unexpected enabled DELETE trigger. No reset performed.',1;

    DECLARE @Seq int=0,@Name sysname,@Sql nvarchar(max),@Count bigint;
    -- Lock every target table until commit/rollback so preview counts and deletes
    -- refer to the same data during this execution.
    WHILE EXISTS(SELECT 1 FROM @Plan WHERE Seq>@Seq)
    BEGIN
        SELECT TOP(1) @Seq=Seq,@Name=TableName FROM @Plan WHERE Seq>@Seq ORDER BY Seq;
        SET @Sql=N'SELECT @n=COUNT_BIG(*) FROM dbo.'+QUOTENAME(@Name)+N' WITH (TABLOCKX,HOLDLOCK);';
        EXEC sys.sp_executesql @Sql,N'@n bigint OUTPUT',@n=@Count OUTPUT;
        UPDATE @Plan SET RowsBefore=@Count WHERE Seq=@Seq;
    END;
    SELECT DB_NAME() AS DatabaseName,@Apply AS ApplyMode,@ResetGrids AS ResetGrids;
    SELECT Seq AS DeleteOrder,TableName,RowsBefore AS RowsToDelete FROM @Plan ORDER BY Seq;
    SELECT N'KEEP' AS Action,N'ToolbarActions' AS TableName,COUNT_BIG(*) AS RowCount FROM dbo.ToolbarActions
    UNION ALL SELECT N'KEEP',N'AppTables',COUNT_BIG(*) FROM dbo.AppTables
    UNION ALL SELECT N'KEEP',N'AppColumns',COUNT_BIG(*) FROM dbo.AppColumns
    UNION ALL SELECT N'KEEP',N'AppColumnProperties',COUNT_BIG(*) FROM dbo.AppColumnProperties;
    IF @Apply=0
    BEGIN
        ROLLBACK TRANSACTION;
        SELECT N'PREVIEW ONLY. Nothing deleted. Back up and set @Apply=1 to reset all listed tables.' AS Result;
        RETURN;
    END;

    SET @Seq=0;
    WHILE EXISTS(SELECT 1 FROM @Plan WHERE Seq>@Seq)
    BEGIN
        SELECT TOP(1) @Seq=Seq,@Name=TableName FROM @Plan WHERE Seq>@Seq ORDER BY Seq;
        -- Entire self-referencing table is deleted in a single statement; the
        -- normal SQL Server FK remains enforced. No constraint bypass.
        SET @Sql=N'DELETE FROM dbo.'+QUOTENAME(@Name)+N'; SELECT @n=COUNT_BIG(*) FROM dbo.'+QUOTENAME(@Name)+N';';
        EXEC sys.sp_executesql @Sql,N'@n bigint OUTPUT',@n=@Count OUTPUT;
        IF @Count<>0 THROW 51067,'Reset verification failed. Transaction rolled back.',1;
        UPDATE @Plan SET RowsAfter=@Count WHERE Seq=@Seq;
    END;
    COMMIT TRANSACTION;
    SELECT N'COMMITTED' AS Result,DB_NAME() AS DatabaseName;
    SELECT TableName,RowsBefore AS DeletedRows,RowsAfter AS RemainingRows FROM @Plan ORDER BY Seq;
    SELECT N'ToolbarActions' AS PreservedTable,COUNT_BIG(*) AS RemainingRows FROM dbo.ToolbarActions;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
