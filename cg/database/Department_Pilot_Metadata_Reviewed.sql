/* DPA-V1 Department pilot only. Run explicitly in a reviewed DEVELOPMENT metadata DB,
   after Combined_Setup.sql and generator 58/59/60/61. Never run by generator Apply.
   No physical table changes, system-catalog discovery or new metadata contract.
   If RowVersion is not registered, enter an explicitly allocated unused ColumnId below.
   Do NOT reuse the offline fixture's ID merely because it exists in the test fixture. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @NewRowVersionColumnId int = NULL; -- owner-selected ID, only when needed
IF DB_ID() <= 4 OR @@TRANCOUNT <> 0 THROW 51062, 'Use a dedicated development user database connection.', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @LockResult int;
    EXEC @LockResult = sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode=N'Exclusive', @LockOwner=N'Transaction', @LockTimeout=10000;
    IF @LockResult < 0 THROW 51062, 'Cannot acquire metadata lock.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.AppTables WHERE TableId=8380 AND TableName=N'Department' AND PrimaryKeyColumnId=83801)
        THROW 51062, 'Unexpected Department table identity. Review metadata manually.', 1;
    DECLARE @Expected TABLE (ColumnId int PRIMARY KEY, ColumnName sysname, DataType nvarchar(32), SqlType nvarchar(32), Nullable bit, [Identity] bit, [Length] int NULL, Scale int NULL, DefaultExpression nvarchar(2000) NULL);
    INSERT @Expected VALUES
      (83801,N'Id',N'integer',N'int',0,1,NULL,NULL,NULL),
      (83802,N'Name',N'text',N'nvarchar',0,0,150,NULL,NULL),
      (83803,N'Code',N'text',N'nvarchar',0,0,30,NULL,NULL),
      (83804,N'CityName',N'text',N'nvarchar',1,0,150,NULL,NULL),
      (83805,N'IsActive',N'boolean',N'bit',0,0,NULL,NULL,N'1'),
      (83806,N'CreatedUtc',N'datetime',N'datetime2',0,0,NULL,3,N'SYSUTCDATETIME()'),
      (83807,N'Category',N'text',N'nvarchar',1,0,30,NULL,NULL);
    IF EXISTS (SELECT 1 FROM @Expected e LEFT JOIN dbo.AppColumns c ON c.TableId=8380 AND c.ColumnId=e.ColumnId AND c.ColumnName=e.ColumnName AND c.DataType=e.DataType WHERE c.ColumnId IS NULL)
        THROW 51062, 'Department column IDs/types differ from reviewed reference.', 1;
    IF EXISTS (SELECT 1 FROM dbo.AppColumns c WHERE c.TableId=8380 AND c.ColumnName<>N'RowVersion' AND NOT EXISTS(SELECT 1 FROM @Expected e WHERE e.ColumnId=c.ColumnId))
        THROW 51062, 'Additional registered Department columns require fresh review.', 1;
    DECLARE @VersionId int = (SELECT ColumnId FROM dbo.AppColumns WHERE TableId=8380 AND ColumnName=N'RowVersion');
    IF @VersionId IS NULL
    BEGIN
        IF @NewRowVersionColumnId IS NULL OR @NewRowVersionColumnId <= 0
            THROW 51062, 'RowVersion is absent. Allocate an unused ColumnId explicitly, or register through metadata UI.', 1;
        IF EXISTS (SELECT 1 FROM dbo.AppColumns WHERE ColumnId=@NewRowVersionColumnId)
            THROW 51062, 'Requested RowVersion ColumnId is already in use.', 1;
        SET @VersionId=@NewRowVersionColumnId;
        INSERT dbo.AppColumns (TableId,ColumnId,ColumnName,FieldName,DataType,IsRequired,IsReadOnly,IsHidden,IncludedInForm,SqlDataType,SqlIsNullable,SqlIsIdentity,SqlIsComputed,SqlIsRowVersion)
        VALUES (8380,@VersionId,N'RowVersion',N'rowVersion',N'text',0,1,1,0,N'rowversion',0,0,0,1);
    END;
    IF EXISTS (SELECT 1 FROM dbo.AppColumns WHERE TableId=8380 AND ColumnId=@VersionId AND (DataType<>N'text' OR (FieldName IS NOT NULL AND FieldName COLLATE Latin1_General_100_BIN2<>N'rowVersion') OR ControlType IS NOT NULL))
        THROW 51062, 'Existing RowVersion does not match the reviewed non-editable wire contract.', 1;
    IF EXISTS (SELECT 1 FROM dbo.AppColumns WHERE TableId=8380 AND ColumnId<>@VersionId AND SqlIsRowVersion=1)
        THROW 51062, 'A competing RowVersion registration exists.', 1;
    UPDATE c SET SqlDataType=e.SqlType, SqlIsNullable=e.Nullable, SqlIsIdentity=e.[Identity],
        SqlIsComputed=0, SqlComputedExpression=NULL, SqlIsRowVersion=0,
        SqlDefaultExpression=e.DefaultExpression, SqlScale=e.Scale, [Length]=e.[Length]
    FROM dbo.AppColumns c JOIN @Expected e ON e.ColumnId=c.ColumnId WHERE c.TableId=8380;
    UPDATE dbo.AppColumns SET FieldName=N'rowVersion',IsRequired=0,IsReadOnly=1,IsHidden=1,IncludedInForm=0,
        SqlDataType=N'rowversion',SqlIsNullable=0,SqlIsIdentity=0,SqlIsComputed=0,SqlIsRowVersion=1,
        SqlDefaultExpression=NULL,SqlComputedExpression=NULL,SqlScale=NULL,[Length]=NULL,[Precision]=NULL
    WHERE TableId=8380 AND ColumnId=@VersionId;
    -- Apply only the existing reviewed property keys. Preserve unrelated metadata;
    -- reject unknown or competing validation objects instead of overwriting them.
    DECLARE @Policies TABLE(ColumnId int PRIMARY KEY, Desired nvarchar(max), SeedValue nvarchar(max));
    INSERT @Policies VALUES
      (83802,N'{"WritePolicy":{"Normalize":"trim"}}',NULL),
      (83803,N'{"WritePolicy":{"Normalize":"trim"}}',NULL),
      (83804,N'{"WritePolicy":{"Normalize":"trim"},"EmptyValue":null}',N'{"EmptyValue":null}'),
      (83807,N'{"WritePolicy":{"Normalize":"trim"},"EmptyValue":null}',N'{"EmptyValue":null}');
    IF EXISTS (SELECT 1 FROM dbo.AppColumnProperties p JOIN @Policies x ON p.ColumnId=x.ColumnId WHERE p.TableId=8380 AND p.ValidationSettingsJson IS NOT NULL AND p.ValidationSettingsJson<>x.Desired AND (x.SeedValue IS NULL OR p.ValidationSettingsJson<>x.SeedValue))
        THROW 51062, 'Custom validation settings exist; reconcile through the metadata editor.', 1;
    DECLARE @Options nvarchar(max)=N'[{"Value":"operations","LabelKey":"Operations","Label":"Operations"},{"Value":"support","LabelKey":"Support","Label":"Support"},{"Value":"management","LabelKey":"Management","Label":"Management"}]';
    IF EXISTS (SELECT 1 FROM dbo.AppColumnProperties WHERE TableId=8380 AND ColumnId=83807 AND OptionsJson IS NOT NULL AND OptionsJson<>@Options)
        THROW 51062, 'Custom Category options exist; reconcile before applying reviewed metadata.', 1;
    INSERT dbo.AppColumnProperties (TableId,ColumnId,ValidationSettingsJson)
        SELECT 8380,x.ColumnId,x.Desired FROM @Policies x WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumnProperties p WHERE p.TableId=8380 AND p.ColumnId=x.ColumnId);
    UPDATE p SET ValidationSettingsJson=x.Desired FROM dbo.AppColumnProperties p JOIN @Policies x ON p.ColumnId=x.ColumnId WHERE p.TableId=8380;
    UPDATE dbo.AppColumnProperties SET OptionsJson=@Options, Searchable=1 WHERE TableId=8380 AND ColumnId=83807;
    COMMIT TRANSACTION;
    SELECT ColumnId,ColumnName,FieldName,DataType,[Length],SqlDataType,SqlIsNullable,SqlIsIdentity,SqlIsComputed,SqlIsRowVersion,SqlScale,SqlDefaultExpression,IncludedInForm
      FROM dbo.AppColumns WHERE TableId=8380 ORDER BY ColumnId;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
