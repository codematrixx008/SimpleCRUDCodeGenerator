-- Scope  : Base
-- Module : NotificationAdminGrids
SET XACT_ABORT ON;
BEGIN TRANSACTION;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8640,N'NotificationAdminRecipientRows',86401,N'Recipients');
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86401,8640,N'UserId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86402,8640,N'NotificationId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86403,8640,N'UserCode',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86404,8640,N'DisplayName',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86405,8640,N'State',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86406,8640,N'ReadUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86407,8640,N'ResolvedUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86408,8640,N'ClosedUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86409,8640,N'PostponedUntilUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86410,8640,N'PostponeCount',N'integer',1,0);
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
VALUES(1039,8640,86401,2403,1,'Specialized','Notification');
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) VALUES(1039,1039,8640,NULL,NULL);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86401,N'User ID',0,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86402,N'Notification ID',1,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86403,N'User Code',2,0,0,N'text',1,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86404,N'Display Name',3,0,0,N'text',1,NULL,220);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86405,N'State',4,0,0,N'text',1,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86406,N'Read',5,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86407,N'Acknowledged',6,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86408,N'Closed',7,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86409,N'Postponed until',8,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86410,N'Postpones',9,0,0,N'integer',0,NULL,130);
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8650,N'NotificationAdminActivityRows',86501,N'Activity');
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86501,8650,N'HistoryId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86502,8650,N'NotificationId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86503,8650,N'UserId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86504,8650,N'UserCode',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86505,8650,N'ActionName',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86506,8650,N'OccurredUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86507,8650,N'Note',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86508,8650,N'ActorUserId',N'integer',1,0);
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
VALUES(1040,8650,86501,2404,1,'Specialized','Notification');
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) VALUES(1040,1040,8650,NULL,NULL);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86501,N'History ID',0,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86502,N'Notification ID',1,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86503,N'User ID',2,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86504,N'User Code',3,0,0,N'text',1,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86505,N'Action',4,0,0,N'text',1,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86506,N'Occurred',5,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86507,N'Note',6,0,0,N'text',1,NULL,220);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86508,N'Actor ID',7,0,0,N'integer',0,NULL,130);
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive) VALUES(2404,N'activity',N'Activity',N'Detail',6,NULL,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex) VALUES(910113,'Tab',900101,2404,6);
UPDATE dbo.AppSections SET SectionType=N'Grid',GridID=1039 WHERE SectionID=240301;
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,GridID,IsCollapsible,DefaultExpanded,IsVisible) VALUES(240401,N'notification-management-activity',N'Recipient Activity',N'Grid',1,1040,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930116,'Section',910113,240401,1);
COMMIT;
GO
