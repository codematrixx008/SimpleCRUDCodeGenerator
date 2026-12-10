/* CG-V2 Phase05 HF04 - explicit owner-approved legacy design reset.
   Run ONLY in the selected CG development/test database, after backup.
   Preview: @Apply = 0. Delete: change to 1 and execute the entire batch.
   This removes legacy Page definitions and their layout trees, not business data,
   shared runtime tab/section/grid/toolbar definitions or CRUD module registry.
   Real Project menu entries backed by deleted AppPages will disappear.
   New/custom designs and any referenced or registered legacy Pages are protected.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @Apply bit = 0;
IF DB_ID() <= 4 OR @@TRANCOUNT <> 0
    THROW 51066, 'Select the CG test database and close existing transactions.', 1;
IF OBJECT_ID(N'dbo.AppPages', N'U') IS NULL OR OBJECT_ID(N'dbo.AppLayoutMappings', N'U') IS NULL
   OR OBJECT_ID(N'dbo.AppLayoutProperties', N'U') IS NULL OR OBJECT_ID(N'dbo.AppTabs', N'U') IS NULL
    THROW 51066, 'Designer metadata prerequisites are missing. Do not run against another schema.', 1;

BEGIN TRY
    SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
    BEGIN TRANSACTION;
    DECLARE @lockResult int;
    EXEC @lockResult = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata', @LockMode = N'Exclusive',
        @LockOwner = N'Transaction', @LockTimeout = 10000;
    IF @lockResult < 0 THROW 51066, 'Could not lock metadata. Close other Designer sessions.', 1;

    -- MPM registry is optional. Check inside the metadata lock. Never bind an
    -- optional column in a static statement: SQL Server compiles it even when
    -- an IF guard would skip the statement. A partial install is not safe.
    DECLARE @HasBinding bit = CASE WHEN COL_LENGTH(N'dbo.AppPages', N'CrudModuleID') IS NULL THEN 0 ELSE 1 END;
    DECLARE @HasRegistry bit = CASE WHEN OBJECT_ID(N'dbo.AppCrudModules', N'U') IS NULL THEN 0 ELSE 1 END;
    IF @HasBinding <> @HasRegistry
        THROW 51066, 'Partial MPM registry installation; review schema before deletion.', 1;
    DECLARE @RegisteredPages TABLE (PageID int PRIMARY KEY);
    IF @HasBinding = 1
        INSERT @RegisteredPages (PageID)
        EXEC sys.sp_executesql N'SELECT PageID FROM dbo.AppPages WHERE CrudModuleID IS NOT NULL;';

    -- Exact original seed identities from HF02 database/Combined_Setup.sql.
    DECLARE @Seed TABLE (PageID int PRIMARY KEY, PageKey nvarchar(128), TableID int, RootID int);
    INSERT @Seed VALUES
      (1000,N'employees',8370,900001), (1100,N'departments',8380,900004),
      (1200,N'phoneNumbers',8320,900003), (1300,N'addresses',8330,900002),
      (1400,N'appChoices',8350,900009), (1500,N'appChoicesGroups',8360,900010),
      (1600,N'skills',8390,900005), (1700,N'countries',8400,900006),
      (1800,N'states',8410,900007), (1900,N'cities',8420,900008),
      (2000,N'applicationLogs',8450,900011), (2100,N'users',8470,900012),
      (2200,N'roles',8480,900013), (2300,N'myNotifications',8620,900100),
      (2400,N'notificationManagement',8630,900101);

    DECLARE @Plan TABLE (PageID int PRIMARY KEY, RootID int, Status nvarchar(100));
    INSERT @Plan
    SELECT s.PageID,s.RootID,
      CASE WHEN p.PageID IS NULL THEN N'Already absent'
           WHEN p.PageKey<>s.PageKey OR p.PrimaryTableID IS NULL OR p.PrimaryTableID<>s.TableID THEN N'Keep: identity differs'
           WHEN EXISTS (SELECT 1 FROM @RegisteredPages rp WHERE rp.PageID=s.PageID) THEN N'Keep: registered CRUD module'
           WHEN NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings r WHERE r.LayoutID=s.RootID AND r.PageID=s.PageID AND r.ParentLayoutID IS NULL AND r.LayoutType='Page')
                OR (SELECT COUNT(*) FROM dbo.AppLayoutMappings r WHERE r.PageID=s.PageID)<>1 THEN N'Keep: original root not uniquely present'
           WHEN EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l JOIN dbo.AppTabs t ON t.TabID=l.TabID
                        WHERE l.ParentLayoutID=s.RootID AND l.LayoutType='Tab' AND t.TabType='Tab') THEN N'Keep: explicit Parent Tab exists'
           WHEN NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l JOIN dbo.AppTabs t ON t.TabID=l.TabID
                        WHERE l.ParentLayoutID=s.RootID AND l.LayoutType='Tab' AND t.TabType<>'Tab') THEN N'Keep: not recognized flat seed hierarchy'
           ELSE N'Delete: legacy flat seed' END
    FROM @Seed s LEFT JOIN dbo.AppPages p ON p.PageID=s.PageID;

    -- Only traverse descendants of known legacy roots; never touch other roots.
    DECLARE @Tree TABLE (LayoutID int PRIMARY KEY, PageID int NOT NULL, Depth int NOT NULL);
    ;WITH Tree AS (
        SELECT RootID AS LayoutID, PageID, 0 AS Depth FROM @Plan WHERE Status=N'Delete: legacy flat seed'
        UNION ALL
        SELECT l.LayoutID,t.PageID,t.Depth+1 FROM dbo.AppLayoutMappings l JOIN Tree t ON l.ParentLayoutID=t.LayoutID
    ) INSERT @Tree SELECT LayoutID,PageID,Depth FROM Tree OPTION (MAXRECURSION 32767);

    -- Conservative protection: keep any root referenced by a DIFFERENT layout tree,
    -- even if that tree is itself a legacy candidate. No cascading design retirement.
    UPDATE p SET Status=N'Keep: referenced by another design'
    FROM @Plan p
    WHERE p.Status=N'Delete: legacy flat seed' AND EXISTS (
        SELECT 1 FROM dbo.AppLayoutProperties lp
        CROSS APPLY (VALUES
           (TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.OwningModulePageID'))),
           (TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.AddEditDesignPageID'))),
           (TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentDesignPageID'))),
           (TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID'))),
           (TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.AddEditDesignPageID')))
        ) ref(PageID)
        WHERE ref.PageID=p.PageID AND NOT EXISTS (SELECT 1 FROM @Tree t WHERE t.LayoutID=lp.LayoutID AND t.PageID=p.PageID)
    );
    DELETE t FROM @Tree t JOIN @Plan p ON p.PageID=t.PageID WHERE p.Status<>N'Delete: legacy flat seed';

    SELECT DB_NAME() AS DatabaseName, @Apply AS ApplyMode;
    SELECT s.PageID,s.PageKey,s.TableID,p.Status,
           (SELECT COUNT(*) FROM @Tree t WHERE t.PageID=s.PageID) AS LayoutRowsToDelete
    FROM @Seed s JOIN @Plan p ON p.PageID=s.PageID ORDER BY s.PageID;
    SELECT COUNT(*) AS PagesToDelete FROM @Plan WHERE Status=N'Delete: legacy flat seed';
    SELECT COUNT(*) AS LayoutRowsToDelete FROM @Tree;

    IF @Apply=0
    BEGIN
        ROLLBACK;
        SELECT N'PREVIEW ONLY: no persistent rows deleted. Set @Apply=1 to delete the listed eligible legacy designs.' AS Result;
        RETURN;
    END;

    -- Unknown cascade/trigger side effects must never delete or modify unrelated data.
    IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE referenced_object_id IN
       (OBJECT_ID(N'dbo.AppPages'),OBJECT_ID(N'dbo.AppLayoutMappings'),OBJECT_ID(N'dbo.AppLayoutProperties'))
       AND delete_referential_action<>0)
        THROW 51066,'Unexpected cascading FK; review schema before deletion.',1;
    IF EXISTS (SELECT 1 FROM sys.triggers tr JOIN sys.trigger_events ev ON ev.object_id=tr.object_id
       WHERE tr.parent_id IN (OBJECT_ID(N'dbo.AppPages'),OBJECT_ID(N'dbo.AppLayoutMappings'),OBJECT_ID(N'dbo.AppLayoutProperties'))
         AND tr.is_disabled=0 AND ev.type_desc=N'DELETE')
        THROW 51066,'Unexpected DELETE trigger; review schema before deletion.',1;

    DECLARE @expectedPages int=(SELECT COUNT(*) FROM @Plan WHERE Status=N'Delete: legacy flat seed');
    DECLARE @expectedLayouts int=(SELECT COUNT(*) FROM @Tree);
    DECLARE @deletedProperties int,@deletedLayouts int=0,@deletedPages int,@depth int;
    DELETE lp FROM dbo.AppLayoutProperties lp JOIN @Tree t ON t.LayoutID=lp.LayoutID;
    SET @deletedProperties=@@ROWCOUNT;
    -- Leaf-first deletion respects the self-referencing ParentLayoutID FK.
    SELECT @depth=MAX(Depth) FROM @Tree;
    WHILE @depth>=0
    BEGIN
        DELETE l FROM dbo.AppLayoutMappings l JOIN @Tree t ON t.LayoutID=l.LayoutID WHERE t.Depth=@depth;
        SET @deletedLayouts+=@@ROWCOUNT;
        SET @depth-=1;
    END;
    DELETE p FROM dbo.AppPages p JOIN @Plan x ON x.PageID=p.PageID WHERE x.Status=N'Delete: legacy flat seed';
    SET @deletedPages=@@ROWCOUNT;
    IF @deletedPages<>@expectedPages OR @deletedLayouts<>@expectedLayouts
       OR EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l JOIN @Tree t ON t.LayoutID=l.LayoutID)
       OR EXISTS (SELECT 1 FROM dbo.AppPages p JOIN @Plan x ON x.PageID=p.PageID WHERE x.Status=N'Delete: legacy flat seed')
        THROW 51066,'Delete verification failed; rollback.',1;
    COMMIT;
    SELECT N'COMMITTED' AS Result,@deletedPages AS DeletedPages,@deletedLayouts AS DeletedLayouts,@deletedProperties AS DeletedLayoutProperties;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK;
    THROW;
END CATCH;
