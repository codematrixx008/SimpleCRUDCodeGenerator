-- Scope  : Integration
-- Module : FormSchemaMetadata
-- V7: register existing physical form fields in canonical AppTables/AppColumns.
-- Additive metadata only. Never renumber existing IDs or alter any grid configuration.
SET XACT_ABORT ON;
BEGIN TRY
 BEGIN TRANSACTION;
 DECLARE @lock int;
 EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
 IF @lock<0 THROW 51054,'Form schema metadata lock unavailable.',1;
 IF OBJECT_ID(N'dbo.AppChoiceTranslations',N'U') IS NULL THROW 51054,'Fresh setup prerequisite missing: AppChoiceTranslations table.',1;
 IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE (TableId=8610 AND (TableName<>N'AppChoiceTranslations' OR PrimaryKeyColumnId<>86101 OR SoftDeleteColumnName IS NOT NULL)) OR (TableName=N'AppChoiceTranslations' AND TableId<>8610))
  THROW 51054,'AppChoiceTranslations metadata allocation conflict.',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8610)
  INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8610,N'AppChoiceTranslations',86101,N'App choice translations');
 DECLARE @fields TABLE(ColumnId int PRIMARY KEY,TableId int,ColumnName sysname,DataType nvarchar(32));
 INSERT @fields VALUES
 (83735,8370,N'NotesHtml',N'text'),
 (83736,8370,N'ExtraDataJson',N'text'),
 (83737,8370,N'PhotoFileId',N'integer'),
 (83738,8370,N'ResumeFileId',N'integer'),
 (83605,8360,N'Notes',N'text'),
 (84405,8440,N'NoteHtml',N'text'),
 (86101,8610,N'Id',N'integer'),
 (86102,8610,N'AppChoiceId',N'integer'),
 (86103,8610,N'LanguageCode',N'text'),
 (86104,8610,N'DisplayLabel',N'text');
 -- Check the owning physical table and column before inserting any registration.
 IF EXISTS(SELECT 1 FROM @fields f LEFT JOIN dbo.AppTables t ON t.TableId=f.TableId
  LEFT JOIN sys.columns c ON c.object_id=OBJECT_ID(N'dbo.'+t.TableName,N'U') AND c.name=f.ColumnName
  WHERE c.column_id IS NULL OR (f.DataType=N'integer' AND TYPE_NAME(c.system_type_id)<>N'int')
     OR (f.DataType=N'text' AND TYPE_NAME(c.system_type_id) NOT IN(N'varchar',N'nvarchar',N'char',N'nchar')))
  THROW 51054,'Form metadata requires the verified physical column and type.',1;
 IF EXISTS(SELECT 1 FROM @fields f JOIN dbo.AppColumns c ON c.ColumnId=f.ColumnId
  WHERE c.TableId<>f.TableId OR c.ColumnName<>f.ColumnName OR c.DataType<>f.DataType)
  OR EXISTS(SELECT 1 FROM @fields f JOIN dbo.AppColumns c ON c.TableId=f.TableId AND c.ColumnName=f.ColumnName WHERE c.ColumnId<>f.ColumnId)
  THROW 51054,'Form schema column metadata allocation conflict.',1;
 INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType)
  SELECT f.ColumnId,f.TableId,f.ColumnName,f.DataType FROM @fields f WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns c WHERE c.ColumnId=f.ColumnId);
 COMMIT;
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK; THROW; END CATCH;
GO
