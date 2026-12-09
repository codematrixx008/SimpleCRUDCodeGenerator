-- Scope  : Base
-- Module : UsersRolesMetadata
-- Users and Roles basic List/Detail. Seed after the initial navigation metadata.
-- Existing Users credentials, provisioning and sessions are not altered.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF OBJECT_ID(N'dbo.Users',N'U') IS NULL OR COL_LENGTH(N'dbo.Users',N'ActivatedUtc') IS NULL
    OR NOT EXISTS(SELECT 1 FROM dbo.AppTabs WHERE TabId=2001 AND TabType=N'List')
 THROW 51046,'Fresh setup prerequisite missing: Users schema or initial Application Logs List tab.',1;
GO
BEGIN TRY
 BEGIN TRANSACTION;
 DECLARE @lock int;
 EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
 IF @lock<0 THROW 51046,'Could not lock module metadata.',1;
 DECLARE @AppTables TABLE (TableId int NULL,TableName sysname NULL,PrimaryKeyColumnId int NULL,TableLabel nvarchar(100) NULL,SoftDeleteColumnName sysname NULL);
 INSERT @AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) VALUES
 (8470,N'Users',84701,N'Users',NULL),
 (8480,N'Roles',84801,N'Roles',NULL);
 IF EXISTS(SELECT e.TableId,e.TableName,e.PrimaryKeyColumnId,e.TableLabel,e.SoftDeleteColumnName FROM @AppTables e JOIN dbo.AppTables a ON a.TableId=e.TableId EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM dbo.AppTables) THROW 51046,'Conflicting AppTables registration for Users/Roles.',1;
 INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables a WHERE a.TableId=e.TableId);
 DECLARE @AppColumns TABLE (ColumnId int NULL,TableId int NULL,ColumnName sysname NULL,DataType nvarchar(32) NULL);
 INSERT @AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES
 (84701,8470,N'UserId',N'integer'),
 (84702,8470,N'UserCode',N'text'),
 (84703,8470,N'DisplayName',N'text'),
 (84704,8470,N'Email',N'text'),
 (84705,8470,N'IsActive',N'boolean'),
 (84706,8470,N'ActivatedUtc',N'datetime'),
 (84707,8470,N'CreatedUtc',N'datetime'),
 (84801,8480,N'Id',N'integer'),
 (84802,8480,N'Name',N'text'),
 (84803,8480,N'Code',N'text'),
 (84804,8480,N'Description',N'text'),
 (84805,8480,N'IsActive',N'boolean'),
 (84806,8480,N'CreatedUtc',N'datetime');
 IF EXISTS(SELECT e.ColumnId,e.TableId,e.ColumnName,e.DataType FROM @AppColumns e JOIN dbo.AppColumns a ON a.ColumnId=e.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM dbo.AppColumns) THROW 51046,'Conflicting AppColumns registration for Users/Roles.',1;
 INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=e.ColumnId);
 DECLARE @AppGrids TABLE (GridId int NULL,TableId int NULL,RowIdColumnId int NULL,OpenTabId int NULL,SchemaVersion int NULL);
 INSERT @AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion) VALUES
 (1024,8470,84701,2102,1),
 (1025,8480,84801,2202,1);
 IF EXISTS(SELECT e.GridId,e.TableId,e.RowIdColumnId,e.OpenTabId,e.SchemaVersion FROM @AppGrids e JOIN dbo.AppGrids a ON a.GridId=e.GridId EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM dbo.AppGrids) THROW 51046,'Conflicting AppGrids registration for Users/Roles.',1;
 INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,'Specialized','LiveSpecialized' FROM @AppGrids e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=e.GridId);
 DECLARE @AppGridSources TABLE (SourceId int NULL,GridId int NULL,TableId int NULL,ParentSourceId int NULL,RelationId int NULL);
 INSERT @AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) VALUES
 (1024,1024,8470,NULL,NULL),
 (1025,1025,8480,NULL,NULL);
 IF EXISTS(SELECT e.SourceId,e.GridId,e.TableId,e.ParentSourceId,e.RelationId FROM @AppGridSources e JOIN dbo.AppGridSources a ON a.SourceId=e.SourceId EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM dbo.AppGridSources) THROW 51046,'Conflicting AppGridSources registration for Users/Roles.',1;
 INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=e.SourceId);
 DECLARE @AppGridColumns TABLE (GridId int NULL,ColumnId int NULL,ColumnHeader nvarchar(150) NULL,ColumnOrder int NULL,IsHidden bit NULL,IsLink bit NULL,DisplayType nvarchar(32) NULL,Searchable bit NULL,ValueKind nvarchar(24) NULL);
 INSERT @AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES
 (1024,84701,N'User ID',0,1,0,N'integer',0,NULL),
 (1024,84702,N'Login ID',1,0,1,N'text',1,NULL),
 (1024,84703,N'Display name',2,0,0,N'text',1,NULL),
 (1024,84704,N'Email',3,0,0,N'text',0,NULL),
 (1024,84705,N'Active',4,0,0,N'boolean',0,NULL),
 (1024,84706,N'Activated',5,0,0,N'datetime',0,N'instant'),
 (1024,84707,N'Created',6,0,0,N'datetime',0,N'instant'),
 (1025,84801,N'ID',0,1,0,N'integer',0,NULL),
 (1025,84802,N'Name',1,0,1,N'text',1,NULL),
 (1025,84803,N'Code',2,0,0,N'text',1,NULL),
 (1025,84804,N'Description',3,0,0,N'text',1,NULL),
 (1025,84805,N'Active',4,0,0,N'boolean',0,NULL),
 (1025,84806,N'Created',5,0,0,N'datetime',0,N'instant');
 IF EXISTS(SELECT e.GridId,e.ColumnId,e.ColumnHeader,e.ColumnOrder,e.IsHidden,e.IsLink,e.DisplayType,e.Searchable,e.ValueKind FROM @AppGridColumns e JOIN dbo.AppGridColumns a ON a.GridId=e.GridId AND a.ColumnId=e.ColumnId EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM dbo.AppGridColumns) THROW 51046,'Conflicting AppGridColumns registration for Users/Roles.',1;
 INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM @AppGridColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=e.GridId AND a.ColumnId=e.ColumnId);
 COMMIT TRANSACTION;
