-- Scope  : Base
-- Module : NotificationManagementMetadata
-- Notification management and sender-scoped grids. No data records.
SET XACT_ABORT ON;
IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8630 AND (TableName<>N'NotificationPublishedGridRows' OR PrimaryKeyColumnId<>86301)) THROW 51060,'Notification management table allocation conflict',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8630)
 INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8630,N'NotificationPublishedGridRows',86301,N'Published Notifications');
DECLARE @Columns TABLE(ColumnId int,ColumnName sysname,DataType nvarchar(32),Header nvarchar(150),Hidden bit,Searchable bit,ValueKind nvarchar(24),Width int);
INSERT @Columns VALUES
(86211,N'Subject',N'text',N'Subject',0,1,NULL,240),
(86212,N'Category',N'text',N'Category',1,1,NULL,120),
(86213,N'LockMode',N'text',N'Lock mode',1,1,NULL,160),
(86301,N'NotificationId',N'integer',N'ID',1,0,NULL,110),
(86302,N'Subject',N'text',N'Subject',0,1,NULL,240),
(86303,N'Severity',N'text',N'Severity',0,1,NULL,115),
(86304,N'LockMode',N'text',N'Lock mode',0,1,NULL,170),
(86305,N'Category',N'text',N'Category',0,1,NULL,130),
(86306,N'SenderUserId',N'integer',N'Sender ID',1,0,NULL,100),
(86307,N'CreatedUtc',N'datetime',N'Created',0,0,N'instant',180),
(86308,N'StartsUtc',N'datetime',N'Starts',0,0,N'instant',180),
(86309,N'ExpiresUtc',N'datetime',N'Expires',1,0,N'instant',180),
(86310,N'Recipients',N'integer',N'Recipients',0,0,NULL,95),
(86311,N'ReadCount',N'integer',N'Read',0,0,NULL,90),
(86312,N'AcknowledgedCount',N'integer',N'Acknowledged',0,0,NULL,120),
(86313,N'ClosedCount',N'integer',N'Closed',1,0,NULL,95);
IF EXISTS(SELECT 1 FROM dbo.AppColumns a JOIN @Columns c ON a.ColumnId=c.ColumnId WHERE a.TableId<>CASE WHEN c.ColumnId<86301 THEN 8620 ELSE 8630 END OR a.ColumnName<>c.ColumnName OR a.DataType<>c.DataType) THROW 51060,'Notification column allocation conflict',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm)
 SELECT c.ColumnId,CASE WHEN c.ColumnId<86301 THEN 8620 ELSE 8630 END,c.ColumnName,c.DataType,1,0 FROM @Columns c WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=c.ColumnId);
DECLARE @Grids TABLE(GridId int PRIMARY KEY,TableId int,RowId int,OpenTabId int);
INSERT @Grids VALUES (1037,8630,86301,2402),(1038,8630,86301,2308);
IF EXISTS(SELECT 1 FROM dbo.AppGrids a JOIN @Grids g ON a.GridId=g.GridId WHERE a.TableId<>g.TableId OR a.RowIdColumnId<>g.RowId OR a.OpenTabId<>g.OpenTabId) THROW 51060,'Notification management grid allocation conflict',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,TableId,RowId,OpenTabId,1,'Specialized','Notification' FROM @Grids g WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=g.GridId);
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId)
 SELECT GridId,GridId,TableId,NULL,NULL FROM @Grids g WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=g.GridId);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth)
 SELECT g.GridId,c.ColumnId,c.Header,c.ColumnId-86301,c.Hidden,0,c.DataType,c.Searchable,c.ValueKind,c.Width FROM @Grids g CROSS JOIN @Columns c
 WHERE c.ColumnId>=86301 AND NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=g.GridId AND a.ColumnId=c.ColumnId);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth)
 SELECT g.GridId,c.ColumnId,c.Header,c.ColumnId-86201,c.Hidden,0,c.DataType,c.Searchable,c.ValueKind,c.Width FROM (VALUES(1033),(1034),(1035),(1036)) g(GridId) CROSS JOIN @Columns c
 WHERE c.ColumnId<86301 AND NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=g.GridId AND a.ColumnId=c.ColumnId);
