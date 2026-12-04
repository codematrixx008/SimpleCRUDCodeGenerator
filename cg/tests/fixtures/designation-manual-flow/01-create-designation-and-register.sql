-- MANUAL EXECUTION ONLY. Requires an already initialized isolated AR02 database
-- named SmartOffice_Designation_Test, with existing CG metadata migrations.
-- This script creates a NEW business table and basic App metadata. It does not
-- modify an existing module, execute generated SQL, or insert Designer records.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'SmartOffice_Designation_Test' OR DB_ID() <= 4
    THROW 51900, 'Select the dedicated SmartOffice_Designation_Test database.', 1;
IF OBJECT_ID(N'dbo.AppTables', N'U') IS NULL OR OBJECT_ID(N'dbo.AppColumns', N'U') IS NULL
    THROW 51900, 'Initialize AR02 application metadata first.', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'SqlDataType') IS NULL
    THROW 51900, 'Apply reviewed CG metadata migration 61 first.', 1;
BEGIN TRY
    BEGIN TRAN;
    DECLARE @lock int;
    EXEC @lock = sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata', @LockMode=N'Exclusive', @LockOwner=N'Transaction', @LockTimeout=10000;
    IF @lock < 0 THROW 51900, 'Cannot lock metadata.', 1;
    IF OBJECT_ID(N'dbo.Designation') IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=9700 OR TableName=N'Designation')
       OR EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId BETWEEN 97001 AND 97005)
       OR EXISTS(SELECT 1 FROM dbo.AppPages WHERE PageName IN(N'Designation',N'Designations') OR PageKey IN(N'designation',N'designations'))
        THROW 51900, 'Designation or proposed test IDs already exist. Do not overwrite.', 1;
    CREATE TABLE dbo.Designation (
        Id int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Designation PRIMARY KEY,
        Code nvarchar(30) NOT NULL,
        Name nvarchar(150) NOT NULL,
        Description nvarchar(500) NULL,
        IsActive bit NOT NULL CONSTRAINT DF_Designation_IsActive DEFAULT (1)
    );
    INSERT dbo.AppTables (TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName, IsStandardGridSource)
    VALUES (9700,N'Designation',97001,N'Designations',NULL,1);
    INSERT dbo.AppColumns (ColumnId,TableId,ColumnName,DataType,FieldName,ColumnHeader,ControlType,IsRequired,[Length],IsReadOnly,IsHidden,IncludedInForm)
    VALUES (97001,9700,N'Id',N'integer',NULL,N'ID',NULL,NULL,NULL,1,1,0),
           (97002,9700,N'Code',N'text',N'code',N'Code','TXT',1,30,0,0,1),
           (97003,9700,N'Name',N'text',N'name',N'Name','TXT',1,150,0,0,1),
           (97004,9700,N'Description',N'text',N'description',N'Description','TXA',0,500,0,0,1),
           (97005,9700,N'IsActive',N'boolean',N'isActive',N'Active','CHK',1,NULL,0,0,1);
    COMMIT;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK;
    THROW;
END CATCH;
SELECT TableId,TableName,PrimaryKeyColumnId,IsStandardGridSource FROM dbo.AppTables WHERE TableId=9700;
SELECT ColumnId,ColumnName,DataType,ControlType,SqlDataType,SqlIsNullable,SqlIsIdentity,SqlDefaultExpression FROM dbo.AppColumns WHERE TableId=9700 ORDER BY ColumnId;
