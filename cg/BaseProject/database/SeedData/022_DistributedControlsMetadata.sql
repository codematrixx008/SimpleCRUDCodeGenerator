-- Scope  : Integration
-- Module : DistributedControlsMetadata
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DECLARE @fields TABLE(ColumnId int,TableId int,ColumnName nvarchar(128),DataType nvarchar(30));
INSERT @fields VALUES(83750,8370,N'RemoteWorkAllowed',N'boolean'),(83751,8370,N'PreferredContactMethodsJson',N'text'),(83807,8380,N'Category',N'text'),(83905,8390,N'ApplicationAreasJson',N'text');
IF EXISTS(SELECT 1 FROM @fields f JOIN dbo.AppColumns c ON c.ColumnId=f.ColumnId WHERE c.TableId<>f.TableId OR c.ColumnName<>f.ColumnName OR c.DataType<>f.DataType)
 OR EXISTS(SELECT 1 FROM @fields f JOIN dbo.AppColumns c ON c.TableId=f.TableId AND c.ColumnName=f.ColumnName WHERE c.ColumnId<>f.ColumnId)
 THROW 51949,'Control column metadata conflict.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType)
 SELECT f.ColumnId,f.TableId,f.ColumnName,f.DataType FROM @fields f WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns c WHERE c.ColumnId=f.ColumnId);
COMMIT;
GO
