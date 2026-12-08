-- Scope  : Base
-- Module : ApplicationLogMetadata
-- Batch 1: read-only diagnostic GridIds. Existing ApplicationLogs PK/storage is preserved.
SET XACT_ABORT ON;
GO
BEGIN TRANSACTION;
DECLARE @AppTables TABLE (TableId int, TableName sysname, PrimaryKeyColumnId int, TableLabel nvarchar(100), SoftDeleteColumnName sysname NULL);
INSERT @AppTables VALUES
(8450,N'ApplicationLogs',84501,N'Application Logs',NULL);
IF EXISTS(SELECT t.TableId,t.TableName,t.PrimaryKeyColumnId,t.TableLabel,t.SoftDeleteColumnName FROM dbo.AppTables t JOIN @AppTables s ON t.TableId=s.TableId EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) SELECT s.TableId,s.TableName,s.PrimaryKeyColumnId,s.TableLabel,s.SoftDeleteColumnName FROM @AppTables s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables t WHERE t.TableId=s.TableId);
DECLARE @AppColumns TABLE (ColumnId int, TableId int, ColumnName sysname, DataType nvarchar(32));
INSERT @AppColumns VALUES
(84501,8450,N'ApplicationLogId',N'integer'),
(84502,8450,N'CreatedUtc',N'datetime'),
(84503,8450,N'Module',N'text'),
(84504,8450,N'EventKind',N'text'),
(84505,8450,N'LogType',N'text'),
(84506,8450,N'Message',N'text'),
(84507,8450,N'StatusCode',N'integer'),
(84508,8450,N'RequestId',N'text'),
(84509,8450,N'UserId',N'integer'),
(84510,8450,N'Source',N'text'),
(84511,8450,N'DurationMs',N'float'),
(84512,8450,N'Outcome',N'text'),
(84513,8450,N'HttpMethod',N'text'),
(84514,8450,N'Route',N'text'),
(84515,8450,N'Severity',N'text'),
(84516,8450,N'Application',N'text');
IF EXISTS(SELECT t.ColumnId,t.TableId,t.ColumnName,t.DataType FROM dbo.AppColumns t JOIN @AppColumns s ON t.ColumnId=s.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT s.ColumnId,s.TableId,s.ColumnName,s.DataType FROM @AppColumns s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns t WHERE t.ColumnId=s.ColumnId);
DECLARE @AppGrids TABLE (GridId int, TableId int, RowIdColumnId int, OpenTabId int, SchemaVersion int);
INSERT @AppGrids VALUES
(1021,8450,84501,2002,2),
(1022,8450,84501,2002,2);
IF EXISTS(SELECT t.GridId,t.TableId,t.RowIdColumnId,t.OpenTabId,t.SchemaVersion FROM dbo.AppGrids t JOIN @AppGrids s ON t.GridId=s.GridId EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM @AppGrids) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT s.GridId,s.TableId,s.RowIdColumnId,s.OpenTabId,s.SchemaVersion,'Specialized','ApplicationLogs' FROM @AppGrids s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids t WHERE t.GridId=s.GridId);
DECLARE @AppGridSources TABLE (SourceId int, GridId int, TableId int, ParentSourceId int, RelationId int);
INSERT @AppGridSources VALUES
(1021,1021,8450,NULL,NULL),
(1022,1022,8450,NULL,NULL);
IF EXISTS(SELECT t.SourceId,t.GridId,t.TableId,t.ParentSourceId,t.RelationId FROM dbo.AppGridSources t JOIN @AppGridSources s ON t.SourceId=s.SourceId EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) SELECT s.SourceId,s.GridId,s.TableId,s.ParentSourceId,s.RelationId FROM @AppGridSources s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources t WHERE t.SourceId=s.SourceId);
DECLARE @AppGridColumns TABLE (GridId int, ColumnId int, ColumnHeader nvarchar(150), ColumnOrder int, IsHidden bit, IsLink bit, DisplayType nvarchar(32), Searchable bit, ValueKind nvarchar(24), RendererKey nvarchar(60), ColumnWidth int);
INSERT @AppGridColumns VALUES
(1021,84501,N'ID',0,1,0,N'integer',0,NULL,NULL,110),
(1021,84502,N'Time',1,0,0,N'datetime',0,N'instant',NULL,180),
(1021,84503,N'Module',2,0,0,N'text',1,NULL,NULL,110),
(1021,84504,N'Event',3,0,0,N'text',0,NULL,N'logEvent',110),
(1021,84505,N'Level',4,0,0,N'text',0,NULL,N'logLevel',110),
(1021,84506,N'Message',5,0,1,N'text',1,NULL,NULL,300),
(1021,84507,N'HTTP',6,0,0,N'integer',0,NULL,N'logHttp',110),
(1021,84508,N'Request ID',7,0,0,N'text',1,NULL,NULL,220),
(1021,84509,N'User ID',8,1,0,N'integer',0,NULL,NULL,110),
(1021,84510,N'Source',9,1,0,N'text',1,NULL,NULL,240),
(1021,84511,N'Duration (ms)',10,1,0,N'float',0,NULL,NULL,110),
(1021,84512,N'Outcome',11,1,0,N'text',0,NULL,N'logOutcome',110),
(1021,84513,N'Method',12,1,0,N'text',0,NULL,NULL,110),
(1021,84514,N'Route',13,1,0,N'text',0,NULL,NULL,110),
(1021,84515,N'Severity',14,1,0,N'text',0,NULL,NULL,110),
(1021,84516,N'Application',15,1,0,N'text',0,NULL,NULL,110),
(1022,84501,N'ID',0,1,0,N'integer',0,NULL,NULL,110),
(1022,84502,N'Time',1,0,0,N'datetime',0,N'instant',NULL,180),
(1022,84503,N'Module',2,0,0,N'text',1,NULL,NULL,110),
(1022,84504,N'Event',3,0,0,N'text',0,NULL,N'logEvent',110),
(1022,84505,N'Level',4,0,0,N'text',0,NULL,N'logLevel',110),
(1022,84506,N'Message',5,0,1,N'text',1,NULL,NULL,300),
(1022,84507,N'HTTP',6,0,0,N'integer',0,NULL,N'logHttp',110),
(1022,84508,N'Request ID',7,1,0,N'text',1,NULL,NULL,220),
(1022,84509,N'User ID',8,1,0,N'integer',0,NULL,NULL,110),
(1022,84510,N'Source',9,0,0,N'text',1,NULL,NULL,240),
(1022,84511,N'Duration (ms)',10,0,0,N'float',0,NULL,NULL,110),
(1022,84512,N'Outcome',11,0,0,N'text',0,NULL,N'logOutcome',110),
(1022,84513,N'Method',12,1,0,N'text',0,NULL,NULL,110),
(1022,84514,N'Route',13,1,0,N'text',0,NULL,NULL,110),
(1022,84515,N'Severity',14,1,0,N'text',0,NULL,NULL,110),
(1022,84516,N'Application',15,1,0,N'text',0,NULL,NULL,110);
IF EXISTS(SELECT t.GridId,t.ColumnId,t.ColumnHeader,t.ColumnOrder,t.IsHidden,t.IsLink,t.DisplayType,t.Searchable,t.ValueKind,t.RendererKey,t.ColumnWidth FROM dbo.AppGridColumns t JOIN @AppGridColumns s ON t.GridId=s.GridId AND t.ColumnId=s.ColumnId EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,RendererKey,ColumnWidth FROM @AppGridColumns) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,RendererKey,ColumnWidth) SELECT s.GridId,s.ColumnId,s.ColumnHeader,s.ColumnOrder,s.IsHidden,s.IsLink,s.DisplayType,s.Searchable,s.ValueKind,s.RendererKey,s.ColumnWidth FROM @AppGridColumns s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns t WHERE t.GridId=s.GridId AND t.ColumnId=s.ColumnId);
COMMIT;
GO
-- Application page/tab/section identities.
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
        (2000, N'Application Logs', N'Application Logs', N'applicationLogs', 8450, 1, 9, 1);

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
        (2001, N'list', N'List', N'List', 1, NULL, 1021, 1, 1),
        (2002, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1);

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
        (200201, N'application-log-information', N'Log Information', N'Form', NULL, NULL, 1, 1, 1, 1),
        (200202, N'application-log-api-request', N'Related API Request', N'Form', NULL, NULL, 2, 1, 1, 1),
        (200203, N'application-log-exception', N'Saved Exception & Context', N'Form', NULL, NULL, 3, 1, 1, 1),
        (200204, N'application-log-timeline', N'Request Timeline', N'Grid', NULL, 1022, 4, 1, 1, 1);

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
        (900011, N'Page', NULL, 2000, NULL, NULL, NULL, 11, NULL, NULL, NULL, NULL),
        (910023, N'Tab', 900011, NULL, 2001, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910024, N'Tab', 900011, NULL, 2002, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (930024, N'Section', 910024, NULL, NULL, 200201, NULL, 1, NULL, NULL, NULL, NULL),
        (930025, N'Section', 910024, NULL, NULL, 200202, NULL, 2, NULL, NULL, NULL, NULL),
        (930026, N'Section', 910024, NULL, NULL, 200203, NULL, 3, NULL, NULL, NULL, NULL),
        (930027, N'Section', 910024, NULL, NULL, 200204, NULL, 4, NULL, NULL, NULL, NULL);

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
