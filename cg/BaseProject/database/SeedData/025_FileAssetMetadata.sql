-- Scope  : Base
-- Module : FileAssetMetadata
BEGIN TRANSACTION;
IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE (TableId=8600 AND TableName<>N'FileAsset') OR (TableName=N'FileAsset' AND TableId<>8600)) THROW 51052,'FileAsset metadata allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8600) INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8600,N'FileAsset',86001,N'File assets (internal)');
DECLARE @cols TABLE(Id int,Name sysname,Typ nvarchar(32),Kind nvarchar(24));
INSERT @cols VALUES(86001,N'Id',N'integer',NULL),(86011,N'CleanupClaimId',N'text',NULL),(86012,N'CleanupClaimedUtc',N'datetime',N'instant'),(86013,N'ContentPurgedUtc',N'datetime',N'instant'),(86014,N'CleanupAttempts',N'integer',NULL);
IF EXISTS(SELECT 1 FROM @cols c JOIN dbo.AppColumns a ON c.Id=a.ColumnId WHERE a.TableId<>8600 OR a.ColumnName<>c.Name OR a.DataType<>c.Typ)
 OR EXISTS(SELECT 1 FROM @cols c JOIN dbo.AppColumns a ON a.TableId=8600 AND a.ColumnName=c.Name WHERE a.ColumnId<>c.Id) THROW 51052,'FileAsset column allocation conflict.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType)
 SELECT Id,8600,Name,Typ FROM @cols c WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=c.Id);
COMMIT;
GO
