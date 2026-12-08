-- Scope  : Integration
-- Module : AppColumnMetadata
-- Run only against an isolated database after 55,56,57. No persistent changes.
SET NOCOUNT ON;
IF NOT EXISTS(SELECT 1 FROM sys.extended_properties WHERE class=1 AND major_id=OBJECT_ID(N'dbo.AppColumns') AND minor_id=0 AND name=N'AppColumnDefaultsV1Seeded') THROW 51058,'Metadata seed marker missing.',1;
IF NOT EXISTS(SELECT 1 FROM sys.key_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.AppColumns') AND type='PK') THROW 51058,'Original AppColumns primary key missing.',1;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE parent_object_id=OBJECT_ID(N'dbo.AppColumnProperties') AND name=N'FK_AppColumnProperties_AppColumns' AND is_disabled=0 AND is_not_trusted=0) THROW 51058,'Composite foreign key missing or disabled.',1;
IF (SELECT COUNT(*) FROM dbo.AppColumns)<>(SELECT COUNT(*) FROM dbo.vw_AppColumnMetadata) THROW 51058,'Join must preserve all core rows without duplicates.',1;
IF EXISTS(SELECT 1 FROM dbo.vw_AppColumnMetadata WHERE FieldName IS NOT NULL AND SqlType IS NULL) THROW 51058,'Authored field has no visible physical column.',1;
IF EXISTS(SELECT 1 FROM dbo.vw_AppColumnMetadata WHERE OptionsJson IS NOT NULL AND (SourceKey IS NOT NULL OR ChoiceGroupId IS NOT NULL)) THROW 51058,'Conflicting option sources.',1;
IF EXISTS(SELECT 1 FROM dbo.AppColumns c WHERE c.ChoiceGroupId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.AppChoicesGroups g WHERE g.Id=c.ChoiceGroupId AND g.IsDeleted=0)) THROW 51058,'Unknown choice group.',1;
DECLARE @export TABLE(MetadataJson nvarchar(max));
INSERT @export EXEC dbo.USP_AppColumnMetadata_Get @TableId=8370;
IF (SELECT COUNT(*) FROM @export)<>1 OR EXISTS(SELECT 1 FROM @export WHERE ISJSON(MetadataJson)<>1 OR JSON_VALUE(MetadataJson,'$.version')<>'1') THROW 51058,'Invalid JSON envelope.',1;
IF (SELECT COUNT(*) FROM @export CROSS APPLY OPENJSON(MetadataJson,'$.rows'))<>(SELECT COUNT(*) FROM dbo.AppColumns WHERE TableId=8370) THROW 51058,'Table filter/export mismatch.',1;
IF NOT EXISTS(SELECT 1 FROM @export CROSS APPLY OPENJSON(MetadataJson,'$.rows') WITH(ColumnId int '$.core.ColumnId',ChoiceGroupId int '$.core.ChoiceGroupId',Mode varchar(10) '$.core.ChoiceValueMode',ActionKey nvarchar(100) '$.core.ActionKey') r WHERE r.ColumnId=83730 AND r.ChoiceGroupId=1 AND r.Mode='id' AND r.ActionKey=N'manage.appChoices') THROW 51058,'Employee gender seed mismatch.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumnProperties WHERE TableId=8390 AND ColumnId=83905 AND JSON_VALUE(OptionsJson,'$[0].Value')=N'web') THROW 51058,'Skill static options missing.',1;
GO
-- Negative DML tests: each transaction rolls back even if an unexpected result is encountered.
SET XACT_ABORT OFF;
BEGIN TRY
 BEGIN TRANSACTION;
 INSERT dbo.AppColumnProperties(TableId,ColumnId) VALUES(8390,83730);
 ROLLBACK; THROW 51058,'Wrong-table FK unexpectedly accepted.',1;
END TRY BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 IF ERROR_NUMBER()<>547 THROW;
END CATCH;
BEGIN TRY
 BEGIN TRANSACTION;
 INSERT dbo.AppColumnProperties(TableId,ColumnId) VALUES(8370,83730);
 ROLLBACK; THROW 51058,'Duplicate extension unexpectedly accepted.',1;
END TRY BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 IF ERROR_NUMBER() NOT IN(2601,2627) THROW;
END CATCH;
BEGIN TRY
 BEGIN TRANSACTION;
 UPDATE dbo.AppColumns SET SourceKey=N'Department' WHERE TableId=8370 AND ColumnId=83730;
 ROLLBACK; THROW 51058,'Conflicting core sources unexpectedly accepted.',1;
END TRY BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 IF ERROR_NUMBER()<>547 THROW;
END CATCH;
BEGIN TRY
 BEGIN TRANSACTION;
 UPDATE dbo.AppColumns SET ChoiceValueMode='invalid' WHERE TableId=8370 AND ColumnId=83730;
 ROLLBACK; THROW 51058,'Invalid choice mode unexpectedly accepted.',1;
END TRY BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 IF ERROR_NUMBER()<>547 THROW;
END CATCH;
BEGIN TRY
 BEGIN TRANSACTION;
 UPDATE dbo.AppColumnProperties SET OptionsJson=N'not json' WHERE TableId=8390 AND ColumnId=83905;
 ROLLBACK; THROW 51058,'Invalid JSON unexpectedly accepted.',1;
END TRY BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 IF ERROR_NUMBER()<>547 THROW;
END CATCH;
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.AppColumns SET ChoiceGroupId=2147483647 WHERE TableId=8370 AND ColumnId=83730;
    ROLLBACK; THROW 51058,'Invalid choice group FK unexpectedly accepted.',1;
END TRY BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK;
    IF ERROR_NUMBER()<>547 THROW;
END CATCH;
IF EXISTS (SELECT 1 FROM (VALUES (1,N'employee-gender'),(2,N'employee-status'),(3,N'employee-employment-type'),(4,N'employee-source'),(5,N'document-type')) v(Id,GroupKey)
    LEFT JOIN dbo.AppChoicesGroups g ON g.Id=v.Id AND g.GroupKey=v.GroupKey WHERE g.Id IS NULL)
    THROW 51058,'AC-01 stable group identity mismatch.',1;
PRINT N'PASS: native metadata structure, export and negative constraints.';
GO
