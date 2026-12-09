-- GLC-V1 REVIEW CANDIDATE. Run only on a disposable copy after migrations 58/59/61 and GBC.
-- Default rollback; never auto-install. Native SQL and generated write roundtrip acceptance pending.
-- Nine reviewed fields only; manager-cycle and meeting-pair contracts deliberately excluded.
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @Apply bit=0;
IF DB_ID()<=4 OR @@TRANCOUNT<>0 THROW 51064,'Select isolated application DB and close other transactions.',1;
IF COL_LENGTH(N'dbo.AppColumns',N'SqlDataType') IS NULL THROW 51064,'Run migration 61 and GBC before reviewing policies.',1;
DECLARE @Expected TABLE(ColumnID int PRIMARY KEY, ColumnName sysname, SourceKey nvarchar(80) NULL, GroupID int NULL, GroupKey nvarchar(80) NULL, TargetTable sysname, Nullable bit, Depends nvarchar(max) NULL, Policy nvarchar(max));
INSERT @Expected VALUES
(83714,N'SalaryCurrencyId',N'Currency',NULL,NULL,N'Currency',0,NULL,N'{"WritePolicy":{"DatabaseForeignKey":true}}'),
(83725,N'DepartmentId',N'Department',NULL,NULL,N'Department',1,NULL,N'{"WritePolicy":{"DatabaseForeignKey":true}}'),
(83727,N'CountryId',N'Country',NULL,NULL,N'Country',1,NULL,N'{"WritePolicy":{"DatabaseForeignKey":true}}'),
(83728,N'StateId',N'StateByCountry',NULL,NULL,N'State',1,N'{"countryId":"countryId"}',N'{"WritePolicy":{"Reference":{"TableId":8410,"KeyColumnId":84101,"MatchColumnId":84104,"LocalColumnId":83727}}}'),
(83729,N'CityId',N'CityByState',NULL,NULL,N'City',1,N'{"stateId":"stateId"}',N'{"WritePolicy":{"Reference":{"TableId":8420,"KeyColumnId":84201,"MatchColumnId":84204,"LocalColumnId":83728}}}'),
(83730,N'GenderChoiceId',NULL,1,N'employee-gender',N'AppChoices',1,NULL,N'{"WritePolicy":{"ChoiceSelection":"allowPriorInactiveNotDeleted"}}'),
(83731,N'StatusChoiceId',NULL,2,N'employee-status',N'AppChoices',0,NULL,N'{"WritePolicy":{"ChoiceSelection":"allowPriorInactiveNotDeleted"}}'),
(83732,N'EmploymentTypeChoiceId',NULL,3,N'employee-employment-type',N'AppChoices',1,NULL,N'{"WritePolicy":{"ChoiceSelection":"allowPriorInactiveNotDeleted"}}'),
(83733,N'SourceChoiceId',NULL,4,N'employee-source',N'AppChoices',1,NULL,N'{"WritePolicy":{"ChoiceSelection":"allowPriorInactiveNotDeleted"}}');
BEGIN TRY
 BEGIN TRANSACTION;
 DECLARE @Lock int;
 EXEC @Lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode=N'Exclusive',@LockOwner=N'Transaction',@LockTimeout=10000;
 IF @Lock<0 THROW 51064,'Metadata lock unavailable.',1;
 IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableID=8370 AND TableName=N'Employee' AND PrimaryKeyColumnId=83701) THROW 51064,'Unexpected Employee identity.',1;
 IF EXISTS(SELECT 1 FROM @Expected e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns c JOIN dbo.AppColumnProperties p ON p.TableID=c.TableID AND p.ColumnID=c.ColumnID WHERE c.TableID=8370 AND c.ColumnID=e.ColumnID AND c.ColumnName=e.ColumnName AND c.DataType=N'integer' AND c.SqlDataType=N'int' AND c.SqlIsNullable=e.Nullable AND ISNULL(c.SourceKey,N'')=ISNULL(e.SourceKey,N'') AND ISNULL(c.ChoiceGroupId,0)=ISNULL(e.GroupID,0) AND ISNULL(c.ChoiceValueMode,N'')=CASE WHEN e.GroupID IS NULL THEN N'' ELSE N'id' END AND p.ValueAdapterKey=N'NullableNumericOption' AND p.OptionsJson IS NULL AND ISNULL(p.OptionDependsOnJson,N'')=ISNULL(e.Depends,N'') AND c.ControlType IN ('CMB','DRP','DDL','LKP','ELK','CHS','GCB') AND (p.ValidationSettingsJson IS NULL OR p.ValidationSettingsJson=e.Policy)))
 THROW 51064,'Metadata or existing policy differs; inspect rather than overwrite.',1;
 IF EXISTS(SELECT 1 FROM @Expected e WHERE NOT EXISTS(SELECT 1 FROM sys.foreign_keys fk JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=fk.object_id JOIN sys.columns c ON c.object_id=fc.parent_object_id AND c.column_id=fc.parent_column_id JOIN sys.columns r ON r.object_id=fc.referenced_object_id AND r.column_id=fc.referenced_column_id WHERE fk.parent_object_id=OBJECT_ID(N'dbo.Employee') AND fk.referenced_object_id=OBJECT_ID(N'dbo.'+QUOTENAME(e.TargetTable)) AND fk.is_disabled=0 AND fk.is_not_trusted=0 AND c.name=e.ColumnName AND TYPE_NAME(c.user_type_id)=N'int' AND c.is_nullable=e.Nullable AND r.name=N'Id' AND (SELECT COUNT(*) FROM sys.foreign_key_columns x WHERE x.constraint_object_id=fk.object_id)=1))
 THROW 51064,'Missing or incompatible trusted Employee foreign key.',1;
 IF EXISTS(SELECT 1 FROM @Expected e WHERE e.GroupID IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.AppChoicesGroups g WHERE g.Id=e.GroupID AND g.GroupKey=e.GroupKey AND g.IsDeleted=0)) THROW 51064,'Choice group identity mismatch.',1;
 IF EXISTS(SELECT 1 FROM (VALUES(8410,N'State',84101,84104,N'CountryId'),(8420,N'City',84201,84204,N'StateId')) v(TableID,TableName,PK,MatchID,MatchName) WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables t JOIN dbo.AppColumns k ON k.TableID=t.TableID AND k.ColumnID=v.PK JOIN dbo.AppColumns m ON m.TableID=t.TableID AND m.ColumnID=v.MatchID WHERE t.TableID=v.TableID AND t.TableName=v.TableName AND t.PrimaryKeyColumnId=v.PK AND t.SoftDeleteColumnName IS NULL AND k.ColumnName=N'Id' AND k.SqlDataType=N'int' AND k.SqlIsNullable=0 AND m.ColumnName=v.MatchName AND m.SqlDataType=N'int' AND COL_LENGTH(N'dbo.'+QUOTENAME(v.TableName),v.MatchName)=4)) THROW 51064,'Cascade metadata requires reviewed registered target keys.',1;
 SELECT e.ColumnID,e.ColumnName,p.ValidationSettingsJson AS BeforePolicy,e.Policy AS ProposedPolicy FROM @Expected e JOIN dbo.AppColumnProperties p ON p.TableID=8370 AND p.ColumnID=e.ColumnID ORDER BY e.ColumnID;
 UPDATE p SET ValidationSettingsJson=e.Policy FROM dbo.AppColumnProperties p JOIN @Expected e ON e.ColumnID=p.ColumnID WHERE p.TableID=8370 AND p.ValidationSettingsJson IS NULL;
 DECLARE @Rows int=@@ROWCOUNT;
 IF @Apply=1 COMMIT TRANSACTION; ELSE ROLLBACK TRANSACTION;
 SELECT DB_NAME() AS DatabaseName,@Apply AS Applied,@Rows AS ProposedOrUpdatedRows;
END TRY
BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
 THROW;
END CATCH;
