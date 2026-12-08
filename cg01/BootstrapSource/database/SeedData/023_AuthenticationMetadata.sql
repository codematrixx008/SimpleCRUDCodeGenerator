-- Scope  : Base
-- Module : AuthenticationMetadata
BEGIN TRANSACTION;
DECLARE @tables TABLE(Id int,Name sysname,Pk int);
INSERT @tables VALUES(8530,N'UserSignInEvents',85301),(8540,N'UserRecoveryRequests',85401);
IF EXISTS(SELECT 1 FROM @tables t JOIN dbo.AppTables a ON a.TableId=t.Id WHERE a.TableName<>t.Name)
 OR EXISTS(SELECT 1 FROM @tables t JOIN dbo.AppTables a ON a.TableName=t.Name WHERE a.TableId<>t.Id)
 THROW 51050,'Authentication metadata allocation conflict.',1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) SELECT Id,Name,Pk,Name FROM @tables t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables a WHERE a.TableId=t.Id);
DECLARE @cols TABLE(ColumnId int,TableId int,Name sysname,Typ nvarchar(32),Header nvarchar(150),Kind nvarchar(24));
INSERT @cols VALUES(85301,8530,N'Id',N'integer',NULL,NULL),(85401,8540,N'Id',N'integer',NULL,NULL),
 (84909,8490,N'DeviceLabel',N'text',N'Device',NULL),(84910,8490,N'LastActivityUtc',N'datetime',N'Last activity',N'instant'),
 (84911,8490,N'IsCurrent',N'boolean',N'Current session',NULL),(85010,8500,N'CorrelationId',N'text',N'Correlation ID',NULL);
IF EXISTS(SELECT 1 FROM @cols c JOIN dbo.AppColumns a ON a.ColumnId=c.ColumnId WHERE a.TableId<>c.TableId OR a.ColumnName<>c.Name OR a.DataType<>c.Typ)
 THROW 51050,'Authentication column metadata conflict.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,Name,Typ FROM @cols c WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=c.ColumnId);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind)
 SELECT CASE WHEN TableId=8490 THEN 1026 ELSE 1027 END,ColumnId,Header,ColumnId%100,0,0,Typ,CASE WHEN Typ=N'text' THEN 1 ELSE 0 END,Kind
 FROM @cols c WHERE Header IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=CASE WHEN c.TableId=8490 THEN 1026 ELSE 1027 END AND a.ColumnId=c.ColumnId);
UPDATE dbo.AppGrids SET SchemaVersion=CASE WHEN SchemaVersion<2 THEN 2 ELSE SchemaVersion END WHERE GridId IN(1026,1027);
COMMIT;
GO