END TRY
BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
 THROW;
END CATCH;
GO
-- Matching React Page/Tab/Section/Layout manifest. Historical seed26 stays unchanged.
-- Generated from client/src/app/metadata/applicationMetadata.json.
-- Regenerate with node scripts/generate-application-metadata-seed.mjs.
SET XACT_ABORT ON;
SET NOCOUNT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @lockResult int;
    EXEC @lockResult = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
    IF @lockResult < 0 THROW 51010, 'Could not lock the application metadata seed.', 1;

    -- AppPages: compare the full seed payload before inserting missing rows.
    DECLARE @AppPages TABLE (
        PageID int NOT NULL PRIMARY KEY,
        PageName nvarchar(128),
        PageTitle nvarchar(200),
        PageKey nvarchar(128),
        PrimaryTableID int,
        ShowInMenu bit,
        SortOrder int,
        IsActive bit
    );
    INSERT @AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive) VALUES
        (2100, N'User', N'Users', N'users', 8470, 1, 10, 1),
        (2200, N'Role', N'Roles', N'roles', 8480, 1, 11, 1);

    IF EXISTS (
        SELECT expected.PageID, expected.PageName, expected.PageTitle, expected.PageKey, expected.PrimaryTableID, expected.ShowInMenu, expected.SortOrder, expected.IsActive
        FROM @AppPages expected
        JOIN dbo.AppPages actual ON actual.PageID = expected.PageID
        EXCEPT
        SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM dbo.AppPages
    ) THROW 51011, 'Existing AppPages seed values differ from the manifest.', 1;

    INSERT dbo.AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive)
    SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM @AppPages expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppPages actual WHERE actual.PageID = expected.PageID);

    -- AppTabs: compare the full seed payload before inserting missing rows.
    DECLARE @AppTabs TABLE (
        TabID int NOT NULL PRIMARY KEY,
        TabName nvarchar(128),
        TabTitle nvarchar(200),
        TabType nvarchar(40),
        SortOrder int,
        FormID int,
        GridID int,
        IsVisible bit,
        IsActive bit
    );
    INSERT @AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive) VALUES
        (2101, N'list', N'List', N'List', 1, NULL, 1024, 1, 1),
        (2102, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (2201, N'list', N'List', N'List', 1, NULL, 1025, 1, 1),
        (2202, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1);

    IF EXISTS (
        SELECT expected.TabID, expected.TabName, expected.TabTitle, expected.TabType, expected.SortOrder, expected.FormID, expected.GridID, expected.IsVisible, expected.IsActive
        FROM @AppTabs expected
        JOIN dbo.AppTabs actual ON actual.TabID = expected.TabID
        EXCEPT
        SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM dbo.AppTabs
    ) THROW 51012, 'Existing AppTabs seed values differ from the manifest.', 1;

    INSERT dbo.AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive)
    SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM @AppTabs expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppTabs actual WHERE actual.TabID = expected.TabID);

    -- AppSections: compare the full seed payload before inserting missing rows.
    DECLARE @AppSections TABLE (
        SectionID int NOT NULL PRIMARY KEY,
        SectionName nvarchar(128),
        SectionTitle nvarchar(200),
        SectionType nvarchar(40),
        FormID int,
        GridID int,
        SortOrder int,
        IsCollapsible bit,
        DefaultExpanded bit,
        IsVisible bit
    );
    INSERT @AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible) VALUES
        (210201, N'user-detail', N'User', N'Form', NULL, NULL, 1, 1, 1, 1),
        (220201, N'role-detail', N'Role', N'Form', NULL, NULL, 1, 1, 1, 1);

    IF EXISTS (
        SELECT expected.SectionID, expected.SectionName, expected.SectionTitle, expected.SectionType, expected.FormID, expected.GridID, expected.SortOrder, expected.IsCollapsible, expected.DefaultExpanded, expected.IsVisible
        FROM @AppSections expected
        JOIN dbo.AppSections actual ON actual.SectionID = expected.SectionID
        EXCEPT
        SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM dbo.AppSections
    ) THROW 51013, 'Existing AppSections seed values differ from the manifest.', 1;

    INSERT dbo.AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible)
    SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM @AppSections expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppSections actual WHERE actual.SectionID = expected.SectionID);

    -- AppLayoutMappings: compare the full seed payload before inserting missing rows.
    DECLARE @AppLayoutMappings TABLE (
        LayoutID int NOT NULL PRIMARY KEY,
        LayoutType varchar(30),
        ParentLayoutID int,
        PageID int,
        TabID int,
        SectionID int,
        ColumnID int,
        PositionIndex int,
        RowNo int,
        ColumnNo int,
        RowSpan int,
        ColSpan int
    );
    INSERT @AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan) VALUES
        (900012, N'Page', NULL, 2100, NULL, NULL, NULL, 12, NULL, NULL, NULL, NULL),
        (900013, N'Page', NULL, 2200, NULL, NULL, NULL, 13, NULL, NULL, NULL, NULL),
        (910025, N'Tab', 900012, NULL, 2101, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910026, N'Tab', 900012, NULL, 2102, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910027, N'Tab', 900013, NULL, 2201, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910028, N'Tab', 900013, NULL, 2202, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (930029, N'Section', 910026, NULL, NULL, 210201, NULL, 1, NULL, NULL, NULL, NULL),
        (930030, N'Section', 910028, NULL, NULL, 220201, NULL, 1, NULL, NULL, NULL, NULL);

    IF EXISTS (
        SELECT expected.LayoutID, expected.LayoutType, expected.ParentLayoutID, expected.PageID, expected.TabID, expected.SectionID, expected.ColumnID, expected.PositionIndex, expected.RowNo, expected.ColumnNo, expected.RowSpan, expected.ColSpan
        FROM @AppLayoutMappings expected
        JOIN dbo.AppLayoutMappings actual ON actual.LayoutID = expected.LayoutID
        EXCEPT
        SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM dbo.AppLayoutMappings
    ) THROW 51014, 'Existing AppLayoutMappings seed values differ from the manifest.', 1;

    INSERT dbo.AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan)
    SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM @AppLayoutMappings expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings actual WHERE actual.LayoutID = expected.LayoutID);

    COMMIT TRANSACTION;
    PRINT 'PASS: application metadata seed matches the manifest.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
