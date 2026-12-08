-- Scope  : Base
-- Module : PersonalNotificationMetadata
-- Personal notification metadata, no recipient data or passwords.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.AppTables WHERE TableId=8620 AND (TableName<>N'NotificationRecipientGridRows' OR PrimaryKeyColumnId<>86201)) THROW 51060,'Notification table allocation conflict',1;
IF NOT EXISTS (SELECT 1 FROM dbo.AppTables WHERE TableId=8620)
 INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8620,N'NotificationRecipientGridRows',86201,N'My Notifications');
DECLARE @Columns TABLE (ColumnId int, ColumnName sysname, DataType nvarchar(32), Header nvarchar(150), Hidden bit, Searchable bit, ValueKind nvarchar(24), Width int);
INSERT @Columns VALUES
(86201,N'NotificationId',N'integer',N'ID',1,0,NULL,110),
(86202,N'Severity',N'text',N'Severity',0,1,NULL,125),
(86203,N'EventType',N'text',N'Event',0,1,NULL,210),
(86204,N'RelatedEntityName',N'text',N'Related record',0,1,NULL,190),
(86205,N'CreatedUtc',N'datetime',N'Received',0,0,N'instant',180),
(86206,N'State',N'text',N'Status',0,1,NULL,135),
(86207,N'ReadUtc',N'datetime',N'Read on',0,0,N'instant',180),
(86208,N'PostponedUntilUtc',N'datetime',N'Postponed until',1,0,N'instant',180),
(86209,N'StartsUtc',N'datetime',N'Starts on',1,0,N'instant',180),
(86210,N'ExpiresUtc',N'datetime',N'Expires on',1,0,N'instant',180);
IF EXISTS (SELECT 1 FROM dbo.AppColumns a JOIN @Columns c ON a.ColumnId=c.ColumnId WHERE a.TableId<>8620 OR a.ColumnName<>c.ColumnName OR a.DataType<>c.DataType) THROW 51060,'Notification column allocation conflict',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm)
 SELECT c.ColumnId,8620,c.ColumnName,c.DataType,1,0 FROM @Columns c WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=c.ColumnId);
DECLARE @Grids TABLE (GridId int PRIMARY KEY);
INSERT @Grids VALUES (1033),(1034),(1035),(1036);
IF EXISTS(SELECT 1 FROM dbo.AppGrids a JOIN @Grids g ON a.GridId=g.GridId WHERE a.TableId<>8620 OR a.RowIdColumnId<>86201 OR a.OpenTabId<>2302) THROW 51060,'Notification grid allocation conflict',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,8620,86201,2302,1,'Specialized','Notification' FROM @Grids g WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=g.GridId);
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId)
 SELECT GridId,GridId,8620,NULL,NULL FROM @Grids g WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=g.GridId);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth)
 SELECT g.GridId,c.ColumnId,c.Header,c.ColumnId-86201,c.Hidden,0,c.DataType,c.Searchable,c.ValueKind,c.Width FROM @Grids g CROSS JOIN @Columns c
 WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=g.GridId AND a.ColumnId=c.ColumnId);
IF NOT EXISTS(SELECT 1 FROM dbo.AppPages WHERE PageID=2300)
 INSERT dbo.AppPages(PageID,PageName,PageTitle,PageKey,PrimaryTableID,ShowInMenu,SortOrder,IsActive) VALUES(2300,N'My Notifications',N'My Notifications',N'myNotifications',8620,1,12,1);
DECLARE @Tabs TABLE(TabId int, TabName nvarchar(128), TabTitle nvarchar(200), TabType nvarchar(40), SortOrder int, GridId int NULL);
INSERT @Tabs VALUES
(2301,N'inbox',N'Inbox',N'List',1,1033),
(2302,N'detail',N'Detail',N'Detail',2,NULL),
(2303,N'needs-action',N'Needs Action',N'List',3,1034),
(2304,N'postponed',N'Postponed',N'List',4,1035),
(2305,N'history',N'History',N'List',5,1036),
(2307,N'preferences',N'Preferences',N'Detail',6,NULL);
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive)
 SELECT TabID,TabName,TabTitle,TabType,SortOrder,GridID,1,1 FROM @Tabs t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTabs a WHERE a.TabID=t.TabID);
IF NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID=900100)
 INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,PageID,PositionIndex) VALUES(900100,'Page',2300,12);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex)
 SELECT 910099+SortOrder,'Tab',900100,TabID,SortOrder FROM @Tabs t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings a WHERE a.LayoutID=910099+t.SortOrder);
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
 SELECT t.TabID,N'',a.ActionId,a.ActionOrder FROM @Tabs t CROSS JOIN (VALUES (111,0),(14,1),(15,2),(101,3),(102,4),(106,5),(104,6)) a(ActionId,ActionOrder)
 WHERE t.GridId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions x WHERE x.ChildTabId=t.TabID AND x.SectionId=N'' AND x.ActionId=a.ActionId);
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
 SELECT 2302,N'',105,0 WHERE NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions WHERE ChildTabId=2302 AND SectionId=N'' AND ActionId=105);
DECLARE @Sections TABLE(SectionId int, Name nvarchar(128), Title nvarchar(200), ParentLayoutId int, SortOrder int, LayoutId int);
INSERT @Sections VALUES
(230201,N'my-notification-information',N'Notification Information',910101,1,930100),
(230202,N'my-notification-action',N'Action Information',910101,2,930101),
(230203,N'my-notification-message',N'Message',910101,3,930102),
(230204,N'my-notification-history',N'Activity History',910101,4,930103),
(230701,N'my-notifications-browser-alerts',N'Browser Alerts',910105,1,930104),
(230702,N'my-notifications-quiet-hours',N'Quiet Hours',910105,2,930105);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible)
 SELECT SectionId,Name,Title,N'Form',SortOrder,1,1,1 FROM @Sections s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppSections a WHERE a.SectionID=s.SectionId);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex)
 SELECT LayoutId,'Section',ParentLayoutId,SectionId,SortOrder FROM @Sections s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings a WHERE a.LayoutID=s.LayoutId);
COMMIT;
GO
