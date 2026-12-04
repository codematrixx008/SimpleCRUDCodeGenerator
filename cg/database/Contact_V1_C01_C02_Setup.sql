-- CONTACT-V1 C01/C02: one-time isolated development setup. REVIEW before execution.
-- Run 61_AppColumns_Sql_Properties.sql first, if not already applied. Do not run against production.
-- IDs are proposed from offline source; collision checks deliberately abort rather than overwrite.
-- RowVersion exists physically but is deliberately not registered/activated until the existing hold is lifted.
-- Audit fields are excluded from editable controls; explicit AuditRole metadata drives server-owned stamping.
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @ExpectedDatabase sysname = N'REPLACE_WITH_ISOLATED_DEV_DATABASE';
IF DB_ID() <= 4 OR DB_NAME() <> @ExpectedDatabase THROW 51070, 'Select and explicitly name the isolated development database.', 1;
IF @@TRANCOUNT <> 0 THROW 51070, 'Use a dedicated connection.', 1;
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL OR COL_LENGTH(N'dbo.AppColumns', N'SqlIsRowVersion') IS NULL OR COL_LENGTH(N'dbo.AppColumns', N'SqlScale') IS NULL OR OBJECT_ID(N'dbo.AppColumnProperties', N'U') IS NULL
    THROW 51070, 'Required application metadata schema or Users table is missing.', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @LockResult int;
    EXEC @LockResult = sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata', @LockMode=N'Exclusive', @LockOwner=N'Transaction', @LockTimeout=10000;
    IF @LockResult < 0 THROW 51070, 'Cannot acquire metadata lock.', 1;
    IF OBJECT_ID(N'dbo.Contact') IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8900 OR TableName=N'Contact') OR EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId BETWEEN 89001 AND 89012) OR EXISTS(SELECT 1 FROM dbo.AppPages WHERE PageKey=N'contacts' OR PageName=N'Contact')
        THROW 51070, 'Contact or proposed metadata IDs already exist. Stop and reconcile; no overwrite.', 1;
    CREATE TABLE dbo.Contact
    (
        ContactId int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Contact PRIMARY KEY,
        FullName nvarchar(150) NOT NULL,
        Email nvarchar(254) NOT NULL CONSTRAINT CK_Contact_Email_NotBlank CHECK(LEN(LTRIM(RTRIM(Email))) > 0),
        Phone nvarchar(30) NULL,
        BirthDate date NULL,
        Description nvarchar(max) NULL,
        IsActive bit NOT NULL CONSTRAINT DF_Contact_IsActive DEFAULT(1),
        CreatedUtc datetime2(3) NOT NULL CONSTRAINT DF_Contact_CreatedUtc DEFAULT SYSUTCDATETIME(),
        CreatedByUserId int NULL CONSTRAINT FK_Contact_CreatedByUserId REFERENCES dbo.Users(UserId),
        ModifiedUtc datetime2(3) NULL,
        ModifiedByUserId int NULL CONSTRAINT FK_Contact_ModifiedByUserId REFERENCES dbo.Users(UserId),
        RowVersion rowversion NOT NULL
    );
    CREATE INDEX IX_Contact_FullName ON dbo.Contact(FullName);
    INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName,IsStandardGridSource)
        VALUES (8900,N'Contact',89001,N'Contacts',NULL,1);
    INSERT dbo.AppColumns([ColumnId], [TableId], [ColumnName], [DataType], [FieldName], [ColumnHeader], [LabelKey], [ControlType], [ValueKind], [IsRequired], [Length], [Precision], [IsReadOnly], [IsHidden], [IncludedInForm], [SqlDataType], [SqlIsNullable], [SqlIsIdentity], [SqlDefaultExpression], [SqlIsComputed], [SqlIsRowVersion], [SqlScale]) VALUES
        (89001, 8900, N'ContactId', N'integer', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, 0, N'int', 0, 1, NULL, 0, 0, NULL),
        (89002, 8900, N'FullName', N'text', N'fullName', N'Full Name', N'FullName', N'TXT', NULL, 1, 150, NULL, 0, 0, 1, N'nvarchar', 0, 0, NULL, 0, 0, NULL),
        (89003, 8900, N'Email', N'text', N'email', N'Email', N'Email', N'EML', NULL, 1, 254, NULL, 0, 0, 1, N'nvarchar', 0, 0, NULL, 0, 0, NULL),
        (89004, 8900, N'Phone', N'text', N'phone', N'Phone', N'Phone', N'TEL', N'phone', NULL, 30, NULL, 0, 0, 1, N'nvarchar', 1, 0, NULL, 0, 0, NULL),
        (89005, 8900, N'BirthDate', N'date', N'birthDate', N'Birth Date', N'BirthDate', N'DAT', N'date', NULL, NULL, NULL, 0, 0, 1, N'date', 1, 0, NULL, 0, 0, NULL),
        (89006, 8900, N'Description', N'text', N'description', N'Description', N'Description', N'TXA', NULL, NULL, NULL, NULL, 0, 0, 1, N'nvarchar', 1, 0, NULL, 0, 0, NULL),
        (89007, 8900, N'IsActive', N'boolean', N'isActive', N'Active', N'Active', N'CHK', NULL, NULL, NULL, NULL, 0, 0, 1, N'bit', 0, 0, N'1', 0, 0, NULL),
        (89008, 8900, N'CreatedUtc', N'datetime', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, 0, N'datetime2', 0, 0, N'SYSUTCDATETIME()', 0, 0, 3),
        (89009, 8900, N'CreatedByUserId', N'integer', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, 0, N'int', 1, 0, NULL, 0, 0, NULL),
        (89010, 8900, N'ModifiedUtc', N'datetime', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, 0, N'datetime2', 1, 0, NULL, 0, 0, 3),
        (89011, 8900, N'ModifiedByUserId', N'integer', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, 0, N'int', 1, 0, NULL, 0, 0, NULL);
    INSERT dbo.AppColumnProperties(TableId,ColumnId,ValidationSettingsJson) VALUES
        (8900, 89002, N'{"WritePolicy":{"Normalize":"trim"}}'),
        (8900, 89003, N'{"WritePolicy":{"Normalize":"trim"}}'),
        (8900, 89004, N'{"EmptyValue":null}'),
        (8900, 89005, N'{"EmptyValue":null}'),
        (8900, 89006, N'{"EmptyValue":null}'),
        (8900, 89008, N'{"AuditRole":"CreatedUtc"}'),
        (8900, 89009, N'{"AuditRole":"CreatedByUserId"}'),
        (8900, 89010, N'{"AuditRole":"ModifiedUtc"}'),
        (8900, 89011, N'{"AuditRole":"ModifiedByUserId"}');
    IF (SELECT COUNT(*) FROM dbo.AppColumns WHERE TableId=8900)<>11 THROW 51070, 'Contact column registration mismatch.', 1;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