UPDATE dbo.AppGrids SET SchemaVersion=2 WHERE GridId IN (1033,1034,1035,1036) AND SchemaVersion<2;
IF NOT EXISTS(SELECT 1 FROM dbo.AppPages WHERE PageID=2400)
 INSERT dbo.AppPages(PageID,PageName,PageTitle,PageKey,PrimaryTableID,ShowInMenu,SortOrder,IsActive) VALUES(2400,N'Notification Management',N'Notification Management',N'notificationManagement',8630,1,13,1);
DECLARE @Tabs TABLE(TabId int,TabName nvarchar(128),TabTitle nvarchar(200),TabType nvarchar(40),SortOrder int,GridId int NULL,ParentLayout int,LayoutId int);
INSERT @Tabs VALUES
(2306,N'sent',N'Sent',N'List',7,1038,900100,910106),
(2308,N'sent-detail',N'Sent Detail',N'Detail',8,NULL,900100,910107),
(2401,N'list',N'List',N'List',1,1037,900101,910108),
(2402,N'detail',N'Detail',N'Detail',2,NULL,900101,910109),
(2403,N'recipients',N'Recipients',N'Detail',3,NULL,900101,910110),
(2405,N'delivery',N'Delivery',N'Detail',4,NULL,900101,910111),
(2407,N'compose',N'Compose',N'Detail',5,NULL,900101,910112);
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive)
 SELECT TabID,TabName,TabTitle,TabType,SortOrder,GridID,1,1 FROM @Tabs t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTabs a WHERE a.TabID=t.TabID);
IF NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID=900101)
 INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,PageID,PositionIndex) VALUES(900101,'Page',2400,13);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex)
 SELECT LayoutId,'Tab',ParentLayout,TabID,SortOrder FROM @Tabs t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings a WHERE a.LayoutID=t.LayoutId);
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
 SELECT t.TabID,N'',a.ActionId,a.ActionOrder FROM @Tabs t CROSS JOIN (VALUES (111,0),(14,1),(15,2),(101,3),(102,4),(106,5),(104,6)) a(ActionId,ActionOrder)
 WHERE t.GridId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions x WHERE x.ChildTabId=t.TabID AND x.SectionId=N'' AND x.ActionId=a.ActionId);
DECLARE @Sections TABLE(SectionId int,Name nvarchar(128),Title nvarchar(200),ParentLayoutId int,SortOrder int,LayoutId int);
INSERT @Sections VALUES
(240201,N'notification-management-information',N'Notification Information',910109,1,930106),
(240202,N'notification-management-policy',N'Policy snapshot',910109,2,930107),
(240203,N'notification-management-message',N'Message',910109,3,930108),
(230801,N'sent-notification-information',N'Notification Information',910107,1,930109),
(230802,N'sent-notification-policy',N'Policy snapshot',910107,2,930110),
(230803,N'sent-notification-message',N'Message',910107,3,930111),
(240701,N'notification-compose-information',N'Notification Information',910112,1,930112),
(240702,N'notification-compose-recipients',N'Recipient Selection',910112,2,930113),
(240703,N'notification-compose-message',N'Message and confirmation',910112,3,930114),
(240301,N'notification-management-recipients',N'Recipient progress',910110,1,930115);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible)
 SELECT SectionId,Name,Title,N'Form',SortOrder,1,1,1 FROM @Sections s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppSections a WHERE a.SectionID=s.SectionId);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex)
 SELECT LayoutId,'Section',ParentLayoutId,SectionId,SortOrder FROM @Sections s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings a WHERE a.LayoutID=s.LayoutId);
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
 SELECT t.TabID,N'',105,0 FROM (VALUES(2308),(2402)) t(TabID) WHERE NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions a WHERE a.ChildTabId=t.TabID AND a.SectionId=N'' AND a.ActionId=105);
GO
