-- Scope  : Base
-- Module : UserRoleLinkMetadata
-- Membership only. No permission grants or predefined Role records.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTabs WHERE TabId=2105) THROW 51048,'Fresh setup prerequisite missing: User security child tabs (seed 020).',1;
GO
BEGIN TRY
BEGIN TRANSACTION;
DECLARE @lock int; EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @lock<0 THROW 51048,'Metadata lock unavailable.',1;
DECLARE @AppTables TABLE (TableId int NULL,TableName sysname NULL,PrimaryKeyColumnId int NULL,TableLabel nvarchar(100) NULL,SoftDeleteColumnName sysname NULL);
INSERT @AppTables VALUES
(8510,N'UserRoleAssignments',85101,N'User Role assignments',NULL),
(8520,N'UserRoles',85201,N'User Role links',NULL);
IF EXISTS(SELECT e.TableId,e.TableName,e.PrimaryKeyColumnId,e.TableLabel,e.SoftDeleteColumnName FROM @AppTables e JOIN dbo.AppTables a ON a.TableId=e.TableId EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM dbo.AppTables) THROW 51048,'Conflicting AppTables membership metadata.',1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables a WHERE a.TableId=e.TableId);
DECLARE @AppColumns TABLE (ColumnId int NULL,TableId int NULL,ColumnName sysname NULL,DataType nvarchar(32) NULL);
INSERT @AppColumns VALUES
(85101,8510,N'UserRoleId',N'integer'),
(85102,8510,N'UserId',N'integer'),
(85103,8510,N'RoleId',N'integer'),
(85104,8510,N'UserCode',N'text'),
(85105,8510,N'UserName',N'text'),
(85106,8510,N'RoleCode',N'text'),
(85107,8510,N'RoleName',N'text'),
(85108,8510,N'UserActive',N'boolean'),
(85109,8510,N'RoleActive',N'boolean'),
(85110,8510,N'AssignedUtc',N'datetime'),
(85111,8510,N'AssignedByUserId',N'integer'),
(85201,8520,N'UserRoleId',N'integer'),
(85202,8520,N'UserId',N'integer'),
(85203,8520,N'RoleId',N'integer'),
(85204,8520,N'AssignedByUserId',N'integer'),
(85205,8520,N'AssignedUtc',N'datetime'),
(85007,8500,N'RelatedRoleId',N'integer'),
(85008,8500,N'RelatedRoleCode',N'text'),
(85009,8500,N'RelatedRoleName',N'text');
IF EXISTS(SELECT e.ColumnId,e.TableId,e.ColumnName,e.DataType FROM @AppColumns e JOIN dbo.AppColumns a ON a.ColumnId=e.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM dbo.AppColumns) THROW 51048,'Conflicting AppColumns membership metadata.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=e.ColumnId);
DECLARE @AppGrids TABLE (GridId int NULL,TableId int NULL,RowIdColumnId int NULL,OpenTabId int NULL,SchemaVersion int NULL);
INSERT @AppGrids VALUES
(1028,8510,85101,NULL,1),
(1029,8510,85101,NULL,1);
IF EXISTS(SELECT e.GridId,e.TableId,e.RowIdColumnId,e.OpenTabId,e.SchemaVersion FROM @AppGrids e JOIN dbo.AppGrids a ON a.GridId=e.GridId EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM dbo.AppGrids) THROW 51048,'Conflicting AppGrids membership metadata.',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,'Specialized','LiveSpecialized' FROM @AppGrids e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=e.GridId);
DECLARE @AppGridSources TABLE (SourceId int NULL,GridId int NULL,TableId int NULL,ParentSourceId int NULL,RelationId int NULL);
INSERT @AppGridSources VALUES
(1028,1028,8510,NULL,NULL),
(1029,1029,8510,NULL,NULL);
IF EXISTS(SELECT e.SourceId,e.GridId,e.TableId,e.ParentSourceId,e.RelationId FROM @AppGridSources e JOIN dbo.AppGridSources a ON a.SourceId=e.SourceId EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM dbo.AppGridSources) THROW 51048,'Conflicting AppGridSources membership metadata.',1;
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=e.SourceId);
DECLARE @AppGridColumns TABLE (GridId int NULL,ColumnId int NULL,ColumnHeader nvarchar(150) NULL,ColumnOrder int NULL,IsHidden bit NULL,IsLink bit NULL,DisplayType nvarchar(32) NULL,Searchable bit NULL,ValueKind nvarchar(24) NULL);
INSERT @AppGridColumns VALUES
(1028,85101,N'Assignment ID',0,1,0,N'integer',0,NULL),
(1028,85102,N'User ID',1,1,0,N'integer',0,NULL),
(1028,85103,N'Role ID',2,1,0,N'integer',0,NULL),
(1028,85104,N'Login ID',3,1,0,N'text',1,NULL),
(1028,85105,N'User name',4,1,0,N'text',1,NULL),
(1028,85106,N'Role code',5,0,0,N'text',1,NULL),
(1028,85107,N'Role name',6,0,0,N'text',1,NULL),
(1028,85108,N'User active',7,1,0,N'boolean',0,NULL),
(1028,85109,N'Role active',8,0,0,N'boolean',0,NULL),
(1028,85110,N'Assigned on',9,0,0,N'datetime',0,N'instant'),
(1028,85111,N'Assigned by user ID',10,0,0,N'integer',0,NULL),
(1029,85101,N'Assignment ID',0,1,0,N'integer',0,NULL),
(1029,85102,N'User ID',1,1,0,N'integer',0,NULL),
(1029,85103,N'Role ID',2,1,0,N'integer',0,NULL),
(1029,85104,N'Login ID',3,0,0,N'text',1,NULL),
(1029,85105,N'User name',4,0,0,N'text',1,NULL),
(1029,85106,N'Role code',5,1,0,N'text',1,NULL),
(1029,85107,N'Role name',6,1,0,N'text',1,NULL),
(1029,85108,N'User active',7,0,0,N'boolean',0,NULL),
(1029,85109,N'Role active',8,1,0,N'boolean',0,NULL),
(1029,85110,N'Assigned on',9,0,0,N'datetime',0,N'instant'),
(1029,85111,N'Assigned by user ID',10,0,0,N'integer',0,NULL),
(1027,85007,N'Related Role ID',6,1,0,N'integer',0,NULL),
(1027,85008,N'Related Role code',7,0,0,N'text',1,NULL),
(1027,85009,N'Related Role name',8,0,0,N'text',1,NULL);
IF EXISTS(SELECT e.GridId,e.ColumnId,e.ColumnHeader,e.ColumnOrder,e.IsHidden,e.IsLink,e.DisplayType,e.Searchable,e.ValueKind FROM @AppGridColumns e JOIN dbo.AppGridColumns a ON a.GridId=e.GridId AND a.ColumnId=e.ColumnId EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM dbo.AppGridColumns) THROW 51048,'Conflicting AppGridColumns membership metadata.',1;
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM @AppGridColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=e.GridId AND a.ColumnId=e.ColumnId);
UPDATE dbo.AppGrids SET SchemaVersion=2 WHERE GridId=1027 AND SchemaVersion=1;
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
        (2106, N'roles', N'Roles', N'Section', 6, NULL, NULL, 1, 1),
        (2203, N'users', N'Users', N'Section', 3, NULL, NULL, 1, 1);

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
        (210601, N'user-roles', N'Assigned Roles', N'Grid', NULL, 1028, 1, 1, 1, 1),
        (220301, N'role-users', N'Assigned Users', N'Grid', NULL, 1029, 1, 1, 1, 1);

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
        (910032, N'Tab', 900012, NULL, 2106, NULL, NULL, 6, NULL, NULL, NULL, NULL),
        (910033, N'Tab', 900013, NULL, 2203, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (930037, N'Section', 910032, NULL, NULL, 210601, NULL, 1, NULL, NULL, NULL, NULL),
        (930038, N'Section', 910033, NULL, NULL, 220301, NULL, 1, NULL, NULL, NULL, NULL);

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
