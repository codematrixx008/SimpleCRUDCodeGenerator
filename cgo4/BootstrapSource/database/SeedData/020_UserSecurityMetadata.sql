-- Scope  : Base
-- Module : UserSecurityMetadata
-- Seed User child tabs after Users and Roles List/Detail metadata.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTabs WHERE TabId=2102) THROW 51047,'Fresh setup prerequisite missing: Users Detail tab (seed 019).',1;
GO
BEGIN TRY
BEGIN TRANSACTION;
DECLARE @lock int; EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @lock<0 THROW 51047,'Metadata lock unavailable.',1;
DECLARE @AppTables TABLE (TableId int NULL,TableName sysname NULL,PrimaryKeyColumnId int NULL,TableLabel nvarchar(100) NULL,SoftDeleteColumnName sysname NULL);
INSERT @AppTables VALUES
(8490,N'UserSessionRecords',84901,N'User Sessions',NULL),
(8500,N'UserAccountActivity',85001,N'User Activity',NULL);
IF EXISTS(SELECT e.TableId,e.TableName,e.PrimaryKeyColumnId,e.TableLabel,e.SoftDeleteColumnName FROM @AppTables e JOIN dbo.AppTables a ON a.TableId=e.TableId EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM dbo.AppTables) THROW 51047,'Conflicting AppTables metadata for user child tabs.',1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables a WHERE a.TableId=e.TableId);
DECLARE @AppColumns TABLE (ColumnId int NULL,TableId int NULL,ColumnName sysname NULL,DataType nvarchar(32) NULL);
INSERT @AppColumns VALUES
(84901,8490,N'Id',N'integer'),
(84902,8490,N'UserId',N'integer'),
(84903,8490,N'CreatedUtc',N'datetime'),
(84904,8490,N'ExpiresUtc',N'datetime'),
(84905,8490,N'AbsoluteExpiresUtc',N'datetime'),
(84906,8490,N'RememberMe',N'boolean'),
(84907,8490,N'RevokedUtc',N'datetime'),
(84908,8490,N'Status',N'text'),
(85001,8500,N'Id',N'integer'),
(85002,8500,N'TargetUserId',N'integer'),
(85003,8500,N'ActorUserId',N'integer'),
(85004,8500,N'Action',N'text'),
(85005,8500,N'Result',N'text'),
(85006,8500,N'CreatedUtc',N'datetime');
IF EXISTS(SELECT e.ColumnId,e.TableId,e.ColumnName,e.DataType FROM @AppColumns e JOIN dbo.AppColumns a ON a.ColumnId=e.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM dbo.AppColumns) THROW 51047,'Conflicting AppColumns metadata for user child tabs.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=e.ColumnId);
-- Safe persisted form state; derived flags and credential/concurrency fields are not grid projections.
DECLARE @UserSecurityColumns TABLE(ColumnId int,TableId int,ColumnName sysname,DataType nvarchar(32));
INSERT @UserSecurityColumns VALUES(84708,8470,N'FailedLoginCount',N'integer'),(84709,8470,N'LockedUntilUtc',N'datetime'),(84710,8470,N'PasswordChangedUtc',N'datetime');
IF EXISTS(SELECT e.ColumnId,e.TableId,e.ColumnName,e.DataType FROM @UserSecurityColumns e JOIN dbo.AppColumns a ON a.ColumnId=e.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM dbo.AppColumns) THROW 51047,'Conflicting security form columns.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,ColumnName,DataType FROM @UserSecurityColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=e.ColumnId);
DECLARE @AppGrids TABLE (GridId int NULL,TableId int NULL,RowIdColumnId int NULL,OpenTabId int NULL,SchemaVersion int NULL);
INSERT @AppGrids VALUES
(1026,8490,84901,NULL,1),
(1027,8500,85001,NULL,1);
IF EXISTS(SELECT e.GridId,e.TableId,e.RowIdColumnId,e.OpenTabId,e.SchemaVersion FROM @AppGrids e JOIN dbo.AppGrids a ON a.GridId=e.GridId EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM dbo.AppGrids) THROW 51047,'Conflicting AppGrids metadata for user child tabs.',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,'Specialized','LiveSpecialized' FROM @AppGrids e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=e.GridId);
DECLARE @AppGridSources TABLE (SourceId int NULL,GridId int NULL,TableId int NULL,ParentSourceId int NULL,RelationId int NULL);
INSERT @AppGridSources VALUES
(1026,1026,8490,NULL,NULL),
(1027,1027,8500,NULL,NULL);
IF EXISTS(SELECT e.SourceId,e.GridId,e.TableId,e.ParentSourceId,e.RelationId FROM @AppGridSources e JOIN dbo.AppGridSources a ON a.SourceId=e.SourceId EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM dbo.AppGridSources) THROW 51047,'Conflicting AppGridSources metadata for user child tabs.',1;
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=e.SourceId);
DECLARE @AppGridColumns TABLE (GridId int NULL,ColumnId int NULL,ColumnHeader nvarchar(150) NULL,ColumnOrder int NULL,IsHidden bit NULL,IsLink bit NULL,DisplayType nvarchar(32) NULL,Searchable bit NULL,ValueKind nvarchar(24) NULL);
INSERT @AppGridColumns VALUES
(1026,84901,N'Session reference',0,1,0,N'integer',0,NULL),
(1026,84902,N'User ID',1,1,0,N'integer',0,NULL),
(1026,84903,N'Created',2,0,0,N'datetime',0,N'instant'),
(1026,84904,N'Expires',3,0,0,N'datetime',0,N'instant'),
(1026,84905,N'Maximum expiry',4,0,0,N'datetime',0,N'instant'),
(1026,84906,N'Remember me',5,0,0,N'boolean',0,NULL),
(1026,84907,N'Revoked',6,0,0,N'datetime',0,N'instant'),
(1026,84908,N'Status',7,0,0,N'text',1,NULL),
(1027,85001,N'Activity ID',8,1,0,N'integer',0,NULL),
(1027,85002,N'User ID',9,1,0,N'integer',0,NULL),
(1027,85003,N'Performed by user ID',10,0,0,N'integer',0,NULL),
(1027,85004,N'Action',11,0,0,N'text',1,NULL),
(1027,85005,N'Result',12,0,0,N'text',1,NULL),
(1027,85006,N'When',13,0,0,N'datetime',0,N'instant');
IF EXISTS(SELECT e.GridId,e.ColumnId,e.ColumnHeader,e.ColumnOrder,e.IsHidden,e.IsLink,e.DisplayType,e.Searchable,e.ValueKind FROM @AppGridColumns e JOIN dbo.AppGridColumns a ON a.GridId=e.GridId AND a.ColumnId=e.ColumnId EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM dbo.AppGridColumns) THROW 51047,'Conflicting AppGridColumns metadata for user child tabs.',1;
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM @AppGridColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=e.GridId AND a.ColumnId=e.ColumnId);
COMMIT;
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK; THROW; END CATCH;
GO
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
        (2100, N'User', N'Users', N'users', 8470, 1, 10, 1);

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
        (2103, N'security', N'Security', N'Section', 3, NULL, NULL, 1, 1),
        (2104, N'sessions', N'Sessions', N'Section', 4, NULL, NULL, 1, 1),
        (2105, N'activity', N'Activity', N'Section', 5, NULL, NULL, 1, 1);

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
        (210301, N'user-account-access', N'Account Access', N'Form', NULL, NULL, 1, 1, 1, 1),
        (210302, N'user-activation', N'Activation', N'Form', NULL, NULL, 2, 1, 1, 1),
        (210303, N'user-password', N'Password', N'Form', NULL, NULL, 3, 1, 1, 1),
        (210304, N'user-sign-in-protection', N'Sign-in Protection', N'Form', NULL, NULL, 4, 1, 1, 1),
        (210401, N'user-sessions', N'Sessions', N'Grid', NULL, 1026, 1, 1, 1, 1),
        (210501, N'user-activity', N'Activity', N'Grid', NULL, 1027, 1, 1, 1, 1);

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
        (910029, N'Tab', 900012, NULL, 2103, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (910030, N'Tab', 900012, NULL, 2104, NULL, NULL, 4, NULL, NULL, NULL, NULL),
        (910031, N'Tab', 900012, NULL, 2105, NULL, NULL, 5, NULL, NULL, NULL, NULL),
        (930031, N'Section', 910029, NULL, NULL, 210301, NULL, 1, NULL, NULL, NULL, NULL),
        (930032, N'Section', 910029, NULL, NULL, 210302, NULL, 2, NULL, NULL, NULL, NULL),
        (930033, N'Section', 910029, NULL, NULL, 210303, NULL, 3, NULL, NULL, NULL, NULL),
        (930034, N'Section', 910029, NULL, NULL, 210304, NULL, 4, NULL, NULL, NULL, NULL),
        (930035, N'Section', 910030, NULL, NULL, 210401, NULL, 1, NULL, NULL, NULL, NULL),
        (930036, N'Section', 910031, NULL, NULL, 210501, NULL, 1, NULL, NULL, NULL, NULL);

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
