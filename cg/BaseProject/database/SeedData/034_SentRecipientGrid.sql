-- Scope  : Base
-- Module : SentRecipientGrid
-- Sender-only recipient progress uses the same approved read projection, with independent user grid preferences.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId=1041)
    THROW 51060,'Sender recipient grid allocation conflict',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
VALUES(1041,8640,86401,2308,1,'Specialized','Notification');
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) VALUES(1041,1041,8640,NULL,NULL);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth)
 SELECT 1041,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth FROM dbo.AppGridColumns WHERE GridId=1039;
UPDATE dbo.AppSections SET SectionType=N'Grid',GridID=1041 WHERE SectionID=230804 AND SectionName=N'sent-notification-recipients';
IF @@ROWCOUNT<>1 THROW 51060,'Sender recipient section is missing',1;
COMMIT;
GO
