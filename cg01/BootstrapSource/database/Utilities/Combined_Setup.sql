-- Scope  : Base
-- Module : Preflight
-- SQLCMD mode is required. Run against a new empty user database only.
:ON ERROR EXIT
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;
SET QUOTED_IDENTIFIER ON;
GO
IF TRY_CONVERT(INT, SERVERPROPERTY('ProductMajorVersion')) < 15
    THROW 51990, 'SQL Server 2019 or newer is required.', 1;
IF (SELECT compatibility_level FROM sys.databases WHERE database_id = DB_ID()) < 150
    THROW 51990, 'Database compatibility level 150 or newer is required.', 1;
IF DB_ID() <= 4
    THROW 51990, 'Select a new empty user database, not a system database.', 1;
IF EXISTS (SELECT 1 FROM sys.objects WHERE is_ms_shipped = 0 AND type IN ('U','V','P','PC','FN','IF','TF','TR','SO','SN'))
    OR EXISTS (SELECT 1 FROM sys.types WHERE is_user_defined = 1)
    THROW 51990, 'Database is not empty. Do not rerun setup on a partial or existing database.', 1;
GO

-- Source: Sequences/AddressIdSequence.sql
-- Scope  : Base
-- Module : AddressIdSequence
CREATE SEQUENCE dbo.AddressIdSequence
    AS INT
    START WITH 1000
    INCREMENT BY 1;
GO

-- Source: Sequences/PhoneIdSequence.sql
-- Scope  : Project
-- Module : PhoneIdSequence
CREATE SEQUENCE dbo.PhoneIdSequence
    AS INT
    START WITH 1000
    INCREMENT BY 1;
GO

-- Source: Functions/001_fn_IsSingleJsonValue.sql
-- Scope  : Base
-- Module : fn_IsSingleJsonValue
-- SQL Server 2019 equivalent of ISJSON(value, VALUE).
CREATE OR ALTER FUNCTION dbo.fn_IsSingleJsonValue
(
    @Value NVARCHAR(MAX)
)
RETURNS BIT
AS
BEGIN
    IF @Value IS NULL RETURN 0;

    DECLARE @Wrapped NVARCHAR(MAX) = N'[' + @Value + N']';
    IF ISJSON(@Wrapped) <> 1 RETURN 0;

    DECLARE @Count BIGINT;
    SELECT @Count = COUNT_BIG(*) FROM OPENJSON(@Wrapped);
    RETURN CONVERT(BIT, CASE WHEN @Count = 1 THEN 1 ELSE 0 END);
END;
GO

-- Source: Functions/002_fn_GridSqlType.sql
-- Scope  : Base
-- Module : fn_GridSqlType
-- Final definition from source 04.
CREATE OR ALTER FUNCTION dbo.fn_GridSqlType
(
    @DataType nvarchar(32)
)
RETURNS nvarchar(50)
AS
BEGIN
    RETURN CASE @DataType
        WHEN N'integer'  THEN N'bigint'
        WHEN N'decimal'  THEN N'decimal(38,10)'
        WHEN N'float'    THEN N'float'
        WHEN N'boolean'  THEN N'bit'
        WHEN N'date'     THEN N'date'
        WHEN N'time'     THEN N'time(0)'
        WHEN N'datetime' THEN N'datetime2(3)'
        ELSE N'nvarchar(4000)'
    END;
END;
GO

-- Source: Functions/003_fn_GridRuleConditionSql.sql
-- Scope  : Base
-- Module : fn_GridRuleConditionSql
-- Final definition from source 04.
CREATE OR ALTER FUNCTION dbo.fn_GridRuleConditionSql
(
    @ColumnId int,
    @RuleId int,
    @DataType nvarchar(32),
    @Operator nvarchar(40)
)
RETURNS nvarchar(max)
AS
BEGIN
    DECLARE @ColumnSql nvarchar(100) =
        N'q.' + QUOTENAME(CONVERT(varchar(20), @ColumnId));
    DECLARE @SqlType nvarchar(50) = dbo.fn_GridSqlType(@DataType);
    DECLARE @RuleKey varchar(20) = CONVERT(varchar(20), @RuleId);
    DECLARE @ValueSql nvarchar(max);
    DECLARE @Value2Sql nvarchar(max);
    DECLARE @TextSql nvarchar(max);
    DECLARE @CompareSql nvarchar(max);
    DECLARE @Condition nvarchar(max);
    DECLARE @CalendarZone nvarchar(max) = N'(SELECT CalendarZone FROM #RuleParams WHERE RuleId='+@RuleKey+N')';
    DECLARE @Today nvarchar(max) = N'CONVERT(date,(SYSUTCDATETIME() AT TIME ZONE N''UTC'') AT TIME ZONE '+@CalendarZone+N')';
    DECLARE @CalendarDay nvarchar(max) = N'CONVERT(date,' +
      CASE WHEN @DataType=N'datetime' THEN N'('+@ColumnSql+N' AT TIME ZONE N''UTC'') AT TIME ZONE '+@CalendarZone
      ELSE @ColumnSql END + N')';

    -- The boolean parser accepts true/false and 1/0, as in the original SP.
    SET @ValueSql = CASE WHEN @DataType = N'boolean' THEN
        N'(SELECT CASE WHEN LOWER(Val) IN(N''true'',N''1'') THEN CONVERT(bit,1)'
        + N' WHEN LOWER(Val) IN(N''false'',N''0'') THEN CONVERT(bit,0)'
        + N' ELSE NULL END FROM #RuleParams WHERE RuleId=' + @RuleKey + N')'
    ELSE
        N'(SELECT TRY_CONVERT(' + @SqlType
        + N',Val) FROM #RuleParams WHERE RuleId=' + @RuleKey + N')'
    END;

    SET @Value2Sql =
        N'(SELECT TRY_CONVERT(' + @SqlType
        + N',Val2) FROM #RuleParams WHERE RuleId=' + @RuleKey + N')';
    SET @TextSql = N'CONVERT(nvarchar(4000),' + @ColumnSql + N')';
    SET @CompareSql = CASE WHEN @DataType = N'text'
        THEN @TextSql ELSE @ColumnSql END;

    -- 01. Text and typed comparison operators.
    SET @Condition = CASE @Operator
        WHEN N'contains' THEN
            N'CHARINDEX(LOWER(' + @ValueSql + N'),LOWER(' + @TextSql + N'))>0'
        WHEN N'notContains' THEN
            N'CHARINDEX(LOWER(' + @ValueSql + N'),LOWER(' + @TextSql + N'))=0'
        WHEN N'startsWith' THEN
            N'LEFT(LOWER(' + @TextSql + N'),LEN(' + @ValueSql + N'))=LOWER(' + @ValueSql + N')'
        WHEN N'endsWith' THEN
            N'RIGHT(LOWER(' + @TextSql + N'),LEN(' + @ValueSql + N'))=LOWER(' + @ValueSql + N')'
        WHEN N'equals'     THEN @CompareSql + N'='  + @ValueSql
        WHEN N'notEquals'  THEN @CompareSql + N'<>' + @ValueSql
        WHEN N'gt'         THEN @CompareSql + N'>'  + @ValueSql
        WHEN N'gte'        THEN @CompareSql + N'>=' + @ValueSql
        WHEN N'lt'         THEN @CompareSql + N'<'  + @ValueSql
        WHEN N'lte'        THEN @CompareSql + N'<=' + @ValueSql
        WHEN N'between' THEN
            N'(' + @CompareSql + N' BETWEEN ' + @ValueSql + N' AND ' + @Value2Sql + N')'
        WHEN N'notBetween' THEN
            N'(' + @CompareSql + N' NOT BETWEEN ' + @ValueSql + N' AND ' + @Value2Sql + N')'
        WHEN N'isEmpty' THEN
            N'(' + @ColumnSql + N' IS NULL'
            + IIF(@DataType = N'text', N' OR ' + @TextSql + N'=N''''', N'') + N')'
        WHEN N'isNotEmpty' THEN
            N'(' + @ColumnSql + N' IS NOT NULL'
            + IIF(@DataType = N'text', N' AND ' + @TextSql + N'<>N''''', N'') + N')'
        WHEN N'isTrue'  THEN @ColumnSql + N'=CONVERT(bit,1)'
        WHEN N'isFalse' THEN @ColumnSql + N'=CONVERT(bit,0)'
        ELSE N'1=0'
    END;

    -- 02. Relative day filters use the effective display timezone.
    IF @Operator IN (N'today', N'yesterday', N'tomorrow')
    BEGIN
        SET @Condition = @CalendarDay + N'=' + CASE @Operator
            WHEN N'today' THEN @Today
            WHEN N'yesterday' THEN N'DATEADD(day,-1,' + @Today + N')'
            ELSE N'DATEADD(day,1,' + @Today + N')'
        END;
    END;

    -- 03. Calendar week/month/year filters, half-open [start,end).
    IF @Operator IN
    (
        N'thisWeek', N'lastWeek', N'thisMonth',
        N'lastMonth', N'thisYear', N'lastYear'
    )
    BEGIN
        DECLARE @Start nvarchar(max);
        DECLARE @End nvarchar(max);

        SET @Start = CASE @Operator
            WHEN N'thisWeek' THEN
                N'DATEADD(day,-(DATEDIFF(day,0,' + @Today + N')%7),' + @Today + N')'
            WHEN N'lastWeek' THEN
                N'DATEADD(day,-7-(DATEDIFF(day,0,' + @Today + N')%7),' + @Today + N')'
            WHEN N'thisMonth' THEN
                N'DATEFROMPARTS(YEAR(' + @Today + N'),MONTH(' + @Today + N'),1)'
            WHEN N'lastMonth' THEN
                N'DATEADD(month,-1,DATEFROMPARTS(YEAR(' + @Today + N'),MONTH(' + @Today + N'),1))'
            WHEN N'thisYear' THEN
                N'DATEFROMPARTS(YEAR(' + @Today + N'),1,1)'
            ELSE
                N'DATEFROMPARTS(YEAR(' + @Today + N')-1,1,1)'
        END;

        SET @End = CASE
            WHEN @Operator LIKE N'%Week' THEN N'DATEADD(day,7,' + @Start + N')'
            WHEN @Operator LIKE N'%Month' THEN N'DATEADD(month,1,' + @Start + N')'
            ELSE N'DATEADD(year,1,' + @Start + N')'
        END;

        SET @Condition = N'(' + @CalendarDay + N'>=' + @Start
            + N' AND ' + @CalendarDay + N'<' + @End + N')';
    END;

    RETURN @Condition;
END;
GO

-- Source: Functions/fn_GridCsvCellSql.sql
-- Scope  : Base
-- Module : fn_GridCsvCellSql
-- Final definition from source 04.
CREATE OR ALTER FUNCTION dbo.fn_GridCsvCellSql
(
    @ColumnId int,
    @DataType nvarchar(32)
)
RETURNS nvarchar(max)
AS
BEGIN
    DECLARE @Field nvarchar(100) =
        N'q.' + QUOTENAME(CONVERT(varchar(20), @ColumnId));
    DECLARE @Value nvarchar(max) = N'COALESCE(' + CASE WHEN @DataType=N'datetime'
        THEN N'CONVERT(nvarchar(23),'+@Field+N',126)+N''Z'''
        ELSE N'CONVERT(nvarchar(max),'+@Field+N')' END + N',N'''')';

    RETURN N'NCHAR(34)+REPLACE('
        + N'CASE WHEN LEFT(LTRIM(REPLACE(' + @Value
        + N',NCHAR(9),N'' '')),1) IN(N''='',N''+'',N''-'',N''@'')'
        + N' THEN NCHAR(39)+' + @Value
        + N' ELSE ' + @Value + N' END'
        + N',NCHAR(34),NCHAR(34)+NCHAR(34))+NCHAR(34)';
END;
GO

-- Source: Tables/001_AppChoicesGroups.sql
-- Scope  : Base
-- Module : AppChoicesGroups
-- Final table definition. Source: 13 plus later schema changes.
CREATE TABLE dbo.AppChoicesGroups
(
    Id           INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppChoicesGroups PRIMARY KEY,
    GroupKey     NVARCHAR(80)   NOT NULL,
    GroupName    NVARCHAR(200)  NOT NULL,
    Notes        NVARCHAR(500)  NULL,
    IsActive     BIT            NOT NULL CONSTRAINT DF_AppChoicesGroups_Active DEFAULT 1,
    IsDeleted    BIT            NOT NULL CONSTRAINT DF_AppChoicesGroups_Deleted DEFAULT 0,
    CreatedDate  DATETIME2(3)   NOT NULL CONSTRAINT DF_AppChoicesGroups_Created DEFAULT SYSUTCDATETIME(),
    ModifiedDT   DATETIME2(3)   NULL,
    CreatedBy    INT            NULL,
    ModifiedBy   INT            NULL
);
GO

-- Indexes
CREATE UNIQUE INDEX UX_AppChoicesGroups_GroupKey ON dbo.AppChoicesGroups(GroupKey);
GO

-- Source: Tables/004_AppNotifications.sql
-- Scope  : Integration
-- Module : AppNotifications
-- Final table definition. Source: 38 plus later schema changes.
CREATE TABLE dbo.AppNotifications
(
    NotificationId      BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotifications PRIMARY KEY,
    EventId             UNIQUEIDENTIFIER  NOT NULL CONSTRAINT UQ_AppNotifications_Event UNIQUE,
    EventType           VARCHAR(48)       NOT NULL,
    RelatedEntityTypeId INT               NULL,
    RelatedEntityId     NVARCHAR(64)      NULL,
    RelatedEntityName   NVARCHAR(150)     NULL,
    CreatedUtc          DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotifications_Created DEFAULT SYSUTCDATETIME(),
    MessageKey          VARCHAR(48)       NOT NULL CONSTRAINT DF_AppNotifications_Message DEFAULT 'NotificationOfficeNotice',
    Severity            VARCHAR(16)       NOT NULL CONSTRAINT DF_AppNotifications_Severity DEFAULT 'Normal',
    PanelKey            VARCHAR(32)       NOT NULL CONSTRAINT DF_AppNotifications_Panel DEFAULT 'Announcement',
    IsMandatory         BIT               NOT NULL CONSTRAINT DF_AppNotifications_Mandatory DEFAULT 0,
    StartsUtc           DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotifications_Start DEFAULT SYSUTCDATETIME(),
    ExpiresUtc          DATETIME2(3)      NULL,
    CreatedByOperator   NVARCHAR(80)      NULL,
    PublishCommandHash  BINARY(32)        NULL,
    PolicyVersion       VARCHAR(24)       NOT NULL CONSTRAINT DF_AppNotifications_PolicyVersion DEFAULT 'v1',
    GatePriority        INT               NULL,
    MaxPostpones        TINYINT           NOT NULL CONSTRAINT DF_AppNotifications_MaxPostpones DEFAULT 3,
    Allow15             BIT               NOT NULL CONSTRAINT DF_AppNotifications_Allow15 DEFAULT 1,
    Allow60             BIT               NOT NULL CONSTRAINT DF_AppNotifications_Allow60 DEFAULT 1,
    MessageVersion      TINYINT           NOT NULL CONSTRAINT DF_AppNotifications_MessageVersion DEFAULT 1,
    LockMode            VARCHAR(24)       NOT NULL CONSTRAINT DF_AppNotifications_LockMode DEFAULT 'Legacy',
    Subject             NVARCHAR(200)     NULL,
    CustomMessage       NVARCHAR(4000)    NULL,
    Category            NVARCHAR(80)      NULL,
    SenderUserId        INT               NULL,
    LockModule          VARCHAR(32)       NULL,
    CONSTRAINT CK_AppNotifications_LockModule CHECK ((LockMode='ModuleWriteLock' AND LockModule IS NOT NULL AND LEN(LockModule)>0) OR (LockMode<>'ModuleWriteLock' AND LockModule IS NULL)),
    CONSTRAINT CK_AppNotifications_LockMode CHECK (
        LockMode IN ('Legacy','None','ModuleWriteLock','ApplicationWriteLock','ApplicationFullLock')
        AND (LockMode NOT IN ('ModuleWriteLock','ApplicationWriteLock','ApplicationFullLock') OR IsMandatory=1)
        AND (LockMode<>'ApplicationFullLock' OR (Severity='CriticalL3' AND ExpiresUtc IS NULL
            AND MaxPostpones=0 AND Allow15=0 AND Allow60=0))
        AND (LockMode<>'None' OR IsMandatory=0)),
    CONSTRAINT CK_AppNotifications_RelatedEntity CHECK (
        (RelatedEntityTypeId IS NULL AND RelatedEntityId IS NULL AND RelatedEntityName IS NULL) OR
        (RelatedEntityTypeId IS NOT NULL AND RelatedEntityTypeId>0 AND RelatedEntityId IS NOT NULL AND LEN(RelatedEntityId)>0)),
    CONSTRAINT CK_AppNotifications_Severity CHECK (Severity IN ('Broadcast','Normal','Warning','CriticalL1','CriticalL2','CriticalL3')),
    CONSTRAINT CK_AppNotifications_Panel CHECK (PanelKey IN ('Employee','Announcement','Acknowledgement')),
    CONSTRAINT CK_AppNotifications_Mandatory CHECK (IsMandatory = 0 OR (PanelKey = 'Acknowledgement' AND Severity IN ('CriticalL1','CriticalL2','CriticalL3'))),
    CONSTRAINT CK_AppNotifications_Closure CHECK
        ((ExpiresUtc IS NULL OR ExpiresUtc > StartsUtc)
        AND (GatePriority IS NULL OR GatePriority BETWEEN 0 AND 100) AND MaxPostpones <= 10
        AND LEN(PolicyVersion)>0 AND MessageVersion>0
        AND (MaxPostpones=0 OR Allow15=1 OR Allow60=1))
);
GO

-- Source: Tables/006_AppSettings.sql
-- Scope  : Base
-- Module : AppSettings
-- Final table definition. Source: 31 plus later schema changes.
CREATE TABLE dbo.AppSettings
(
    SettingKey         VARCHAR(64)    NOT NULL PRIMARY KEY,
    Category           VARCHAR(24)    NOT NULL,
    ValueType          VARCHAR(12)    NOT NULL CHECK(ValueType IN ('string','boolean')),
    DefaultValueJson   NVARCHAR(400)  NOT NULL CHECK(dbo.fn_IsSingleJsonValue(DefaultValueJson)=1),
    ValueJson          NVARCHAR(400)  NULL CHECK(ValueJson IS NULL OR dbo.fn_IsSingleJsonValue(ValueJson)=1),
    IsUserOverridable  BIT            NOT NULL,
    UpdatedUtc         DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    RowVersion         ROWVERSION     NOT NULL
);
GO

-- Source: Tables/007_AppTables.sql
-- Scope  : Base
-- Module : AppTables
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppTables
(
    TableId               INT            NOT NULL PRIMARY KEY,
    TableName             SYSNAME        NOT NULL UNIQUE,
    PrimaryKeyColumnId    INT            NOT NULL,
    TableLabel            NVARCHAR(100)  NOT NULL,
    SoftDeleteColumnName  SYSNAME        NULL,
    IsStandardGridSource  BIT            NOT NULL DEFAULT 0
);
GO

-- Source: Tables/009_Country.sql
-- Scope  : Base
-- Module : Country
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Country
(
    Id        INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Country PRIMARY KEY,
    IsoCode   CHAR(2)        NOT NULL CONSTRAINT UQ_Country_IsoCode UNIQUE,
    Name      NVARCHAR(150)  NOT NULL,
    IsActive  BIT            NOT NULL CONSTRAINT DF_Country_IsActive DEFAULT 1
);
GO

-- Source: Tables/010_Currency.sql
-- Scope  : Base
-- Module : Currency
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Currency
(
    Id             INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Currency PRIMARY KEY,
    IsoCode        CHAR(3)        NOT NULL CONSTRAINT UQ_Currency_IsoCode UNIQUE,
    DisplayName    NVARCHAR(100)  NOT NULL,
    Symbol         NVARCHAR(10)   NOT NULL,
    DecimalPlaces  TINYINT        NOT NULL,
    IsActive       BIT            NOT NULL CONSTRAINT DF_Currency_IsActive DEFAULT 1
);
GO

-- Source: Tables/011_Department.sql
-- Scope  : Project
-- Module : Department
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Department
(
    Id          INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Department PRIMARY KEY,
    Code        NVARCHAR(30)   NOT NULL CONSTRAINT UQ_Department_Code UNIQUE,
    Name        NVARCHAR(150)  NOT NULL,
    CityName    NVARCHAR(150)  NULL,
    IsActive    BIT            NOT NULL CONSTRAINT DF_Department_IsActive DEFAULT 1,
    CreatedUtc  DATETIME2(3)   NOT NULL CONSTRAINT DF_Department_CreatedUtc DEFAULT SYSUTCDATETIME(),
    RowVersion  ROWVERSION     NOT NULL,
    Category    NVARCHAR(30)   NULL,
    CONSTRAINT CK_Department_Category CHECK(Category IS NULL OR Category IN(N'operations',N'support',N'management'))
);
GO

-- Source: Tables/012_EntityTypes.sql
-- Scope  : Base
-- Module : EntityTypes
-- Final table definition. Source: 09 plus later schema changes.
CREATE TABLE dbo.EntityTypes
(
    entityTypeId    INT                NOT NULL CONSTRAINT PK_EntityTypes PRIMARY KEY,
    entityTypeCode  NVARCHAR(30)       NOT NULL CONSTRAINT UQ_EntityTypes_Code UNIQUE,
    entityTypeName  NVARCHAR(100)      NOT NULL,
    isActive        BIT                NOT NULL,
    createdAtUtc    DATETIMEOFFSET(3)  NOT NULL CONSTRAINT DF_EntityTypes_Created DEFAULT SYSUTCDATETIME(),
    updatedAtUtc    DATETIMEOFFSET(3)  NULL
);
GO

-- Source: Tables/013_Roles.sql
-- Scope  : Base
-- Module : Roles
-- Final table definition. Source: 46 plus later schema changes.
CREATE TABLE dbo.Roles
(
    Id           INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
    Code         NVARCHAR(30)   NOT NULL CONSTRAINT UQ_Roles_Code UNIQUE,
    Name         NVARCHAR(150)  NOT NULL,
    IsActive     BIT            NOT NULL CONSTRAINT DF_Roles_IsActive DEFAULT(1),
    Description  NVARCHAR(500)  NULL,
    CreatedUtc   DATETIME2(3)   NOT NULL CONSTRAINT DF_Roles_CreatedUtc DEFAULT SYSUTCDATETIME(),
    RowVersion   ROWVERSION     NOT NULL,
    CONSTRAINT CK_Roles_Code CHECK(LEN(LTRIM(RTRIM(Code)))>0),
    CONSTRAINT CK_Roles_Name CHECK(LEN(LTRIM(RTRIM(Name)))>0)
);
GO

-- Source: Tables/015_TimeZoneCatalog.sql
-- Scope  : Base
-- Module : TimeZoneCatalog
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.TimeZoneCatalog
(
    Id           INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_TimeZoneCatalog PRIMARY KEY,
    IanaId       NVARCHAR(64)   NOT NULL CONSTRAINT UQ_TimeZoneCatalog_IanaId UNIQUE,
    DisplayName  NVARCHAR(150)  NOT NULL,
    IsActive     BIT            NOT NULL CONSTRAINT DF_TimeZoneCatalog_IsActive DEFAULT 1
);
GO

-- Source: Tables/017_Users.sql
-- Scope  : Base
-- Module : Users
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.Users
(
    UserId              INT            IDENTITY(1,1) NOT NULL PRIMARY KEY,
    UserCode            NVARCHAR(50)   NOT NULL UNIQUE,
    DisplayName         NVARCHAR(150)  NOT NULL,
    IsActive            BIT            NOT NULL DEFAULT 1,
    CreatedUtc          DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    Email               NVARCHAR(254)  NULL,
    IsSignInAllowed     BIT            NOT NULL CONSTRAINT DF_Users_IsSignInAllowed DEFAULT(1),
    IsSystemAccount     BIT            NOT NULL CONSTRAINT DF_Users_IsSystemAccount DEFAULT(0),
    PasswordHash        NVARCHAR(400)  NULL,
    ActivatedUtc        DATETIME2(3)   NULL,
    FailedLoginCount    INT            NOT NULL CONSTRAINT DF_Users_FailedLoginCount DEFAULT(0),
    LockedUntilUtc      DATETIME2(3)   NULL,
    PasswordChangedUtc  DATETIME2(3)   NULL,
    SecurityVersion     ROWVERSION  NOT NULL
);
GO

-- Source: Tables/019_AppChoices.sql
-- Scope  : Base
-- Module : AppChoices
-- Final table definition. Source: 13 plus later schema changes.
CREATE TABLE dbo.AppChoices
(
    Id           INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppChoices PRIMARY KEY,
    GroupId      INT            NOT NULL CONSTRAINT FK_AppChoices_Groups REFERENCES dbo.AppChoicesGroups(Id),
    ChoiceCode   NVARCHAR(100)  NOT NULL,
    ChoiceName   NVARCHAR(200)  NOT NULL,
    Notes        NVARCHAR(500)  NULL,
    IsActive     BIT            NOT NULL CONSTRAINT DF_AppChoices_Active DEFAULT 1,
    IsDeleted    BIT            NOT NULL CONSTRAINT DF_AppChoices_Deleted DEFAULT 0,
    CreatedDate  DATETIME2(3)   NOT NULL CONSTRAINT DF_AppChoices_Created DEFAULT SYSUTCDATETIME(),
    ModifiedDT   DATETIME2(3)   NULL,
    CreatedBy    INT            NULL,
    ModifiedBy   INT            NULL
);
GO

-- Indexes
CREATE UNIQUE INDEX UX_AppChoices_GroupCode ON dbo.AppChoices(GroupId, ChoiceCode)
        WHERE IsDeleted = 0;
GO

CREATE UNIQUE INDEX UX_AppChoices_GroupName ON dbo.AppChoices(GroupId, ChoiceName)
        WHERE IsDeleted = 0;
GO

CREATE INDEX IX_AppChoices_Group_Active ON dbo.AppChoices(GroupId, IsDeleted, IsActive);
GO

-- Source: Tables/020_AppColumns.sql
-- Scope  : Base
-- Module : AppColumns
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppColumns
(
    ColumnId         INT            NOT NULL PRIMARY KEY,
    TableId          INT            NOT NULL REFERENCES dbo.[AppTables](TableId),
    ColumnName       SYSNAME        NOT NULL,
    DataType         NVARCHAR(32)   NOT NULL,
    FieldName        NVARCHAR(128)  NULL,
    ColumnHeader     NVARCHAR(150)  NULL,
    LabelKey         NVARCHAR(128)  NULL,
    ControlType      VARCHAR(3)     NULL,
    ValueKind        VARCHAR(30)    NULL,
    IsRequired       BIT            NULL,
    [Length]         INT            NULL,
    [Precision]      INT            NULL,
    IsReadOnly       BIT            NULL,
    IsHidden         BIT            NULL,
    IncludedInForm   BIT            NULL,
    SourceKey        NVARCHAR(80)   NULL,
    ChoiceGroupId    INT            NULL REFERENCES dbo.AppChoicesGroups(Id),
    ChoiceValueMode  VARCHAR(10)    NULL,
    ActionKey        NVARCHAR(100)  NULL,
    CONSTRAINT UQ_AppColumns_Table_Column UNIQUE(TableId,ColumnName),
    CONSTRAINT CK_AppColumns_ControlType CHECK(ControlType IS NULL OR LEN(ControlType)=3),
    CONSTRAINT CK_AppColumns_LengthPrecision CHECK(([Length] IS NULL OR [Length]>=0) AND ([Precision] IS NULL OR [Precision]>=0)),
    CONSTRAINT CK_AppColumns_OptionSource CHECK(SourceKey IS NULL OR ChoiceGroupId IS NULL),
    CONSTRAINT CK_AppColumns_ChoiceMode CHECK((ChoiceGroupId IS NULL AND ChoiceValueMode IS NULL) OR
        (ChoiceGroupId IS NOT NULL AND ChoiceValueMode IS NOT NULL AND ChoiceValueMode IN('id','name','code') AND (ControlType IS NULL OR ControlType IN('DRP','CMB')))),
    CONSTRAINT UQ_AppColumns_TableId_ColumnId UNIQUE(TableId,ColumnId)
);
GO

-- Source: Tables/021_AppGrids.sql
-- Scope  : Base
-- Module : AppGrids
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppGrids
(
    GridId         INT  NOT NULL PRIMARY KEY CONSTRAINT CK_AppGrids_GridId_Range CHECK(GridId BETWEEN 1001 AND 1999),
    TableId        INT  NOT NULL REFERENCES dbo.[AppTables](TableId),
    RowIdColumnId  INT  NOT NULL,
    OpenTabId      INT  NULL,
    SchemaVersion  INT  NOT NULL CHECK(SchemaVersion>0),
    ExecutionMode  VARCHAR(16) NOT NULL,
    ExecutionRouteKey VARCHAR(40) NULL,
    CONSTRAINT CK_AppGrids_Execution CHECK (
        (ExecutionMode = 'Standard' AND ExecutionRouteKey IS NULL
         AND (GridId BETWEEN 1010 AND 1015 OR GridId > 1041))
        OR (ExecutionMode = 'Specialized' AND ExecutionRouteKey IS NOT NULL
            AND ExecutionRouteKey IN ('LiveSpecialized','EmployeePhones','OwnerAddresses',
                'AppChoiceGroup','OwnerDocuments','OwnerNotes','Attachment','ApplicationLogs','Notification'))
    )
);
GO

-- Source: Tables/022_AppNotificationPushSubscriptions.sql
-- Scope  : Base
-- Module : AppNotificationPushSubscriptions
-- Final table definition. Source: 40 plus later schema changes.
CREATE TABLE dbo.AppNotificationPushSubscriptions
(
    SubscriptionId         BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotificationPushSubscriptions PRIMARY KEY,
    EndpointHash           BINARY(32)        NOT NULL CONSTRAINT UX_AppNotificationPushSubscriptions_Endpoint UNIQUE,
    UserId                 INT               NOT NULL REFERENCES dbo.Users(UserId),
    SessionId              UNIQUEIDENTIFIER  NOT NULL,
    ProtectedSubscription  NVARCHAR(3000)    NOT NULL,
    KeyFingerprint         BINARY(32)        NOT NULL,
    UpdatedUtc             DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotificationPushSubscriptions_Updated DEFAULT SYSUTCDATETIME(),
    DisabledUtc            DATETIME2(3)      NULL
);
GO

-- Indexes
CREATE INDEX IX_AppNotificationPushSubscriptions_User ON dbo.AppNotificationPushSubscriptions(UserId,DisabledUtc,SubscriptionId)
        INCLUDE(SessionId);
GO

-- Source: Tables/023_AppNotificationRecipients.sql
-- Scope  : Base
-- Module : AppNotificationRecipients
-- Final table definition. Source: 38 plus later schema changes.
CREATE TABLE dbo.AppNotificationRecipients
(
    NotificationId     BIGINT        NOT NULL REFERENCES dbo.AppNotifications(NotificationId),
    UserId             INT           NOT NULL REFERENCES dbo.Users(UserId),
    ReadUtc            DATETIME2(3)  NULL,
    RowVersion         ROWVERSION    NOT NULL,
    SeenUtc            DATETIME2(3)  NULL,
    ClickedUtc         DATETIME2(3)  NULL,
    ActivatedUtc       DATETIME2(3)  NULL,
    PostponedUntilUtc  DATETIME2(3)  NULL,
    PostponeCount      TINYINT       NOT NULL CONSTRAINT DF_AppNotificationRecipients_PostponeCount DEFAULT 0,
    ResolvedUtc        DATETIME2(3)  NULL,
    ClosedUtc          DATETIME2(3)  NULL,
    ExpiredUtc         DATETIME2(3)  NULL,
    CONSTRAINT PK_AppNotificationRecipients PRIMARY KEY (NotificationId, UserId),
    CONSTRAINT CK_AppNotificationRecipients_Lifecycle CHECK
        ((CASE WHEN ResolvedUtc IS NULL THEN 0 ELSE 1 END + CASE WHEN ClosedUtc IS NULL THEN 0 ELSE 1 END
        + CASE WHEN ExpiredUtc IS NULL THEN 0 ELSE 1 END) <= 1
        AND (ClickedUtc IS NULL OR (SeenUtc IS NOT NULL AND ClickedUtc >= SeenUtc))
        AND PostponeCount <= 10
        AND (PostponedUntilUtc IS NULL OR (PostponeCount > 0 AND ResolvedUtc IS NULL AND ClosedUtc IS NULL AND ExpiredUtc IS NULL)))
);
GO

-- Indexes
CREATE INDEX IX_AppNotificationRecipients_User ON dbo.AppNotificationRecipients(UserId, NotificationId DESC) INCLUDE (ReadUtc);
GO

CREATE INDEX IX_AppNotificationRecipients_Unread ON dbo.AppNotificationRecipients(UserId, NotificationId) INCLUDE (ReadUtc)
        WHERE ReadUtc IS NULL;
GO

CREATE INDEX IX_AppNotificationRecipients_Schedule ON dbo.AppNotificationRecipients(ActivatedUtc,PostponedUntilUtc,NotificationId)
        INCLUDE(UserId,ResolvedUtc,ClosedUtc,ExpiredUtc);
GO

-- Source: Tables/025_AppPages.sql
-- Scope  : Base
-- Module : AppPages
-- Final table definition. Source: 25 plus later schema changes.
CREATE TABLE dbo.AppPages
(
    PageID          INT            NOT NULL CONSTRAINT PK_AppPages PRIMARY KEY,
    PageName        NVARCHAR(128)  NOT NULL,
    PageTitle       NVARCHAR(200)  NOT NULL,
    PageKey         NVARCHAR(128)  NOT NULL CONSTRAINT UQ_AppPages_PageKey UNIQUE,
    PrimaryTableID  INT            NULL CONSTRAINT FK_AppPages_AppTables REFERENCES dbo.AppTables(TableId),
    ShowInMenu      BIT            NOT NULL,
    SortOrder       INT            NULL,
    IsActive        BIT            NOT NULL CONSTRAINT DF_AppPages_IsActive DEFAULT (1)
);
GO

-- Source: Tables/027_FileAsset.sql
-- Scope  : Base
-- Module : FileAsset
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.FileAsset
(
    Id                 INT               IDENTITY(1,1) NOT NULL CONSTRAINT PK_FileAsset PRIMARY KEY,
    StorageKey         NVARCHAR(500)     NOT NULL CONSTRAINT UQ_FileAsset_StorageKey UNIQUE,
    OriginalName       NVARCHAR(260)     NOT NULL,
    MimeType           NVARCHAR(150)     NOT NULL,
    ByteLength         BIGINT            NOT NULL,
    Sha256             VARBINARY(32)     NOT NULL,
    UploadedByUserId   INT               NULL CONSTRAINT FK_FileAsset_UploadedByUserId REFERENCES dbo.Users(UserId),
    CreatedUtc         DATETIME2(3)      NOT NULL CONSTRAINT DF_FileAsset_CreatedUtc DEFAULT SYSUTCDATETIME(),
    IsDeleted          BIT               NOT NULL CONSTRAINT DF_FileAsset_IsDeleted DEFAULT 0,
    AssetPurpose       VARCHAR(24)       NOT NULL
        CONSTRAINT DF_FileAsset_AssetPurpose DEFAULT ('EmployeeProfile'),
    CleanupClaimId     UNIQUEIDENTIFIER  NULL,
    CleanupClaimedUtc  DATETIME2(3)      NULL,
    ContentPurgedUtc   DATETIME2(3)      NULL,
    CleanupAttempts    INT               NOT NULL CONSTRAINT DF_FileAsset_CleanupAttempts DEFAULT(0),
    CONSTRAINT CK_FileAsset_AssetPurpose
        CHECK (AssetPurpose IN ('EmployeeProfile', 'Document'))
);
GO

-- Indexes
CREATE INDEX IX_FileAsset_Cleanup ON dbo.FileAsset(ContentPurgedUtc,CreatedUtc,Id) INCLUDE(CleanupAttempts,CleanupClaimedUtc,AssetPurpose,StorageKey);
GO

-- Source: Tables/029_State.sql
-- Scope  : Base
-- Module : State
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.State
(
    Id         INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_State PRIMARY KEY,
    CountryId  INT            NOT NULL CONSTRAINT FK_State_CountryId REFERENCES dbo.Country(Id),
    Code       NVARCHAR(30)   NOT NULL,
    Name       NVARCHAR(150)  NOT NULL,
    IsActive   BIT            NOT NULL CONSTRAINT DF_State_IsActive DEFAULT 1,
    CONSTRAINT UQ_State_CountryId_Code UNIQUE(CountryId,Code)
);
GO

-- Source: Tables/045_AppSections.sql
-- Scope  : Base
-- Module : AppSections
-- Final table definition. Source: 25 plus later schema changes.
CREATE TABLE dbo.AppSections
(
    SectionID        INT            NOT NULL CONSTRAINT PK_AppSections PRIMARY KEY,
    SectionName      NVARCHAR(128)  NOT NULL CONSTRAINT UQ_AppSections_SectionName UNIQUE,
    SectionTitle     NVARCHAR(200)  NOT NULL,
    SectionType      NVARCHAR(40)   NOT NULL,
    FormID           INT            NULL,
    GridID           INT            NULL CONSTRAINT FK_AppSections_AppGrids REFERENCES dbo.AppGrids(GridId),
    SortOrder        INT            NOT NULL,
    IsCollapsible    BIT            NOT NULL,
    DefaultExpanded  BIT            NOT NULL,
    IsVisible        BIT            NOT NULL CONSTRAINT DF_AppSections_IsVisible DEFAULT (1)
);
GO

-- Source: Tables/046_AppTabs.sql
-- Scope  : Base
-- Module : AppTabs
-- Final table definition. Source: 25 plus later schema changes.
CREATE TABLE dbo.AppTabs
(
    TabID      INT            NOT NULL CONSTRAINT PK_AppTabs PRIMARY KEY,
    TabName    NVARCHAR(128)  NOT NULL,
    TabTitle   NVARCHAR(200)  NOT NULL,
    TabType    NVARCHAR(40)   NOT NULL,
    SortOrder  INT            NOT NULL,
    FormID     INT            NULL,
    GridID     INT            NULL CONSTRAINT FK_AppTabs_AppGrids REFERENCES dbo.AppGrids(GridId),
    IsVisible  BIT            NOT NULL CONSTRAINT DF_AppTabs_IsVisible DEFAULT (1),
    IsActive   BIT            NOT NULL CONSTRAINT DF_AppTabs_IsActive DEFAULT (1)
);
GO

-- Source: Tables/047_City.sql
-- Scope  : Base
-- Module : City
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.City
(
    Id        INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_City PRIMARY KEY,
    StateId   INT            NOT NULL CONSTRAINT FK_City_StateId REFERENCES dbo.State(Id),
    Code      NVARCHAR(30)   NOT NULL,
    Name      NVARCHAR(150)  NOT NULL,
    IsActive  BIT            NOT NULL CONSTRAINT DF_City_IsActive DEFAULT 1,
    CONSTRAINT UQ_City_StateId_Code UNIQUE(StateId,Code)
);
GO

-- Source: Tables/048_Documents.sql
-- Scope  : Base
-- Module : Documents
-- Final table definition. Source: 33 plus later schema changes.
CREATE TABLE dbo.Documents
(
    DocumentId            INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Documents PRIMARY KEY,
    EntityTypeId          INT            NOT NULL CONSTRAINT FK_Documents_EntityTypes
        REFERENCES dbo.EntityTypes(entityTypeId),
    EntityId              NVARCHAR(64)   COLLATE Latin1_General_100_BIN2 NOT NULL,
    FileAssetId           INT            NOT NULL CONSTRAINT FK_Documents_FileAsset
        REFERENCES dbo.FileAsset(Id),
    Title                 NVARCHAR(200)  NOT NULL,
    DocumentTypeChoiceId  INT            NULL CONSTRAINT FK_Documents_AppChoices
        REFERENCES dbo.AppChoices(Id),
    CreatedUtc            DATETIME2(3)   NOT NULL CONSTRAINT DF_Documents_CreatedUtc DEFAULT SYSUTCDATETIME(),
    CreatedByUserId       INT            NOT NULL CONSTRAINT FK_Documents_CreatedBy REFERENCES dbo.Users(UserId),
    ModifiedUtc           DATETIME2(3)   NULL,
    ModifiedByUserId      INT            NULL CONSTRAINT FK_Documents_ModifiedBy REFERENCES dbo.Users(UserId),
    IsDeleted             BIT            NOT NULL CONSTRAINT DF_Documents_IsDeleted DEFAULT 0,
    RowVersion            ROWVERSION     NOT NULL,
    DeletedUtc            DATETIME2(3)   NULL,
    DeletedByUserId       INT            NULL REFERENCES dbo.Users(UserId),
    RestoreUntilUtc       DATETIME2(3)   NULL,
    CONSTRAINT CK_Documents_EntityId CHECK (LEN(LTRIM(RTRIM(EntityId))) > 0),
    CONSTRAINT CK_Documents_Title CHECK (LEN(LTRIM(RTRIM(Title))) > 0)
);
GO

-- Indexes
CREATE INDEX IX_Documents_Owner_List ON dbo.Documents(EntityTypeId, EntityId, IsDeleted, CreatedUtc DESC, DocumentId DESC);
GO

-- Source: Tables/050_DocumentFileVersions.sql
-- Scope  : Base
-- Module : DocumentFileVersions
-- Final table definition. Source: 51 plus later schema changes.
CREATE TABLE dbo.DocumentFileVersions
(
    Id               INT           IDENTITY NOT NULL PRIMARY KEY,
    DocumentId       INT           NOT NULL REFERENCES dbo.Documents(DocumentId),
    FileAssetId      INT           NOT NULL REFERENCES dbo.FileAsset(Id),
    VersionNo        INT           NOT NULL CHECK(VersionNo>0),
    CreatedUtc       DATETIME2(3)  NULL,
    CreatedByUserId  INT           NULL REFERENCES dbo.Users(UserId),
    IsBackfilled     BIT           NOT NULL DEFAULT(0),
    CONSTRAINT UQ_DocumentVersion UNIQUE(DocumentId,VersionNo)
);
GO

-- Source: Tables/051_Employee.sql
-- Scope  : Project
-- Module : Employee
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Employee
(
    EmployeeId                   INT                IDENTITY(1,1) NOT NULL CONSTRAINT PK_Employee PRIMARY KEY,
    UserId                       INT                NULL CONSTRAINT FK_Employee_UserId REFERENCES dbo.Users(UserId),
    EmployeeCode                 NVARCHAR(30)       NOT NULL CONSTRAINT UQ_Employee_EmployeeCode UNIQUE,
    FullName                     NVARCHAR(150)      NOT NULL,
    Description                  NVARCHAR(MAX)      NOT NULL,
    NotesHtml                    NVARCHAR(MAX)      NULL,
    Email                        NVARCHAR(254)      NOT NULL CONSTRAINT CK_Employee_Email_NotBlank CHECK(LEN(LTRIM(RTRIM(Email))) > 0),
    Phone                        NVARCHAR(30)       NULL,
    Website                      NVARCHAR(500)      NULL,
    IsActive                     BIT                NOT NULL CONSTRAINT DF_Employee_IsActive DEFAULT 1,
    ConsentStatus                BIT                NULL,
    Age                          INT                NULL,
    LargeReferenceNo             BIGINT             NULL,
    Quantity                     DECIMAL(18,3)      NOT NULL,
    SalaryAmount                 DECIMAL(19,4)      NOT NULL,
    SalaryCurrencyId             INT                NOT NULL CONSTRAINT FK_Employee_SalaryCurrencyId REFERENCES dbo.Currency(Id),
    GrowthPercent                DECIMAL(9,4)       NOT NULL,
    ApproximateMeasurement       FLOAT              NULL,
    BirthDate                    DATE               NULL,
    WorkStartTime                TIME(0)            NULL,
    MeetingLocalAt               DATETIME2(3)       NULL,
    MeetingTimeZoneId            INT                NULL CONSTRAINT FK_Employee_MeetingTimeZoneId REFERENCES dbo.TimeZoneCatalog(Id),
    CreatedUtc                   DATETIME2(3)       NOT NULL CONSTRAINT DF_Employee_CreatedUtc DEFAULT SYSUTCDATETIME(),
    RecordedAt                   DATETIMEOFFSET(3)  NULL,
    ExternalGuid                 UNIQUEIDENTIFIER   NULL,
    ExtraDataJson                NVARCHAR(MAX)      NULL,
    RowVersion                   ROWVERSION         NOT NULL,
    GenderChoiceId               INT                NULL CONSTRAINT FK_Employee_GenderChoiceId REFERENCES dbo.AppChoices(Id),
    StatusChoiceId               INT                NOT NULL CONSTRAINT FK_Employee_StatusChoiceId REFERENCES dbo.AppChoices(Id),
    EmploymentTypeChoiceId       INT                NULL CONSTRAINT FK_Employee_EmploymentTypeChoiceId REFERENCES dbo.AppChoices(Id),
    SourceChoiceId               INT                NULL CONSTRAINT FK_Employee_SourceChoiceId REFERENCES dbo.AppChoices(Id),
    CustomLabel                  NVARCHAR(100)      NULL,
    DepartmentId                 INT                NULL CONSTRAINT FK_Employee_DepartmentId REFERENCES dbo.Department(Id),
    ManagerEmployeeId            INT                NULL CONSTRAINT FK_Employee_ManagerEmployeeId REFERENCES dbo.Employee(EmployeeId),
    CountryId                    INT                NULL CONSTRAINT FK_Employee_CountryId REFERENCES dbo.Country(Id),
    StateId                      INT                NULL CONSTRAINT FK_Employee_StateId REFERENCES dbo.State(Id),
    CityId                       INT                NULL CONSTRAINT FK_Employee_CityId REFERENCES dbo.City(Id),
    PhotoFileId                  INT                NULL CONSTRAINT FK_Employee_PhotoFileId REFERENCES dbo.FileAsset(Id),
    ResumeFileId                 INT                NULL CONSTRAINT FK_Employee_ResumeFileId REFERENCES dbo.FileAsset(Id),
    CreatedByUserId              INT                NULL CONSTRAINT FK_Employee_CreatedByUserId REFERENCES dbo.Users(UserId),
    ModifiedByUserId             INT                NULL CONSTRAINT FK_Employee_ModifiedByUserId REFERENCES dbo.Users(UserId),
    ModifiedUtc                  DATETIME2(3)       NULL,
    RemoteWorkAllowed            BIT                NOT NULL CONSTRAINT DF_Employee_RemoteWork DEFAULT(0),
    PreferredContactMethodsJson  NVARCHAR(100)      NOT NULL CONSTRAINT DF_Employee_ContactMethods DEFAULT(N'[]'),
    CONSTRAINT CK_Employee_JSON CHECK (ExtraDataJson IS NULL OR ISJSON(ExtraDataJson)=1),
    CONSTRAINT CK_Employee_Age CHECK (Age >= 0),
    CONSTRAINT CK_Employee_Meeting CHECK ((MeetingLocalAt IS NULL AND MeetingTimeZoneId IS NULL) OR (MeetingLocalAt IS NOT NULL AND MeetingTimeZoneId IS NOT NULL)),
    CONSTRAINT CK_Employee_ContactMethods CHECK(ISJSON(PreferredContactMethodsJson)=1 AND LEFT(LTRIM(PreferredContactMethodsJson),1)=N'[')
);
GO

-- Indexes
CREATE UNIQUE INDEX UX_Employee_UserId ON dbo.Employee(UserId) WHERE UserId IS NOT NULL;
GO
CREATE INDEX IX_Employee_FullName ON dbo.Employee(FullName);
GO

CREATE INDEX IX_Employee_ManagerEmployeeId ON dbo.Employee(ManagerEmployeeId);
GO

CREATE INDEX IX_Employee_DepartmentId ON dbo.Employee(DepartmentId);
GO

CREATE INDEX IX_Employee_StateId ON dbo.Employee(StateId);
GO

CREATE INDEX IX_Employee_CityId ON dbo.Employee(CityId);
GO

-- Source: Tables/Addresses.sql
-- Scope  : Base
-- Module : Addresses
-- Final table definition. Source: 09 plus later schema changes.
CREATE TABLE dbo.Addresses
(
    addressId        INT             NOT NULL CONSTRAINT PK_Addresses PRIMARY KEY
        CONSTRAINT DF_Addresses_AddressId DEFAULT (NEXT VALUE FOR dbo.AddressIdSequence),
    entityTypeId     INT             NOT NULL CONSTRAINT FK_Addresses_EntityTypes REFERENCES dbo.EntityTypes(entityTypeId),
    entityId         NVARCHAR(64)    COLLATE Latin1_General_100_BIN2 NOT NULL,
    addressType      NVARCHAR(60)    NOT NULL CONSTRAINT CK_Addresses_Type CHECK (addressType IN (N'Mailing', N'Business', N'Home', N'Other')),
    completeAddress  NVARCHAR(2000)  NOT NULL,
    map              BIT             NOT NULL,
    isDeleted        BIT             NOT NULL CONSTRAINT DF_Addresses_IsDeleted DEFAULT 0
);
GO

-- Indexes
CREATE INDEX IX_Addresses_Owner ON dbo.Addresses (entityTypeId, entityId, isDeleted);
GO

-- Source: Tables/AppChoiceTranslations.sql
-- Scope  : Base
-- Module : AppChoiceTranslations
-- Final table definition. Source: 24 plus later schema changes.
CREATE TABLE dbo.AppChoiceTranslations
(
    Id            INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppChoiceTranslations PRIMARY KEY,
    AppChoiceId   INT            NOT NULL CONSTRAINT FK_AppChoiceTranslations_AppChoices
        REFERENCES dbo.AppChoices(Id),
    LanguageCode  NVARCHAR(35)   NOT NULL,
    DisplayLabel  NVARCHAR(200)  NOT NULL,
    CONSTRAINT UQ_AppChoiceTranslations_ChoiceLanguage UNIQUE (AppChoiceId, LanguageCode)
);
GO

-- Source: Tables/AppColumnProperties.sql
-- Scope  : Base
-- Module : AppColumnProperties
-- Final table definition. Source: 55 plus later schema changes.
CREATE TABLE dbo.AppColumnProperties
(
    TableId                 INT             NOT NULL,
    ColumnId                INT             NOT NULL,
    ValueAdapterKey         VARCHAR(60)     NULL,
    Placeholder             NVARCHAR(200)   NULL,
    PlaceholderKey          NVARCHAR(128)   NULL,
    HelpText                NVARCHAR(500)   NULL,
    HelpTextKey             NVARCHAR(128)   NULL,
    [Min]                   DECIMAL(38,10)  NULL,
    [Max]                   DECIMAL(38,10)  NULL,
    [Step]                  DECIMAL(38,10)  NULL,
    IsDisabled              BIT             NULL,
    Clearable               BIT             NULL,
    Searchable              BIT             NULL,
    Creatable               BIT             NULL,
    OptionLoadingMode       VARCHAR(10)     NULL,
    OptionSearchMode        VARCHAR(10)     NULL,
    OptionColumnsJson       NVARCHAR(max)   NULL,
    OptionDependsOnJson     NVARCHAR(max)   NULL,
    OptionsJson             NVARCHAR(max)   NULL,
    FormatJson              NVARCHAR(max)   NULL,
    ControlSettingsJson     NVARCHAR(max)   NULL,
    ValidationSettingsJson  NVARCHAR(max)   NULL,
    CONSTRAINT PK_AppColumnProperties PRIMARY KEY(TableId,ColumnId),
    CONSTRAINT FK_AppColumnProperties_AppColumns FOREIGN KEY(TableId,ColumnId) REFERENCES dbo.AppColumns(TableId,ColumnId),
    CONSTRAINT CK_AppColumnProperties_Limits CHECK(([Min] IS NULL OR [Max] IS NULL OR [Min]<=[Max]) AND ([Step] IS NULL OR [Step]>0)),
    CONSTRAINT CK_AppColumnProperties_Loading CHECK(OptionLoadingMode IS NULL OR OptionLoadingMode IN('eager','lazy')),
    CONSTRAINT CK_AppColumnProperties_Search CHECK(OptionSearchMode IS NULL OR OptionSearchMode IN('local','server')),
    CONSTRAINT CK_AppColumnProperties_OptionColumns CHECK(OptionColumnsJson IS NULL OR (ISJSON(OptionColumnsJson)=1 AND LEFT(LTRIM(OptionColumnsJson),1)=N'[')),
    CONSTRAINT CK_AppColumnProperties_DependsOn CHECK(OptionDependsOnJson IS NULL OR (ISJSON(OptionDependsOnJson)=1 AND LEFT(LTRIM(OptionDependsOnJson),1)=N'{')),
    CONSTRAINT CK_AppColumnProperties_Options CHECK(OptionsJson IS NULL OR (ISJSON(OptionsJson)=1 AND LEFT(LTRIM(OptionsJson),1)=N'[')),
    CONSTRAINT CK_AppColumnProperties_Format CHECK(FormatJson IS NULL OR (ISJSON(FormatJson)=1 AND LEFT(LTRIM(FormatJson),1)=N'{')),
    CONSTRAINT CK_AppColumnProperties_Control CHECK(ControlSettingsJson IS NULL OR (ISJSON(ControlSettingsJson)=1 AND LEFT(LTRIM(ControlSettingsJson),1)=N'{')),
    CONSTRAINT CK_AppColumnProperties_Validation CHECK(ValidationSettingsJson IS NULL OR (ISJSON(ValidationSettingsJson)=1 AND LEFT(LTRIM(ValidationSettingsJson),1)=N'{'))
);
GO

-- Source: Tables/AppGridColumns.sql
-- Scope  : Base
-- Module : AppGridColumns
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppGridColumns
(
    GridId           INT            NOT NULL REFERENCES dbo.AppGrids(GridId),
    ColumnId         INT            NOT NULL REFERENCES dbo.AppColumns(ColumnId),
    ColumnHeader     NVARCHAR(150)  NOT NULL,
    ColumnOrder      INT            NOT NULL,
    IsHidden         BIT            NOT NULL DEFAULT 0,
    IsLink           BIT            NOT NULL DEFAULT 0,
    DisplayType      NVARCHAR(32)   NOT NULL DEFAULT N'text',
    RendererKey      NVARCHAR(60)   NULL,
    ColumnWidth      INT            NULL,
    MinWidth         INT            NULL,
    Align            NVARCHAR(10)   NULL,
    HeaderAlignment  NVARCHAR(10)   NULL,
    Searchable       BIT            NOT NULL DEFAULT 1,
    OptionsJson      NVARCHAR(max)  NULL,
    Pinned           NVARCHAR(10)   NULL,
    ValueKind        NVARCHAR(24)   NULL,
    FormatJson       NVARCHAR(max)  NULL,
    CONSTRAINT CK_AppGridColumns_Format CHECK(FormatJson IS NULL OR ISJSON(FormatJson)=1),
    CONSTRAINT PK_AppGridColumns PRIMARY KEY(GridId,ColumnId),
    CONSTRAINT CK_AppGridColumns_Options CHECK(OptionsJson IS NULL OR ISJSON(OptionsJson)=1),
    CONSTRAINT CK_AppGridColumns_Align CHECK(Align IS NULL OR Align IN('left','center','right'))
);
GO

-- Source: Tables/AppGridSources.sql
-- Scope  : Base
-- Module : AppGridSources
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppGridSources
(
    SourceId        INT  NOT NULL PRIMARY KEY,
    GridId          INT  NOT NULL REFERENCES dbo.AppGrids(GridId),
    TableId         INT  NOT NULL REFERENCES dbo.[AppTables](TableId),
    ParentSourceId  INT  NULL,
    RelationId      INT  NULL
);
GO

-- Source: Tables/AppGridUserPreferences.sql
-- Scope  : Base
-- Module : AppGridUserPreferences
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppGridUserPreferences
(
    GridId               INT            NOT NULL REFERENCES dbo.AppGrids(GridId),
    UserId               INT            NOT NULL REFERENCES dbo.Users(UserId),
    PreferenceJson       NVARCHAR(max)  NOT NULL CHECK(ISJSON(PreferenceJson)=1),
    SchemaVersionAtSave  INT            NOT NULL CHECK(SchemaVersionAtSave>0),
    UpdatedUtc           DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    RowVersion           ROWVERSION     NOT NULL,
    CONSTRAINT PK_AppGridUserPreferences PRIMARY KEY(GridId,UserId)
);
GO

-- Source: Tables/AppLayoutMappings.sql
-- Scope  : Base
-- Module : AppLayoutMappings
-- Final table definition. Source: 25 plus later schema changes.
CREATE TABLE dbo.AppLayoutMappings
(
    LayoutID        INT          NOT NULL CONSTRAINT PK_AppLayoutMappings PRIMARY KEY,
    LayoutType      VARCHAR(30)  NOT NULL,
    ParentLayoutID  INT          NULL CONSTRAINT FK_AppLayoutMappings_Parent REFERENCES dbo.AppLayoutMappings(LayoutID),
    PageID          INT          NULL CONSTRAINT FK_AppLayoutMappings_AppPages REFERENCES dbo.AppPages(PageID),
    TabID           INT          NULL CONSTRAINT FK_AppLayoutMappings_AppTabs REFERENCES dbo.AppTabs(TabID),
    SectionID       INT          NULL CONSTRAINT FK_AppLayoutMappings_AppSections REFERENCES dbo.AppSections(SectionID),
    ColumnID        INT          NULL CONSTRAINT FK_AppLayoutMappings_AppColumns REFERENCES dbo.AppColumns(ColumnId),
    PositionIndex   INT          NULL,
    RowNo           INT          NULL,
    ColumnNo        INT          NULL,
    RowSpan         INT          NULL,
    ColSpan         INT          NULL,
    CONSTRAINT CK_AppLayoutMappings_Identity CHECK (
        (LayoutType = 'Page' AND PageID IS NOT NULL AND TabID IS NULL
        AND SectionID IS NULL AND ColumnID IS NULL AND ParentLayoutID IS NULL)
        OR (LayoutType = 'Tab' AND PageID IS NULL AND TabID IS NOT NULL
        AND SectionID IS NULL AND ColumnID IS NULL AND ParentLayoutID IS NOT NULL)
        OR (LayoutType = 'Row' AND PageID IS NULL AND TabID IS NULL
        AND SectionID IS NULL AND ColumnID IS NULL AND ParentLayoutID IS NOT NULL)
        OR (LayoutType = 'Section' AND PageID IS NULL AND TabID IS NULL
        AND SectionID IS NOT NULL AND ColumnID IS NULL AND ParentLayoutID IS NOT NULL)
        OR (LayoutType = 'Control' AND PageID IS NULL AND TabID IS NULL
        AND SectionID IS NULL AND ColumnID IS NOT NULL AND ParentLayoutID IS NOT NULL)
        ),
    CONSTRAINT CK_AppLayoutMappings_Position CHECK (
        (ParentLayoutID IS NULL OR ParentLayoutID <> LayoutID)
        AND (PositionIndex IS NULL OR PositionIndex >= 0)
        AND (RowNo IS NULL OR RowNo >= 1)
        AND (ColumnNo IS NULL OR ColumnNo BETWEEN 1 AND 12)
        AND (RowSpan IS NULL OR RowSpan >= 1)
        AND (ColSpan IS NULL OR ColSpan BETWEEN 1 AND 12)
        AND (ColumnNo IS NULL OR ColSpan IS NULL OR ColumnNo + ColSpan <= 13)
        )
);
GO

-- Indexes
CREATE INDEX IX_AppLayoutMappings_Parent_Order
            ON dbo.AppLayoutMappings(ParentLayoutID, PositionIndex, LayoutID);
GO

-- Source: Tables/AppNotificationDrafts.sql
-- Scope  : Base
-- Module : AppNotificationDrafts
CREATE TABLE dbo.AppNotificationDrafts
(
    UserId INT NOT NULL REFERENCES dbo.Users(UserId),
    Content NVARCHAR(MAX) NOT NULL,
    Revision UNIQUEIDENTIFIER NOT NULL,
    UpdatedUtc DATETIME2(3) NOT NULL CONSTRAINT DF_AppNotificationDrafts_Updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_AppNotificationDrafts PRIMARY KEY (UserId, Revision),
    CONSTRAINT CK_AppNotificationDrafts_Content CHECK (ISJSON(Content)=1 AND DATALENGTH(Content)<=32768)
);
GO

CREATE INDEX IX_AppNotificationDrafts_OwnerUpdated ON dbo.AppNotificationDrafts(UserId, UpdatedUtc DESC, Revision);
GO

-- Source: Tables/AppNotificationHistory.sql
-- Scope  : Base
-- Module : AppNotificationHistory
-- Final table definition. Source: 38 plus later schema changes.
CREATE TABLE dbo.AppNotificationHistory
(
    NotificationId   BIGINT            NOT NULL,
    UserId           INT               NOT NULL,
    ActionName       VARCHAR(24)       NOT NULL,
    OccurredUtc      DATETIME2(3)      NOT NULL,
    HistoryId        BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotificationHistory PRIMARY KEY,
    OperationId      UNIQUEIDENTIFIER  NOT NULL CONSTRAINT DF_AppNotificationHistory_Operation DEFAULT NEWID(),
    PostponeMinutes  TINYINT           NULL,
    Note             NVARCHAR(240)     NULL,
    ActorUserId      INT               NULL,
    CONSTRAINT FK_AppNotificationHistory_Recipient FOREIGN KEY (NotificationId, UserId)
        REFERENCES dbo.AppNotificationRecipients(NotificationId, UserId),
    CONSTRAINT CK_AppNotificationHistory_ValidAction CHECK
        (ActionName IN ('Read','Seen','Click','Acknowledge','Close','Postpone','Activate','Wake','Expire','Release','Reminder','Withdraw')
        AND (PostponeMinutes IS NULL OR (ActionName='Postpone' AND PostponeMinutes IN (15,60)))
        AND (Note IS NULL OR (ActionName IN ('Acknowledge','Close','Release','Withdraw') AND LEN(Note)>0)))
);
GO

-- Indexes
CREATE UNIQUE INDEX UX_AppNotificationHistory_Operation ON dbo.AppNotificationHistory(NotificationId,UserId,OperationId);
GO

CREATE INDEX IX_AppNotificationHistory_Recipient ON dbo.AppNotificationHistory(UserId,NotificationId,HistoryId);
GO

-- Source: Tables/AppNotificationOperations.sql
-- Scope  : Base
-- Module : AppNotificationOperations
-- Final table definition. Source: 41 plus later schema changes.
CREATE TABLE dbo.AppNotificationOperations
(
    OperationId   BIGINT        IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotificationOperations PRIMARY KEY,
    ActionName    VARCHAR(16)   NOT NULL CONSTRAINT CK_AppNotificationOperations_Action CHECK (ActionName IN ('Publish','Replay','Purge')),
    OperatorName  NVARCHAR(80)  NOT NULL,
    ReferenceId   BIGINT        NULL,
    OccurredUtc   DATETIME2(3)  NOT NULL CONSTRAINT DF_AppNotificationOperations_Occurred DEFAULT SYSUTCDATETIME()
);
GO

-- Indexes
CREATE INDEX IX_AppNotificationOperations_Reference ON dbo.AppNotificationOperations(ActionName,ReferenceId);
GO

CREATE INDEX IX_AppNotificationOperations_Occurred ON dbo.AppNotificationOperations(OccurredUtc,OperationId);
GO

-- Source: Tables/AppNotificationOutbox.sql
-- Scope  : Base
-- Module : AppNotificationOutbox
-- Final table definition. Source: 38 plus later schema changes.
CREATE TABLE dbo.AppNotificationOutbox
(
    WorkId                 BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotificationOutbox PRIMARY KEY,
    EventId                UNIQUEIDENTIFIER  NOT NULL CONSTRAINT UQ_AppNotificationOutbox_Event UNIQUE,
    EventType              VARCHAR(48)       NOT NULL,
    UserId                 INT               NOT NULL REFERENCES dbo.Users(UserId),
    OccurredUtc            DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotificationOutbox_Occurred DEFAULT SYSUTCDATETIME(),
    DueUtc                 DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotificationOutbox_Due DEFAULT SYSUTCDATETIME(),
    Status                 VARCHAR(12)       NOT NULL CONSTRAINT DF_AppNotificationOutbox_Status DEFAULT 'Pending',
    Attempts               INT               NOT NULL CONSTRAINT DF_AppNotificationOutbox_Attempts DEFAULT 0,
    LeaseId                UNIQUEIDENTIFIER  NULL,
    LeaseUntilUtc          DATETIME2(3)      NULL,
    CompletedUtc           DATETIME2(3)      NULL,
    EnqueuedUtc            DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotificationOutbox_Enqueued DEFAULT SYSUTCDATETIME(),
    NotificationId         BIGINT            NULL,
    SubscriptionId         BIGINT            NULL,
    RetiredNotificationId  BIGINT            NULL,
    RetiredSubscriptionId  BIGINT            NULL,
    ReminderHistoryId      BIGINT            NULL,
    CONSTRAINT CK_AppNotificationOutbox_Reminder CHECK (ReminderHistoryId IS NULL OR (EventType='BrowserPush' AND ReminderHistoryId>0)),
    CONSTRAINT CK_AppNotificationOutbox_Lease CHECK (
        (Status = 'Processing' AND LeaseId IS NOT NULL AND LeaseUntilUtc IS NOT NULL)
        OR (Status <> 'Processing' AND LeaseId IS NULL AND LeaseUntilUtc IS NULL)),
    CONSTRAINT CK_AppNotificationOutbox_Type CHECK (EventType IN ('InboxChanged','UserPreferencesChanged','BrowserPush')),
    CONSTRAINT CK_AppNotificationOutbox_Status CHECK (Status IN ('Pending','Processing','Sent','Failed','Cancelled')),
    CONSTRAINT FK_AppNotificationOutbox_Recipient FOREIGN KEY(NotificationId,UserId)
        REFERENCES dbo.AppNotificationRecipients(NotificationId,UserId),
    CONSTRAINT FK_AppNotificationOutbox_Subscription FOREIGN KEY(SubscriptionId)
        REFERENCES dbo.AppNotificationPushSubscriptions(SubscriptionId),
    CONSTRAINT CK_AppNotificationOutbox_Channel CHECK (
        (EventType='BrowserPush'
        AND (NotificationId IS NOT NULL OR RetiredNotificationId IS NOT NULL)
        AND (SubscriptionId IS NOT NULL OR RetiredSubscriptionId IS NOT NULL)
        AND ((NotificationId IS NOT NULL AND SubscriptionId IS NOT NULL) OR Status IN ('Sent','Cancelled','Failed')))
        OR (EventType<>'BrowserPush' AND NotificationId IS NULL AND SubscriptionId IS NULL
        AND RetiredNotificationId IS NULL AND RetiredSubscriptionId IS NULL))
);
GO

-- Indexes
CREATE INDEX IX_AppNotificationOutbox_Due ON dbo.AppNotificationOutbox(Status, DueUtc, WorkId) INCLUDE (LeaseUntilUtc, Attempts);
GO

CREATE UNIQUE INDEX UX_AppNotificationOutbox_Subscription ON dbo.AppNotificationOutbox(NotificationId,SubscriptionId,ReminderHistoryId)
        WHERE NotificationId IS NOT NULL AND SubscriptionId IS NOT NULL;
GO

-- Source: Tables/AppNotificationPolicyVersions.sql
-- Scope  : Base
-- Module : AppNotificationPolicyVersions
-- Final table definition. Source: 42 plus later schema changes.
CREATE TABLE dbo.AppNotificationPolicyVersions
(
    PolicyVersion  VARCHAR(24)   NOT NULL PRIMARY KEY,
    Fingerprint    BINARY(32)    NOT NULL,
    RegisteredUtc  DATETIME2(3)  NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

-- Source: Tables/AppNotificationSignals.sql
-- Scope  : Base
-- Module : AppNotificationSignals
-- Final table definition. Source: 39 plus later schema changes.
CREATE TABLE dbo.AppNotificationSignals
(
    UserId               INT               NOT NULL CONSTRAINT PK_AppNotificationSignals PRIMARY KEY REFERENCES dbo.Users(UserId),
    InboxRevision        UNIQUEIDENTIFIER  NULL,
    PreferencesRevision  UNIQUEIDENTIFIER  NULL
);
GO

-- Source: Tables/AppNotificationWorkspacePolicies.sql
-- Scope  : Base
-- Module : AppNotificationWorkspacePolicies
CREATE TABLE dbo.AppNotificationWorkspacePolicies
(
    PolicyVersion VARCHAR(24) NOT NULL CONSTRAINT PK_AppNotificationWorkspacePolicies PRIMARY KEY,
    Severity VARCHAR(16) NOT NULL,
    LockMode VARCHAR(24) NOT NULL,
    Priority INT NOT NULL,
    MaxPostpones TINYINT NOT NULL,
    Allow15 BIT NOT NULL,
    Allow60 BIT NOT NULL,
    IsCurrent BIT NOT NULL,
    ActorUserId INT NULL,
    CreatedUtc DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_AppNotificationWorkspacePolicies_Rule CHECK (
        (Severity IN ('CriticalL1','CriticalL2') AND LockMode IN ('ModuleWriteLock','ApplicationWriteLock')
          AND Priority BETWEEN 1 AND 99 AND MaxPostpones<=10 AND
          ((MaxPostpones=0 AND Allow15=0 AND Allow60=0) OR (MaxPostpones>0 AND (Allow15=1 OR Allow60=1))))
        OR (Severity='CriticalL3' AND LockMode='ApplicationFullLock' AND Priority=100 AND MaxPostpones=0 AND Allow15=0 AND Allow60=0))
);
GO
CREATE UNIQUE INDEX UX_AppNotificationWorkspacePolicies_Current ON dbo.AppNotificationWorkspacePolicies(Severity) WHERE IsCurrent=1;
GO

-- Source: Tables/AppPreferenceDefaultSignal.sql
-- Scope  : Base
-- Module : AppPreferenceDefaultSignal
-- Final table definition. Source: 42 plus later schema changes.
CREATE TABLE dbo.AppPreferenceDefaultSignal
(
    Id        TINYINT           NOT NULL PRIMARY KEY CHECK(Id=1),
    Revision  UNIQUEIDENTIFIER  NOT NULL
);
GO

-- Source: Tables/AppUserPreferences.sql
-- Scope  : Base
-- Module : AppUserPreferences
-- Final table definition. Source: 31 plus later schema changes.
CREATE TABLE dbo.AppUserPreferences
(
    UserId      INT            NOT NULL REFERENCES dbo.Users(UserId),
    SettingKey  VARCHAR(64)    NOT NULL REFERENCES dbo.AppSettings(SettingKey),
    ValueJson   NVARCHAR(400)  NOT NULL CHECK(dbo.fn_IsSingleJsonValue(ValueJson)=1),
    UpdatedUtc  DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    RowVersion  ROWVERSION     NOT NULL,
    CONSTRAINT PK_AppUserPreferences PRIMARY KEY (UserId, SettingKey)
);
GO

-- Source: Tables/ApplicationLogs.sql
-- Scope  : Base
-- Module : ApplicationLogs
-- Final table definition. Source: 36 plus later schema changes.
CREATE TABLE dbo.ApplicationLogs
(
    ApplicationLogId  BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_ApplicationLogs PRIMARY KEY,
    EventId           UNIQUEIDENTIFIER  NOT NULL,
    CreatedUtc        DATETIME2(3)      NOT NULL,
    Application       NVARCHAR(128)     NOT NULL,
    EventKind         VARCHAR(32)       NOT NULL,
    LogType           VARCHAR(20)       NOT NULL,
    Severity          VARCHAR(20)       NOT NULL,
    Source            NVARCHAR(256)     NOT NULL,
    RequestId         NVARCHAR(128)     NULL,
    UserId            INT               NULL,
    Module            NVARCHAR(128)     NULL,
    Message           NVARCHAR(4000)    NULL,
    Exception         NVARCHAR(MAX)     NULL,
    OtherInfo         NVARCHAR(MAX)     NULL,
    DurationMs        FLOAT             NULL,
    Outcome           VARCHAR(20)       NULL,
    HttpMethod        VARCHAR(16)       NULL,
    Route             NVARCHAR(256)     NULL,
    StatusCode        INT               NULL
);
GO

-- Indexes
CREATE INDEX IX_ApplicationLogs_CreatedUtc ON dbo.ApplicationLogs(CreatedUtc);
GO

CREATE INDEX IX_ApplicationLogs_RequestId ON dbo.ApplicationLogs(RequestId,CreatedUtc);
GO

-- Source: Tables/DocumentOperations.sql
-- Scope  : Base
-- Module : DocumentOperations
-- Final table definition. Source: 51 plus later schema changes.
CREATE TABLE dbo.DocumentOperations
(
    Id            INT               IDENTITY NOT NULL PRIMARY KEY,
    UserId        INT               NOT NULL REFERENCES dbo.Users(UserId),
    OperationId   UNIQUEIDENTIFIER  NOT NULL,
    DocumentId    INT               NOT NULL REFERENCES dbo.Documents(DocumentId),
    Action        NVARCHAR(30)      NOT NULL,
    VersionId     INT               NULL REFERENCES dbo.DocumentFileVersions(Id),
    ContentHash   BINARY(32)        NULL,
    EntityTypeId  INT               NULL,
    EntityId      NVARCHAR(64)      NULL,
    CreatedUtc    DATETIME2(3)      NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_DocumentOperation UNIQUE(UserId,OperationId)
);
GO

-- Source: Tables/Notes.sql
-- Scope  : Base
-- Module : Notes
-- Final table definition. Source: 33 plus later schema changes.
CREATE TABLE dbo.Notes
(
    NoteId            INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Notes PRIMARY KEY,
    EntityTypeId      INT            NOT NULL CONSTRAINT FK_Notes_EntityTypes
        REFERENCES dbo.EntityTypes(entityTypeId),
    EntityId          NVARCHAR(64)   COLLATE Latin1_General_100_BIN2 NOT NULL,
    Subject           NVARCHAR(200)  NOT NULL,
    NoteHtml          NVARCHAR(MAX)  NOT NULL,
    CreatedUtc        DATETIME2(3)   NOT NULL CONSTRAINT DF_Notes_CreatedUtc DEFAULT SYSUTCDATETIME(),
    CreatedByUserId   INT            NOT NULL CONSTRAINT FK_Notes_CreatedBy REFERENCES dbo.Users(UserId),
    ModifiedUtc       DATETIME2(3)   NULL,
    ModifiedByUserId  INT            NULL CONSTRAINT FK_Notes_ModifiedBy REFERENCES dbo.Users(UserId),
    IsDeleted         BIT            NOT NULL CONSTRAINT DF_Notes_IsDeleted DEFAULT 0,
    RowVersion        ROWVERSION     NOT NULL,
    CONSTRAINT CK_Notes_EntityId CHECK (LEN(LTRIM(RTRIM(EntityId))) > 0),
    CONSTRAINT CK_Notes_Subject CHECK (LEN(LTRIM(RTRIM(Subject))) > 0)
);
GO

-- Indexes
CREATE INDEX IX_Notes_Owner_List ON dbo.Notes(EntityTypeId, EntityId, IsDeleted, CreatedUtc DESC, NoteId DESC);
GO

-- Source: Tables/Phones.sql
-- Scope  : Project
-- Module : Phones
-- Final table definition. Source: 09 plus later schema changes.
CREATE TABLE dbo.Phones
(
    phoneId     INT            NOT NULL CONSTRAINT PK_Phones PRIMARY KEY
        CONSTRAINT DF_Phones_PhoneId DEFAULT (NEXT VALUE FOR dbo.PhoneIdSequence),
    employeeId  INT            NOT NULL CONSTRAINT FK_Phones_Employee REFERENCES dbo.Employee(EmployeeId),
    phoneType   NVARCHAR(60)   NOT NULL,
    dial        BIT            NOT NULL,
    fullPhone   NVARCHAR(60)   NOT NULL,
    remarks     NVARCHAR(500)  NOT NULL,
    isDeleted   BIT            NOT NULL CONSTRAINT DF_Phones_IsDeleted DEFAULT 0
);
GO

-- Indexes
CREATE INDEX IX_Phones_Employee ON dbo.Phones (employeeId, isDeleted);
GO

-- Source: Tables/ProfileFileVersions.sql
-- Scope  : Project
-- Module : ProfileFileVersions
-- Final table definition. Source: 51 plus later schema changes.
CREATE TABLE dbo.ProfileFileVersions
(
    Id               INT           IDENTITY NOT NULL PRIMARY KEY,
    EmployeeId       INT           NOT NULL REFERENCES dbo.Employee(EmployeeId),
    Kind             VARCHAR(10)   NOT NULL CHECK(Kind IN('photo','resume')),
    FileAssetId      INT           NOT NULL REFERENCES dbo.FileAsset(Id),
    VersionNo        INT           NOT NULL CHECK(VersionNo>0),
    CreatedUtc       DATETIME2(3)  NULL,
    CreatedByUserId  INT           NULL REFERENCES dbo.Users(UserId),
    IsBackfilled     BIT           NOT NULL DEFAULT(0),
    CONSTRAINT UQ_ProfileVersion UNIQUE(EmployeeId,Kind,VersionNo)
);
GO

-- Source: Tables/Skill.sql
-- Scope  : Project
-- Module : Skill
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Skill
(
    Id                    INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Skill PRIMARY KEY,
    Code                  NVARCHAR(30)   NOT NULL CONSTRAINT UQ_Skill_Code UNIQUE,
    Name                  NVARCHAR(150)  NOT NULL,
    IsActive              BIT            NOT NULL CONSTRAINT DF_Skill_IsActive DEFAULT 1,
    ApplicationAreasJson  NVARCHAR(200)  NOT NULL CONSTRAINT DF_Skill_ApplicationAreas DEFAULT(N'[]'),
    CONSTRAINT CK_Skill_ApplicationAreas CHECK(ISJSON(ApplicationAreasJson)=1 AND LEFT(LTRIM(ApplicationAreasJson),1)=N'[')
);
GO

-- Source: Tables/ToolbarActions.sql
-- Scope  : Base
-- Module : ToolbarActions
-- Final table definition. Source: 18 plus later schema changes.
CREATE TABLE dbo.ToolbarActions
(
    ToolbarActionId  INT            IDENTITY(1,1) NOT NULL,
    ChildTabId       INT            NOT NULL,
    SectionId        NVARCHAR(100)  NOT NULL,
    ActionId         INT            NOT NULL,
    ActionOrder      INT            NOT NULL,
    IsVisible        BIT            NOT NULL CONSTRAINT DF_ToolbarActions_IsVisible DEFAULT (1),
    CONSTRAINT PK_ToolbarActions PRIMARY KEY (ToolbarActionId),
    CONSTRAINT UQ_ToolbarActions_Action UNIQUE (ChildTabId,SectionId,ActionId),
    CONSTRAINT UQ_ToolbarActions_Order UNIQUE (ChildTabId,SectionId,ActionOrder)
);
GO

-- Source: Tables/UserAccountActivations.sql
-- Scope  : Base
-- Module : UserAccountActivations
-- Final table definition. Source: 29 plus later schema changes.
CREATE TABLE dbo.UserAccountActivations
(
    ActivationId    BIGINT         IDENTITY PRIMARY KEY,
    UserId          INT            NOT NULL REFERENCES dbo.Users(UserId),
    RecipientEmail  NVARCHAR(254)  NOT NULL,
    TokenHash       BINARY(32)     NOT NULL UNIQUE,
    CreatedUtc      DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    ExpiresUtc      DATETIME2(3)   NOT NULL,
    ConsumedUtc     DATETIME2(3)   NULL,
    RevokedUtc      DATETIME2(3)   NULL,
    DeliveryStatus  TINYINT        NOT NULL DEFAULT 0 CHECK(DeliveryStatus IN (0,1,2))
);
GO

-- Indexes
CREATE INDEX IX_UserAccountActivations_UserId ON dbo.UserAccountActivations(UserId);
GO

-- Source: Tables/UserAccountActivity.sql
-- Scope  : Base
-- Module : UserAccountActivity
-- Final table definition. Source: 47 plus later schema changes.
CREATE TABLE dbo.UserAccountActivity
(
    Id               INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_UserAccountActivity PRIMARY KEY,
    TargetUserId     INT            NOT NULL REFERENCES dbo.Users(UserId),
    ActorUserId      INT            NULL REFERENCES dbo.Users(UserId),
    Action           NVARCHAR(60)   NOT NULL,
    Result           NVARCHAR(30)   NOT NULL,
    CreatedUtc       DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    RelatedRoleId    INT            NULL,
    RelatedRoleCode  NVARCHAR(30)   NULL,
    RelatedRoleName  NVARCHAR(150)  NULL,
    CorrelationId    NVARCHAR(128)  NULL
);
GO

-- Indexes
CREATE INDEX IX_UserAccountActivity_Target ON dbo.UserAccountActivity(TargetUserId,CreatedUtc DESC,Id DESC);
GO

-- Source: Tables/UserLanguagePreferences.sql
-- Scope  : Base
-- Module : UserLanguagePreferences
-- Final table definition. Source: 24 plus later schema changes.
CREATE TABLE dbo.UserLanguagePreferences
(
    UserId        INT           NOT NULL CONSTRAINT PK_UserLanguagePreferences PRIMARY KEY
        CONSTRAINT FK_UserLanguagePreferences_Users REFERENCES dbo.Users(UserId),
    LanguageCode  NVARCHAR(35)  NOT NULL
);
GO

-- Source: Tables/UserPasswordResets.sql
-- Scope  : Base
-- Module : UserPasswordResets
-- Final table definition. Source: 47 plus later schema changes.
CREATE TABLE dbo.UserPasswordResets
(
    Id              INT            IDENTITY(1,1) NOT NULL PRIMARY KEY,
    UserId          INT            NOT NULL REFERENCES dbo.Users(UserId),
    RecipientEmail  NVARCHAR(254)  NOT NULL,
    TokenHash       BINARY(32)     NOT NULL UNIQUE,
    CreatedUtc      DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    ExpiresUtc      DATETIME2(3)   NOT NULL,
    ConsumedUtc     DATETIME2(3)   NULL,
    RevokedUtc      DATETIME2(3)   NULL,
    DeliveryStatus  TINYINT        NOT NULL DEFAULT(0) CHECK(DeliveryStatus IN(0,1,2))
);
GO

-- Source: Tables/UserRecoveryRequests.sql
-- Scope  : Base
-- Module : UserRecoveryRequests
-- Final table definition. Source: 50 plus later schema changes.
CREATE TABLE dbo.UserRecoveryRequests
(
    Id             INT           IDENTITY NOT NULL PRIMARY KEY,
    UserId         INT           NOT NULL REFERENCES dbo.Users(UserId),
    CreatedUtc     DATETIME2(3)  NOT NULL DEFAULT SYSUTCDATETIME(),
    LeaseUntilUtc  DATETIME2(3)  NULL,
    Attempts       INT           NOT NULL DEFAULT(0),
    CompletedUtc   DATETIME2(3)  NULL,
    Delivered      BIT           NOT NULL DEFAULT(0),
    CONSTRAINT CK_Recovery_Attempts CHECK(Attempts BETWEEN 0 AND 3)
);
GO

-- Indexes
CREATE INDEX IX_Recovery_Queue ON dbo.UserRecoveryRequests(CompletedUtc,Attempts,LeaseUntilUtc,Id) INCLUDE(UserId,CreatedUtc);
GO

-- Source: Tables/UserRoles.sql
-- Scope  : Base
-- Module : UserRoles
-- Final table definition. Source: 48 plus later schema changes.
CREATE TABLE dbo.UserRoles
(
    UserRoleId        INT           IDENTITY(1,1) NOT NULL CONSTRAINT PK_UserRoles PRIMARY KEY,
    UserId            INT           NOT NULL CONSTRAINT FK_UserRoles_Users REFERENCES dbo.Users(UserId),
    RoleId            INT           NOT NULL CONSTRAINT FK_UserRoles_Roles REFERENCES dbo.Roles(Id),
    AssignedByUserId  INT           NOT NULL CONSTRAINT FK_UserRoles_AssignedBy REFERENCES dbo.Users(UserId),
    AssignedUtc       DATETIME2(3)  NOT NULL CONSTRAINT DF_UserRoles_AssignedUtc DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_UserRoles_User_Role UNIQUE(UserId,RoleId)
);
GO

-- Indexes
CREATE INDEX IX_UserRoles_Role ON dbo.UserRoles(RoleId,UserId);
GO

-- Source: Tables/UserSessions.sql
-- Scope  : Base
-- Module : UserSessions
-- Final table definition. Source: 29 plus later schema changes.
CREATE TABLE dbo.UserSessions
(
    SessionId           UNIQUEIDENTIFIER  NOT NULL PRIMARY KEY,
    UserId              INT               NOT NULL REFERENCES dbo.Users(UserId),
    CreatedUtc          DATETIME2(3)      NOT NULL DEFAULT SYSUTCDATETIME(),
    ExpiresUtc          DATETIME2(3)      NOT NULL,
    RevokedUtc          DATETIME2(3)      NULL,
    RememberMe          BIT               NOT NULL
        CONSTRAINT DF_UserSessions_RememberMe DEFAULT (0),
    AbsoluteExpiresUtc  DATETIME2(3)      NOT NULL,
    RecordId            INT               IDENTITY(1,1) NOT NULL CONSTRAINT UQ_UserSessions_RecordId UNIQUE,
    DeviceLabel         NVARCHAR(100)     NULL,
    LastActivityUtc     DATETIME2(3)      NULL,
    CONSTRAINT CK_UserSessions_ExpiryWithinAbsoluteLimit
        CHECK (ExpiresUtc <= AbsoluteExpiresUtc)
);
GO

-- Indexes
CREATE INDEX IX_UserSessions_UserId ON dbo.UserSessions(UserId);
GO

-- Source: Tables/UserSignInEvents.sql
-- Scope  : Base
-- Module : UserSignInEvents
-- Final table definition. Source: 50 plus later schema changes.
CREATE TABLE dbo.UserSignInEvents
(
    Id             INT            IDENTITY NOT NULL PRIMARY KEY,
    UserId         INT            NULL REFERENCES dbo.Users(UserId),
    Outcome        NVARCHAR(20)   NOT NULL,
    CorrelationId  NVARCHAR(128)  NOT NULL,
    CreatedUtc     DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

-- Indexes
CREATE INDEX IX_SignIn_Retention ON dbo.UserSignInEvents(CreatedUtc);
GO

CREATE INDEX IX_SignIn_Correlation ON dbo.UserSignInEvents(CorrelationId,CreatedUtc) INCLUDE(UserId,Outcome);
GO

-- Source: TableFunctions/001_fn_ApplicationLogViewerRows.sql
-- Scope  : Base
-- Module : fn_ApplicationLogViewerRows
-- Final definition from source 43.
CREATE OR ALTER FUNCTION dbo.fn_ApplicationLogViewerRows(
 @Application nvarchar(128),@FromUtc datetime2(3),@ToUtc datetime2(3),@MaxId bigint,
 @Module nvarchar(128),@Source nvarchar(128),@Search nvarchar(200),@UserId int,
 @Level varchar(20),@EventKind varchar(32),@Status int)
RETURNS TABLE AS RETURN
 SELECT l.* FROM dbo.ApplicationLogs l
 WHERE l.Application=@Application AND l.CreatedUtc>=@FromUtc AND l.CreatedUtc<@ToUtc AND l.ApplicationLogId<=@MaxId
   AND (@Module IS NULL OR l.Module=@Module) AND (@Source IS NULL OR CHARINDEX(@Source,l.Source)>0)
   AND (@Search IS NULL OR CHARINDEX(@Search,l.Message)>0 OR CHARINDEX(@Search,l.RequestId)>0)
   AND (@UserId IS NULL OR l.UserId=@UserId) AND (@Level IS NULL OR l.LogType=@Level)
   AND (@EventKind IS NULL OR l.EventKind=@EventKind) AND (@Status IS NULL OR l.StatusCode=@Status)
   -- Do not grow the default result due to successful reads of this viewer itself.
   AND NOT (l.EventKind='ApiRequest' AND ISNULL(l.Module,'')='ApplicationLogs' AND ISNULL(l.StatusCode,500)<400 AND ISNULL(l.Outcome,'')='Succeeded');
GO

-- Source: TableFunctions/NotificationPushCandidates.sql
-- Scope  : Base
-- Module : NotificationPushCandidates
-- Final definition from source 40.
CREATE OR ALTER FUNCTION dbo.NotificationPushCandidates(@UserId INT, @Now DATETIME2(3))
RETURNS TABLE AS RETURN
(
    SELECT p.SubscriptionId,p.UserId,p.SessionId,p.ProtectedSubscription,p.KeyFingerprint
    FROM dbo.AppNotificationPushSubscriptions p
    JOIN dbo.UserSessions s ON s.SessionId=p.SessionId AND s.UserId=p.UserId
    JOIN dbo.Users u ON u.UserId=s.UserId
    WHERE p.UserId=@UserId AND p.DisabledUtc IS NULL AND p.UpdatedUtc>DATEADD(day,-30,@Now)
      AND s.RevokedUtc IS NULL AND s.ExpiresUtc>@Now AND s.AbsoluteExpiresUtc>@Now
      AND u.IsActive=1 AND u.IsSignInAllowed=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
);
GO

-- Source: TableFunctions/NotificationUserState.sql
-- Scope  : Base
-- Module : NotificationUserState
-- Final definition from source 42.
CREATE OR ALTER FUNCTION dbo.NotificationUserState(@UserId INT, @Now DATETIME2(3))
RETURNS TABLE AS RETURN
(
    SELECT r.NotificationId, r.UserId, n.EventType, n.MessageKey, n.Severity, n.PanelKey,
        n.RelatedEntityTypeId, n.RelatedEntityId, n.RelatedEntityName, n.IsMandatory, n.CreatedUtc, n.StartsUtc, n.ExpiresUtc,
        n.PolicyVersion,n.MaxPostpones,n.Allow15,n.Allow60,n.MessageVersion,
        n.LockMode,n.Subject,n.CustomMessage,n.Category,n.SenderUserId,n.LockModule,
        r.ReadUtc, r.PostponeCount, r.PostponedUntilUtc, r.RowVersion,
        CASE
            WHEN r.ResolvedUtc IS NOT NULL THEN 'Resolved'
            WHEN r.ClosedUtc IS NOT NULL THEN 'Closed'
            WHEN r.ExpiredUtc IS NOT NULL OR n.ExpiresUtc <= @Now THEN 'Expired'
            WHEN r.PostponedUntilUtc > @Now THEN 'Postponed'
            WHEN n.PanelKey='Acknowledgement' THEN 'ActionRequired'
            WHEN r.ClickedUtc IS NOT NULL THEN 'Clicked'
            WHEN r.SeenUtc IS NOT NULL THEN 'Seen'
            ELSE 'New'
        END AS State,
        COALESCE(n.GatePriority, CASE n.Severity WHEN 'CriticalL3' THEN 3 WHEN 'CriticalL2' THEN 2 WHEN 'CriticalL1' THEN 1 ELSE 0 END) AS Priority
    FROM dbo.AppNotificationRecipients r
    JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId
    WHERE r.UserId=@UserId AND n.StartsUtc <= @Now
);
GO

-- Source: Views/DocumentVersionRecords.sql
-- Scope  : Base
-- Module : DocumentVersionRecords
-- Final definition from source 51.
CREATE OR ALTER VIEW dbo.DocumentVersionRecords AS
 SELECT v.Id,v.DocumentId,d.EntityTypeId,d.EntityId,v.VersionNo,f.OriginalName,f.MimeType,f.ByteLength,
 v.CreatedUtc,v.CreatedByUserId,CONVERT(bit,CASE WHEN v.Id=(SELECT MAX(x.Id) FROM dbo.DocumentFileVersions x WHERE x.DocumentId=v.DocumentId) THEN 1 ELSE 0 END) AS IsCurrent
 FROM dbo.DocumentFileVersions v JOIN dbo.Documents d ON d.DocumentId=v.DocumentId JOIN dbo.FileAsset f ON f.Id=v.FileAssetId
 WHERE d.IsDeleted=0 AND f.IsDeleted=0 AND f.AssetPurpose='Document';
GO

-- Source: Views/NotificationAdminActivityRows.sql
-- Scope  : Base
-- Module : NotificationAdminActivityRows
CREATE OR ALTER VIEW dbo.NotificationAdminActivityRows AS
SELECT h.HistoryId,h.NotificationId,h.UserId,u.UserCode,h.ActionName,h.OccurredUtc,h.Note,h.ActorUserId
FROM dbo.AppNotificationHistory h JOIN dbo.Users u ON u.UserId=h.UserId;
GO

-- Source: Views/NotificationAdminRecipientRows.sql
-- Scope  : Base
-- Module : NotificationAdminRecipientRows
CREATE OR ALTER VIEW dbo.NotificationAdminRecipientRows AS
SELECT r.NotificationId,r.UserId,u.UserCode,u.DisplayName,r.ReadUtc,r.ResolvedUtc,r.ClosedUtc,r.PostponedUntilUtc,r.PostponeCount,
       COALESCE(s.State,CASE WHEN r.ClosedUtc IS NOT NULL THEN 'Closed' WHEN r.ResolvedUtc IS NOT NULL THEN 'Resolved' ELSE 'Scheduled' END) State
FROM dbo.AppNotificationRecipients r JOIN dbo.Users u ON u.UserId=r.UserId
OUTER APPLY (SELECT State FROM dbo.NotificationUserState(r.UserId,SYSUTCDATETIME()) WHERE NotificationId=r.NotificationId) s;
GO

-- Source: Views/NotificationPublishedGridRows.sql
-- Scope  : Base
-- Module : NotificationPublishedGridRows
CREATE OR ALTER VIEW dbo.NotificationPublishedGridRows AS
SELECT n.NotificationId,n.Subject,n.Severity,n.LockMode,n.Category,n.SenderUserId,n.CreatedUtc,n.StartsUtc,n.ExpiresUtc,
       COUNT(r.UserId) AS Recipients,COUNT(r.ReadUtc) AS ReadCount,COUNT(r.ResolvedUtc) AS AcknowledgedCount,
       COUNT(r.ClosedUtc) AS ClosedCount
FROM dbo.AppNotifications n JOIN dbo.AppNotificationRecipients r ON n.NotificationId=r.NotificationId
GROUP BY n.NotificationId,n.Subject,n.Severity,n.LockMode,n.Category,n.SenderUserId,n.CreatedUtc,n.StartsUtc,n.ExpiresUtc;
GO

-- Source: Views/NotificationRecipientGridRows.sql
-- Scope  : Base
-- Module : NotificationRecipientGridRows
-- Registered metadata projection. Personal grid row queries use NotificationUserState
-- with the authenticated account, not a client-provided recipient identifier.
CREATE OR ALTER VIEW dbo.NotificationRecipientGridRows AS
SELECT s.NotificationId,s.Severity,s.EventType,s.RelatedEntityName,s.CreatedUtc,s.State,
       s.ReadUtc,s.PostponedUntilUtc,s.StartsUtc,s.ExpiresUtc,s.Subject,s.Category,s.LockMode
FROM dbo.Users u
CROSS APPLY dbo.NotificationUserState(u.UserId,SYSUTCDATETIME()) s;
GO

-- Source: Views/ProfileVersionRecords.sql
-- Scope  : Project
-- Module : ProfileVersionRecords
-- Final definition from source 51.
CREATE OR ALTER VIEW dbo.ProfileVersionRecords AS
 SELECT v.Id,v.EmployeeId,et.entityTypeId AS EntityTypeId,CONVERT(nvarchar(64),v.EmployeeId) AS EntityId,v.Kind,v.FileAssetId,v.VersionNo,
 f.OriginalName,f.MimeType,v.CreatedUtc,v.CreatedByUserId,
 CONVERT(bit,CASE WHEN v.FileAssetId=CASE v.Kind WHEN 'photo' THEN e.PhotoFileId ELSE e.ResumeFileId END AND v.Id=(SELECT MAX(v2.Id) FROM dbo.ProfileFileVersions v2 WHERE v2.EmployeeId=v.EmployeeId AND v2.Kind=v.Kind) THEN 1 ELSE 0 END) AS IsCurrent
 FROM dbo.ProfileFileVersions v JOIN dbo.FileAsset f ON f.Id=v.FileAssetId JOIN dbo.Employee e ON e.EmployeeId=v.EmployeeId
 JOIN dbo.EntityTypes et ON et.entityTypeCode=N'EMP' AND et.isActive=1 WHERE f.IsDeleted=0 AND f.AssetPurpose='EmployeeProfile';
GO

-- Source: Views/RelatedEntityOwners.sql
-- Scope  : Integration
-- Module : RelatedEntityOwners
-- Application-owned registration of polymorphic owner rows.
-- Extend with a static UNION ALL branch for each installed business entity.
-- LEFT JOIN retains a registration row with a NULL EntityId when no owners exist.
-- AddressDirectory=1 explicitly opts into the existing authenticated address directory policy.
-- Never construct a table name from a client request or EntityTypes metadata.
CREATE OR ALTER VIEW dbo.RelatedEntityOwners AS
SELECT t.entityTypeId AS EntityTypeId, t.entityTypeCode AS EntityTypeCode,
       CONVERT(nvarchar(64), e.EmployeeId) COLLATE Latin1_General_100_BIN2 AS EntityId,
       CONVERT(nvarchar(300), CONCAT(e.FullName, N' (', e.EmployeeId, N')')) AS DisplayName,
       CONVERT(bit, 1) AS AddressDirectory
FROM dbo.EntityTypes t
LEFT JOIN dbo.Employee e ON 1=1
WHERE t.entityTypeCode=N'EMP' AND t.isActive=1;
GO

-- Source: Views/UserRoleAssignments.sql
-- Scope  : Base
-- Module : UserRoleAssignments
-- Final definition from source 48.
CREATE OR ALTER VIEW dbo.UserRoleAssignments AS
 SELECT m.UserRoleId,m.UserId,m.RoleId,u.UserCode,u.DisplayName AS UserName,r.Code AS RoleCode,r.Name AS RoleName,
 u.IsActive AS UserActive,r.IsActive AS RoleActive,m.AssignedUtc,m.AssignedByUserId
 FROM dbo.UserRoles m JOIN dbo.Users u ON u.UserId=m.UserId JOIN dbo.Roles r ON r.Id=m.RoleId;
GO

-- Source: Views/UserSessionRecords.sql
-- Scope  : Base
-- Module : UserSessionRecords
-- Final definition from source 50.
CREATE OR ALTER VIEW dbo.UserSessionRecords AS
 SELECT RecordId AS Id,UserId,CreatedUtc,ExpiresUtc,AbsoluteExpiresUtc,RememberMe,RevokedUtc,
 CONVERT(nvarchar(20),CASE WHEN RevokedUtc IS NOT NULL THEN N'Revoked' WHEN ExpiresUtc<=SYSUTCDATETIME() OR AbsoluteExpiresUtc<=SYSUTCDATETIME() THEN N'Expired' ELSE N'Active' END) AS Status,
 COALESCE(DeviceLabel,N'Unknown') AS DeviceLabel,LastActivityUtc,
 CONVERT(bit,CASE WHEN RecordId=TRY_CONVERT(int,SESSION_CONTEXT(N'CurrentSessionRecordId')) THEN 1 ELSE 0 END) AS IsCurrent
 FROM dbo.UserSessions;
GO

-- Source: Views/vw_AppColumnMetadata.sql
-- Scope  : Base
-- Module : vw_AppColumnMetadata
-- Final definition from source 57.
CREATE OR ALTER VIEW dbo.vw_AppColumnMetadata
AS
SELECT c.TableId,c.ColumnId,c.ColumnName,c.DataType,c.FieldName,c.ColumnHeader,c.LabelKey,c.ControlType,c.ValueKind,
 c.IsRequired,c.[Length],c.[Precision],c.IsReadOnly,c.IsHidden,c.IncludedInForm,c.SourceKey,c.ChoiceGroupId,c.ChoiceValueMode,c.ActionKey,
 p.ValueAdapterKey,p.Placeholder,p.PlaceholderKey,p.HelpText,p.HelpTextKey,p.[Min],p.[Max],p.[Step],p.IsDisabled,p.Clearable,p.Searchable,p.Creatable,
 p.OptionLoadingMode,p.OptionSearchMode,p.OptionColumnsJson,p.OptionDependsOnJson,p.OptionsJson,p.FormatJson,p.ControlSettingsJson,p.ValidationSettingsJson,
 CAST(CASE WHEN p.ColumnId IS NULL THEN 0 ELSE 1 END AS bit) AS HasExtension,
 t.TableName,t.TableLabel,t.PrimaryKeyColumnId,
 o.type AS PhysicalObjectType, TYPE_NAME(sc.user_type_id) AS SqlType, sc.max_length AS SqlMaxLengthBytes,
 sc.[precision] AS SqlPrecision, sc.scale AS SqlScale, sc.is_nullable AS SqlIsNullable, sc.is_identity AS SqlIsIdentity, sc.is_computed AS SqlIsComputed,
 dc.definition AS SqlDefaultDefinition
FROM dbo.AppColumns c JOIN dbo.AppTables t ON t.TableId=c.TableId
LEFT JOIN dbo.AppColumnProperties p ON p.TableId=c.TableId AND p.ColumnId=c.ColumnId
LEFT JOIN sys.objects o ON o.schema_id=SCHEMA_ID(N'dbo') AND o.name=t.TableName AND o.type IN('U','V')
LEFT JOIN sys.columns sc ON sc.object_id=o.object_id AND sc.name=c.ColumnName
LEFT JOIN sys.default_constraints dc ON dc.object_id=sc.default_object_id;
GO

-- Source: StoredProcedures/001_USP_Grid_ExecuteCore.sql
-- Scope  : Integration
-- Module : USP_Grid_ExecuteCore
-- Final definition from source 51.
CREATE OR ALTER PROCEDURE dbo.USP_Grid_ExecuteCore
    @ExpectedGridId int,
    @Operation nvarchar(20),
    @RequestJson nvarchar(max),
    @UserId int = NULL,
    @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    -- 01. Validate request envelope and trusted entry point.
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @ResponseJson = NULL;
    IF @Operation IS NULL OR @Operation NOT IN (N'Query',N'Chooser',N'Distinct',N'Export',N'ExportRows') THROW 51200,'Unsupported Grid operation',1;
    IF @RequestJson IS NULL OR LEN(@RequestJson)>262144 OR ISJSON(@RequestJson)<>1 THROW 51201,'Invalid or oversized JSON request',1;
    IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE LOWER([key])=N'gridid')<>1
        OR NOT EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key] COLLATE Latin1_General_100_BIN2=N'GridId'
            AND [type]=2 AND TRY_CONVERT(int,value)>0 AND CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value)
        THROW 51202,'Invalid GridId envelope',1;
    DECLARE @GridId int = TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
    IF @GridId IS NULL OR @ExpectedGridId IS NULL OR @GridId<>@ExpectedGridId
        THROW 51202,'Unregistered GridId',1;
    DECLARE @Mode varchar(16),@RootTableId int,@RootKeyName sysname,
            @TableName sysname,@SoftDelete sysname,@ObjectId int;
    DECLARE @RowId int,@Version int,@OpenTabId int;
    SELECT @Mode=ExecutionMode,@RowId=RowIdColumnId,@Version=SchemaVersion,@OpenTabId=OpenTabId
    FROM dbo.AppGrids WHERE GridId=@GridId;
    IF @Mode IS NULL THROW 51202,'Unregistered GridId',1;
    IF @UserId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.Users WHERE UserId=@UserId AND IsActive=1)
        THROW 51203,'Unknown/inactive demo UserId',1;
    IF @RowId IS NULL OR @Version IS NULL OR @Version<1 THROW 51204,'Invalid Grid metadata',1;

    IF @Mode='Standard'
    BEGIN
        IF @GridId>1041 AND @Operation IN (N'Export',N'ExportRows')
            THROW 51200,'Export registration is not enabled for this GridId',1;
        IF NOT (@GridId BETWEEN 1010 AND 1015 OR @GridId BETWEEN 1042 AND 1999)
            THROW 51202,'Unapproved Standard GridId',1;
        SELECT @RootTableId=g.TableId,@RootKeyName=c.ColumnName,@TableName=t.TableName,
               @SoftDelete=t.SoftDeleteColumnName,@ObjectId=OBJECT_ID(N'dbo.'+QUOTENAME(t.TableName),N'U')
        FROM dbo.AppGrids g
        JOIN dbo.AppTables t ON t.TableId=g.TableId AND t.IsStandardGridSource=1
        JOIN dbo.AppColumns c ON c.ColumnId=g.RowIdColumnId AND c.TableId=g.TableId
        WHERE g.GridId=@GridId AND g.RowIdColumnId=t.PrimaryKeyColumnId
          AND c.DataType=N'integer';
        IF @ObjectId IS NULL OR @RootKeyName IS NULL
            THROW 51207,'Unapproved Standard root or RowId',1;
        -- Only trusted deployment metadata can opt a physical domain table into Standard execution.
        -- Protected infrastructure and owner-scoped roots may never use this route.
        IF @TableName IN (N'Users',N'Roles',N'UserRoles',N'ApplicationLogs',N'Phones',N'Addresses',
                          N'Documents',N'Notes',N'AppChoices',N'AppChoicesGroups',N'FileAsset',N'UserSessions')
           OR @TableName LIKE N'App%' OR @TableName LIKE N'User%' OR @TableName LIKE N'Notification%'
           OR @TableName LIKE N'Document%' OR @TableName LIKE N'Profile%'
            THROW 51207,'Protected Standard root',1;
        IF NOT EXISTS(SELECT 1 FROM sys.columns c
            JOIN sys.index_columns ic ON ic.object_id=c.object_id AND ic.column_id=c.column_id AND ic.key_ordinal=1
            JOIN sys.indexes i ON i.object_id=ic.object_id AND i.index_id=ic.index_id
            WHERE c.object_id=@ObjectId AND c.name=@RootKeyName AND c.is_nullable=0
              AND TYPE_NAME(c.system_type_id)=N'int' AND i.is_unique=1 AND i.is_disabled=0
              AND i.has_filter=0 AND i.is_hypothetical=0
              AND (SELECT COUNT(*) FROM sys.index_columns k WHERE k.object_id=i.object_id AND k.index_id=i.index_id AND k.key_ordinal>0)=1)
            THROW 51206,'Standard RowId must be a non-null unique INT',1;
        IF @SoftDelete IS NOT NULL AND NOT EXISTS(SELECT 1 FROM sys.columns c
            WHERE c.object_id=@ObjectId AND c.name=@SoftDelete AND TYPE_NAME(c.system_type_id)=N'bit' AND c.is_nullable=0)
            THROW 51207,'Invalid Standard soft-delete column',1;
        IF (SELECT COUNT(*) FROM dbo.AppGridSources WHERE GridId=@GridId)<>1
            THROW 51205,'Standard Grid requires exactly one root source',1;
        IF EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ScopeMode'
            OR ([key]=N'ContextIds' AND [type]<>5))
           OR EXISTS(SELECT 1 FROM OPENJSON(JSON_QUERY(@RequestJson,'$.ContextIds')))
            THROW 51713,'Invalid standalone list context',1;
    END
    ELSE IF @Mode='Specialized'
    BEGIN
        SET @RootTableId=CASE @GridId
          WHEN 1003 THEN 8320 WHEN 1004 THEN 8330 WHEN 1005 THEN 8320 WHEN 1006 THEN 8330 WHEN 1007 THEN 8350 WHEN 1008 THEN 8350 WHEN 1009 THEN 8360 WHEN 1016 THEN 8370 WHEN 1017 THEN 8410 WHEN 1018 THEN 8420 WHEN 1019 THEN 8430 WHEN 1020 THEN 8440 WHEN 1021 THEN 8450 WHEN 1022 THEN 8450 WHEN 1024 THEN 8470 WHEN 1025 THEN 8480 WHEN 1026 THEN 8490 WHEN 1027 THEN 8500 WHEN 1028 THEN 8510 WHEN 1029 THEN 8510 WHEN 1030 THEN 8550 WHEN 1031 THEN 8430 WHEN 1032 THEN 8580 WHEN 1033 THEN 8620 WHEN 1034 THEN 8620 WHEN 1035 THEN 8620 WHEN 1036 THEN 8620 WHEN 1037 THEN 8630 WHEN 1038 THEN 8630 WHEN 1039 THEN 8640 WHEN 1040 THEN 8650 WHEN 1041 THEN 8640 END;
        SET @RootKeyName=CASE
          WHEN @GridId IN (1003,1005) THEN N'phoneId'
          WHEN @GridId IN (1004,1006) THEN N'addressId'
          WHEN @GridId =1016 THEN N'EmployeeId' WHEN @GridId IN (1019,1031) THEN N'DocumentId' WHEN @GridId=1020 THEN N'NoteId' WHEN @GridId IN (1021,1022) THEN N'ApplicationLogId' WHEN @GridId=1024 THEN N'UserId' WHEN @GridId IN (1028,1029) THEN N'UserRoleId' WHEN @GridId IN (1033,1034,1035,1036,1037,1038) THEN N'NotificationId' WHEN @GridId IN (1039,1041) THEN N'UserId' WHEN @GridId=1040 THEN N'HistoryId' ELSE N'Id' END;
        IF @RootTableId IS NULL THROW 51202,'Unregistered specialized GridId',1;
    END
    ELSE THROW 51202,'Unknown Grid execution mode',1;
    IF NOT EXISTS(SELECT 1 FROM dbo.AppGridSources WHERE GridId=@GridId AND TableId=@RootTableId AND ParentSourceId IS NULL AND RelationId IS NULL)
        THROW 51205,'Missing registered root source',1;

    -- 02. Resolve the approved ColumnIds and physical SQL sources.
    CREATE TABLE #Allowed (
     ColumnId int NOT NULL PRIMARY KEY, TableId int NOT NULL, TableName sysname NOT NULL,
     ColumnName sysname NOT NULL, DataType nvarchar(32) NOT NULL,
     ColumnHeader nvarchar(150) NOT NULL, ColumnOrder int NOT NULL,
     IsHidden bit NOT NULL, IsLink bit NOT NULL, DisplayType nvarchar(32) NOT NULL,
     RendererKey nvarchar(60) NULL, ColumnWidth int NULL, MinWidth int NULL,
     Align nvarchar(10) NULL, HeaderAlignment nvarchar(10) NULL,
     Searchable bit NOT NULL, OptionsJson nvarchar(max) NULL, Pinned nvarchar(10) NULL,
     ValueKind nvarchar(24) NULL, FormatJson nvarchar(max) NULL
    );
    INSERT #Allowed
    SELECT gc.ColumnId,tc.TableId,t.TableName,tc.ColumnName,tc.DataType,
           gc.ColumnHeader,gc.ColumnOrder,gc.IsHidden,gc.IsLink,gc.DisplayType,
           gc.RendererKey,gc.ColumnWidth,gc.MinWidth,gc.Align,gc.HeaderAlignment,
           gc.Searchable,gc.OptionsJson,gc.Pinned,gc.ValueKind,gc.FormatJson
    FROM dbo.AppGridColumns gc
    JOIN dbo.AppColumns tc ON tc.ColumnId=gc.ColumnId
    JOIN dbo.[AppTables] t ON t.TableId=tc.TableId
    WHERE gc.GridId=@GridId;
    IF NOT EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=@RowId AND TableId=@RootTableId AND ColumnName=@RootKeyName)
     THROW 51206,'Grid RowId metadata is inconsistent',1;
    IF EXISTS(SELECT 1 FROM #Allowed a WHERE
      (a.TableId<>@RootTableId)
      OR NOT EXISTS(SELECT 1 FROM sys.objects t JOIN sys.schemas s ON s.schema_id=t.schema_id
        JOIN sys.columns c ON c.object_id=t.object_id
        WHERE t.type IN ('U','V') AND s.name=N'dbo' AND t.name=a.TableName AND c.name=a.ColumnName))
     THROW 51207,'Unregistered or missing physical projection source',1;
    IF @Mode='Standard' AND ((SELECT COUNT(*) FROM #Allowed)<2 OR EXISTS(
        SELECT 1 FROM #Allowed a JOIN sys.columns c ON c.object_id=@ObjectId AND c.name=a.ColumnName
        WHERE NOT ((a.DataType=N'integer' AND TYPE_NAME(c.system_type_id) IN (N'int',N'smallint',N'tinyint'))
            OR (a.DataType=N'boolean' AND TYPE_NAME(c.system_type_id)=N'bit')
            OR (a.DataType=N'decimal' AND TYPE_NAME(c.system_type_id) IN (N'decimal',N'numeric',N'money',N'smallmoney'))
            OR (a.DataType=N'float' AND TYPE_NAME(c.system_type_id) IN (N'float',N'real'))
            OR (a.DataType=N'date' AND TYPE_NAME(c.system_type_id)=N'date')
            OR (a.DataType=N'datetime' AND TYPE_NAME(c.system_type_id) IN (N'datetime',N'datetime2',N'smalldatetime'))
            OR (a.DataType=N'text' AND TYPE_NAME(c.system_type_id) IN (N'varchar',N'nvarchar',N'char',N'nchar',N'bigint',N'time',N'datetime2',N'datetimeoffset',N'uniqueidentifier')))))
        THROW 51207,'Invalid Standard projection type',1;
    IF @GridId=1024 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'Users' OR ColumnName NOT IN (N'UserId',N'UserCode',N'DisplayName',N'Email',N'IsActive',N'ActivatedUtc',N'CreatedUtc'))
     THROW 51207,'Unapproved account column',1;
    IF @GridId IN (1021,1022,1030,1031,1032) AND @Operation IN (N'Export',N'ExportRows')
        THROW 51200,'Diagnostic or attachment exports are disabled',1;
    IF @Operation=N'ExportRows' AND @GridId NOT IN (1003,1004,1005,1006,1007,1008,1009,1010,1011,1012,1013,1014,1015,1019,1020)
        THROW 51200,'Streaming export is not enabled for this route',1;
    IF @GridId IN (1024,1025,1026,1027,1028,1029) AND @Operation IN (N'Export',N'ExportRows')
     THROW 51200,'Administration exports are not enabled',1;
    IF @GridId IN (1033,1034,1035,1036)
    BEGIN
      IF @UserId IS NULL OR @UserId<=0 THROW 51203,'Authenticated notification account required',1;
      IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
      IF EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationRecipientGridRows' OR ColumnName NOT IN
          (N'NotificationId',N'Severity',N'EventType',N'RelatedEntityName',N'CreatedUtc',N'State',N'ReadUtc',N'PostponedUntilUtc',N'StartsUtc',N'ExpiresUtc',N'Subject',N'Category',N'LockMode'))
        THROW 51207,'Unapproved notification projection',1;
    END;
    IF @GridId IN (1037,1038)
    BEGIN
      IF @UserId IS NULL OR @UserId<=0 THROW 51203,'Authenticated notification account required',1;
      IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
      IF @GridId=1037 AND NOT EXISTS(SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles rr ON rr.Id=ur.RoleId
          WHERE ur.UserId=@UserId AND rr.Code='ADMIN' AND rr.IsActive=1)
        THROW 51203,'Administrator role required',1;
      IF EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationPublishedGridRows' OR ColumnName NOT IN
          (N'NotificationId',N'Subject',N'Severity',N'LockMode',N'Category',N'SenderUserId',N'CreatedUtc',N'StartsUtc',N'ExpiresUtc',N'Recipients',N'ReadCount',N'AcknowledgedCount',N'ClosedCount'))
        THROW 51207,'Unapproved published notification projection',1;
    END;
    IF @GridId IN (1039,1040)
    BEGIN
      IF @UserId IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles rr ON rr.Id=ur.RoleId
          WHERE ur.UserId=@UserId AND rr.Code='ADMIN' AND rr.IsActive=1) THROW 51203,'Administrator role required',1;
      IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
      IF @GridId=1039 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationAdminRecipientRows' OR ColumnName NOT IN
          (N'UserId',N'NotificationId',N'UserCode',N'DisplayName',N'ReadUtc',N'ResolvedUtc',N'ClosedUtc',N'PostponedUntilUtc',N'PostponeCount',N'State'))
          THROW 51207,'Unapproved recipient projection',1;
      IF @GridId=1040 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationAdminActivityRows' OR ColumnName NOT IN
          (N'HistoryId',N'NotificationId',N'UserId',N'UserCode',N'ActionName',N'OccurredUtc',N'Note',N'ActorUserId'))
          THROW 51207,'Unapproved activity projection',1;
    END;
    IF @GridId=1041
    BEGIN
      IF @UserId IS NULL OR @UserId<=0 THROW 51203,'Authenticated notification sender required',1;
      IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
      IF EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationAdminRecipientRows' OR ColumnName NOT IN
          (N'UserId',N'NotificationId',N'UserCode',N'DisplayName',N'ReadUtc',N'ResolvedUtc',N'ClosedUtc',N'PostponedUntilUtc',N'PostponeCount',N'State'))
          THROW 51207,'Unapproved recipient projection',1;
    END;
    -- Fixed SP projection is intentional: source tables are not discovered by a C# join planner.
    -- An approved non-root ColumnId is supported only when its fixed read-only source exists.

    IF @GridId IN (1026,1027) AND @Operation<>N'Chooser'
    BEGIN
      IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE [key]=N'ContextIds' AND [type]=5)<>1
       OR (SELECT COUNT(*) FROM OPENJSON(JSON_QUERY(@RequestJson,'$.ContextIds')))<>1
       OR NOT EXISTS(SELECT 1 FROM OPENJSON(JSON_QUERY(@RequestJson,'$.ContextIds')) WHERE [key] COLLATE Latin1_General_100_BIN2=N'userId' AND [type]=2 AND TRY_CONVERT(int,value)>0 AND CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value)
       THROW 51740,'Exactly one numeric userId context is required',1;
      IF NOT EXISTS(SELECT 1 FROM dbo.Users WHERE UserId=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.ContextIds.userId')))
       THROW 51741,'Selected user not found',1;
    END;
    IF @GridId=1026 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'UserSessionRecords' OR ColumnName NOT IN(N'Id',N'UserId',N'CreatedUtc',N'ExpiresUtc',N'AbsoluteExpiresUtc',N'RememberMe',N'RevokedUtc',N'Status',N'DeviceLabel',N'LastActivityUtc',N'IsCurrent'))
     THROW 51207,'Unapproved session projection',1;
    IF @GridId=1027 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'UserAccountActivity' OR ColumnName NOT IN(N'Id',N'TargetUserId',N'ActorUserId',N'Action',N'Result',N'CreatedUtc',N'CorrelationId',N'RelatedRoleId',N'RelatedRoleCode',N'RelatedRoleName'))
     THROW 51207,'Unapproved activity projection',1;
    IF @GridId IN (1028,1029)
    BEGIN
     IF EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'UserRoleAssignments' OR ColumnName NOT IN(N'UserRoleId',N'UserId',N'RoleId',N'UserCode',N'UserName',N'RoleCode',N'RoleName',N'UserActive',N'RoleActive',N'AssignedUtc',N'AssignedByUserId')) THROW 51207,'Unapproved membership projection',1;
     IF @Operation<>N'Chooser'
     BEGIN
      DECLARE @MembershipKey nvarchar(10)=CASE WHEN @GridId=1028 THEN N'userId' ELSE N'roleId' END;
      DECLARE @MembershipContext nvarchar(max)=JSON_QUERY(@RequestJson,'$.ContextIds');
      IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE [key]=N'ContextIds' AND [type]=5)<>1 OR (SELECT COUNT(*) FROM OPENJSON(@MembershipContext))<>1
       OR NOT EXISTS(SELECT 1 FROM OPENJSON(@MembershipContext) WHERE [key] COLLATE Latin1_General_100_BIN2=@MembershipKey AND [type]=2 AND TRY_CONVERT(int,value)>0 AND CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value)
       THROW 51740,'Exactly one numeric membership owner is required',1;
      DECLARE @MembershipOwner int=(SELECT TRY_CONVERT(int,value) FROM OPENJSON(@MembershipContext));
      IF (@GridId=1028 AND NOT EXISTS(SELECT 1 FROM dbo.Users WHERE UserId=@MembershipOwner)) OR (@GridId=1029 AND NOT EXISTS(SELECT 1 FROM dbo.Roles WHERE Id=@MembershipOwner)) THROW 51741,'Membership owner not found',1;
     END;
    END;
    -- Chooser is metadata-only; owner context is validated on row operations.
    IF @Operation=N'Chooser'
    BEGIN
     DECLARE @ChooserTables nvarchar(max);
     SELECT @ChooserTables=ISNULL((
      SELECT t.TableId,t.TableName,t.TableLabel,
       JSON_QUERY((SELECT a.ColumnId,a.ColumnHeader,a.DataType,
         CAST(IIF(a.ColumnId=@RowId,1,0) AS bit) AS IsRowId,
         CAST(IIF(a.ColumnId=@RowId,0,1) AS bit) AS Selectable,
         CAST(IIF(a.IsHidden=0,1,0) AS bit) AS DefaultVisible
        FROM #Allowed a WHERE a.TableId=t.TableId ORDER BY a.ColumnOrder,a.ColumnId FOR JSON PATH)) AS Columns
      FROM dbo.[AppTables] t WHERE EXISTS(SELECT 1 FROM #Allowed a WHERE a.TableId=t.TableId)
      ORDER BY IIF(t.TableId=@RootTableId,0,1),t.TableLabel FOR JSON PATH),N'[]');
     DECLARE @ChooserDefaults nvarchar(max);
     SELECT @ChooserDefaults=ISNULL(N'['+STRING_AGG(CONVERT(nvarchar(max),ColumnId),N',') WITHIN GROUP(ORDER BY ColumnOrder,ColumnId)+N']',N'[]')
      FROM #Allowed WHERE IsHidden=0 AND ColumnId<>@RowId;
     SELECT @ResponseJson=(SELECT @GridId AS GridId,@Version AS SchemaVersion,@RowId AS RowIdColumnId,
          JSON_QUERY(@ChooserDefaults) AS DefaultVisibleColumnIds,JSON_QUERY(@ChooserTables) AS Tables
          FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     RETURN;
    END;

    -- ============================================
    -- 03. Resolve and validate grid owner contexts.
    --     Missing Contact context never enables an unscoped read.
    -- ============================================
    DECLARE @EmployeeId nvarchar(64)=NULL;
    DECLARE @GroupId int = NULL;
    DECLARE @Context nvarchar(max)=JSON_QUERY(@RequestJson,'$.ContextIds');
    DECLARE @EntityTypeId int = NULL;
    IF @GridId IN (1005,1006,1019,1020,1030,1031,1032)
    BEGIN
     DECLARE @OwnerKey nvarchar(20)=CASE @GridId WHEN 1005 THEN N'employee' ELSE N'entityId' END;
     DECLARE @OwnerId nvarchar(4000);
     SELECT @OwnerId=value FROM OPENJSON(@Context)
       WHERE [key] COLLATE Latin1_General_100_BIN2=@OwnerKey AND ([type]=1 OR (@GridId=1005 AND [type]=2));
     IF @Context IS NULL OR
        EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ScopeMode'
            OR ([key]=N'ContextIds' AND [type]<>5)) OR
        (SELECT COUNT(*) FROM OPENJSON(@Context))<>CASE @GridId WHEN 1005 THEN 1 ELSE 2 END OR
        @OwnerId IS NULL OR DATALENGTH(@OwnerId) NOT BETWEEN 2 AND 128
        OR DATALENGTH(@OwnerId)<>DATALENGTH(LTRIM(RTRIM(@OwnerId)))
        OR (@GridId IN (1005,1032) AND (ISNULL(TRY_CONVERT(int,@OwnerId),0)<=0
          OR CONVERT(nvarchar(64),TRY_CONVERT(int,@OwnerId))<>@OwnerId))
       THROW 51740,'Invalid related section owner context',1;
     SET @EmployeeId=@OwnerId;
     IF @GridId IN (1006,1019,1020,1030,1031,1032)
     BEGIN
      SELECT @EntityTypeId=TRY_CONVERT(int,value) FROM OPENJSON(@Context)
        WHERE [key] COLLATE Latin1_General_100_BIN2=N'entityTypeId' AND [type]=2
          AND TRY_CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value;
      IF @EntityTypeId IS NULL OR @EntityTypeId<=0
        THROW 51740,'A numeric entity type is required for the Address section',1;
      IF NOT EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners
          WHERE EntityTypeId=@EntityTypeId AND EntityId=@EmployeeId AND DATALENGTH(EntityId)=DATALENGTH(@EmployeeId)
            AND (@GridId<>1006 OR AddressDirectory=1)
            AND (@GridId<>1032 OR EntityTypeCode=N'EMP'))
        THROW 51741,'Related section owner is unavailable',1;
     END;
     IF @GridId=1005 AND NOT EXISTS(SELECT 1 FROM dbo.Employee WHERE EmployeeId=TRY_CONVERT(int,@EmployeeId))
       THROW 51741,'Related section Employee owner is unavailable',1;
    END;
    IF @GridId NOT IN (1005,1006,1007,1017,1018,1019,1020,1021,1022,1026,1027,1028,1029,1030,1031,1032,1039,1040,1041) AND (
       EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ScopeMode'
            OR ([key]=N'ContextIds' AND [type]<>5))
       OR EXISTS(SELECT 1 FROM OPENJSON(@Context)))
       THROW 51713,'Invalid standalone list context',1;
    IF @GridId=1007
    BEGIN
     IF @Context IS NULL OR
        EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ContextIds' AND [type]<>5) OR
        (SELECT COUNT(*) FROM OPENJSON(@Context))<>1 OR
        NOT EXISTS(SELECT 1 FROM OPENJSON(@Context)
                   WHERE [key] COLLATE Latin1_General_100_BIN2=N'group' AND [type]=2 AND TRY_CONVERT(int,value)>0
                     AND TRY_CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value) OR
        EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ScopeMode')
       THROW 51711,'Exactly one numeric App Choice Group owner is required',1;

     SELECT @GroupId=TRY_CONVERT(int,value) FROM OPENJSON(@Context);
     IF NOT EXISTS(SELECT 1 FROM dbo.AppChoicesGroups WHERE Id=@GroupId AND IsDeleted=0)
       THROW 51712,'App Choice Group not found',1;
    END;
    IF @GridId IN (1017,1018)
    BEGIN
     DECLARE @ContextKey nvarchar(16)=CASE WHEN @GridId=1017 THEN N'country' ELSE N'state' END;
     IF @Context IS NULL OR (SELECT COUNT(*) FROM OPENJSON(@Context))<>1
        OR NOT EXISTS(SELECT 1 FROM OPENJSON(@Context)
          WHERE [key] COLLATE Latin1_General_100_BIN2=@ContextKey AND [type]=2
            AND TRY_CONVERT(int,value)>0)
       THROW 51740,'A numeric parent context is required',1;
     SELECT @GroupId=TRY_CONVERT(int,value) FROM OPENJSON(@Context);
    END;
    IF @GridId IN (1026,1027) SET @GroupId=TRY_CONVERT(int,JSON_VALUE(@Context,'$.userId'));
    IF @GridId IN (1028,1029) SET @GroupId=@MembershipOwner;
    -- Only trusted repository @UserId determines personal notification scope.
    IF @GridId IN (1033,1034,1035,1036) SET @GroupId=@UserId;
    IF @GridId IN (1038,1041) SET @GroupId=@UserId;
    IF @GridId IN (1039,1040,1041)
    BEGIN
      DECLARE @NotificationOwner nvarchar(4000);
      SELECT @NotificationOwner=value FROM OPENJSON(@Context) WHERE [key] COLLATE Latin1_General_100_BIN2=N'notificationId' AND [type] IN (1,2);
      IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE [key]=N'ContextIds' AND [type]=5)<>1
        OR (SELECT COUNT(*) FROM OPENJSON(@Context))<>1 OR @NotificationOwner IS NULL
        OR ISNULL(TRY_CONVERT(bigint,@NotificationOwner),0)<=0 OR CONVERT(nvarchar(64),TRY_CONVERT(bigint,@NotificationOwner))<>@NotificationOwner
        THROW 51740,'Exactly one notification context is required',1;
      SET @EmployeeId=@NotificationOwner;
      IF NOT EXISTS(SELECT 1 FROM dbo.AppNotifications WHERE NotificationId=TRY_CONVERT(bigint,@EmployeeId)
          AND (@GridId<>1041 OR SenderUserId=@UserId)) THROW 51741,'Notification not found',1;
    END;
    -- Viewer scope comes from a protected, account-bound context, validated by the API.
    CREATE TABLE #LogScope(Application nvarchar(128),FromUtc datetime2(3),ToUtc datetime2(3),MaxId bigint,
      Module nvarchar(128),Source nvarchar(128),Search nvarchar(200),UserId int,Level varchar(20),EventKind varchar(32),Status int,SelectedId bigint);
    IF @GridId IN (1021,1022)
    BEGIN
      IF @Operation NOT IN (N'Query',N'Distinct') THROW 51200,'Unsupported diagnostic operation',1;
      INSERT #LogScope SELECT JSON_VALUE(@Context,'$.application'),TRY_CONVERT(datetime2(3),JSON_VALUE(@Context,'$.fromUtc')),
        TRY_CONVERT(datetime2(3),JSON_VALUE(@Context,'$.toUtc')),TRY_CONVERT(bigint,JSON_VALUE(@Context,'$.maxId')),
        JSON_VALUE(@Context,'$.module'),JSON_VALUE(@Context,'$.source'),JSON_VALUE(@Context,'$.search'),
        TRY_CONVERT(int,JSON_VALUE(@Context,'$.userId')),JSON_VALUE(@Context,'$.level'),JSON_VALUE(@Context,'$.eventKind'),
        TRY_CONVERT(int,JSON_VALUE(@Context,'$.status')),TRY_CONVERT(bigint,JSON_VALUE(@Context,'$.selectedId'));
      IF NOT EXISTS(SELECT 1 FROM #LogScope WHERE Application IS NOT NULL AND MaxId>=0 AND
          ((@GridId=1021 AND FromUtc<ToUtc AND DATEDIFF_BIG(second,FromUtc,ToUtc)<=2678400) OR (@GridId=1022 AND SelectedId>0)))
        THROW 51201,'Invalid diagnostic query context',1;
      IF @GridId=1022 AND NOT EXISTS(SELECT 1 FROM dbo.ApplicationLogs l JOIN #LogScope s ON l.ApplicationLogId=s.SelectedId AND l.Application=s.Application)
        THROW 51741,'The selected log event is no longer available',1;
      IF TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.PageSize'))>100 THROW 51208,'Invalid diagnostic page size',1;
    END;
    DECLARE @Page int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.PageNumber'));
    DECLARE @Size int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.PageSize'));
    IF @Operation=N'Query' AND (@Page IS NULL OR @Page<1 OR @Size IS NULL OR @Size NOT BETWEEN 1 AND 250)
     THROW 51208,'Invalid pagination',1;
    IF @Page IS NULL SET @Page=1;
    IF @Size IS NULL SET @Size=25;
    IF @Operation=N'Export' AND JSON_VALUE(@RequestJson,'$.Format')<>N'csv' THROW 51209,'CSV only',1;
    DECLARE @DistinctId int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.ColumnId'));
    IF @Operation=N'Distinct' AND NOT EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=@DistinctId AND ColumnId<>@RowId)
     THROW 51210,'Unapproved distinct ColumnId',1;

    -- 04. Resolve ordered visible columns (explicit > user preference > default).
    CREATE TABLE #Effective (Ord int NOT NULL PRIMARY KEY,ColumnId int NOT NULL UNIQUE);
    DECLARE @Explicit nvarchar(max)=JSON_QUERY(@RequestJson,'$.ColumnIds');
    DECLARE @Selected nvarchar(max),@Stored nvarchar(max);
    SELECT @Stored=JSON_QUERY(PreferenceJson,'$.VisibleColumnIds') FROM dbo.AppGridUserPreferences
     WHERE GridId=@GridId AND UserId=@UserId;
    IF @Explicit IS NOT NULL SET @Selected=@Explicit;
    ELSE IF @Stored IS NOT NULL AND (SELECT COUNT(*) FROM OPENJSON(@Stored))>0
     AND (SELECT COUNT(*) FROM OPENJSON(@Stored))=(SELECT COUNT(DISTINCT TRY_CONVERT(int,value)) FROM OPENJSON(@Stored))
     AND NOT EXISTS(
      SELECT 1 FROM OPENJSON(@Stored) p WHERE TRY_CONVERT(int,p.value) IS NULL OR
       NOT EXISTS(SELECT 1 FROM #Allowed a WHERE a.ColumnId=TRY_CONVERT(int,p.value) AND a.ColumnId<>@RowId))
      SET @Selected=@Stored;
    ELSE SET @Selected=NULL;
    IF @Selected IS NULL
     INSERT #Effective(Ord,ColumnId)
      SELECT ROW_NUMBER() OVER(ORDER BY ColumnOrder,ColumnId),ColumnId
      FROM #Allowed WHERE IsHidden=0 AND ColumnId<>@RowId;
    ELSE
    BEGIN
     IF EXISTS(SELECT 1 FROM OPENJSON(@Selected) WHERE type<>2 OR TRY_CONVERT(int,value) IS NULL
       OR NOT EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=TRY_CONVERT(int,value) AND ColumnId<>@RowId))
      THROW 51211,'Unapproved selected ColumnId',1;
     IF (SELECT COUNT(1) FROM OPENJSON(@Selected))<>(SELECT COUNT(DISTINCT TRY_CONVERT(int,value)) FROM OPENJSON(@Selected))
      THROW 51212,'Duplicate selected ColumnId',1;
     INSERT #Effective(Ord,ColumnId) SELECT TRY_CONVERT(int,[key])+1,TRY_CONVERT(int,value) FROM OPENJSON(@Selected);
    END;
    IF NOT EXISTS(SELECT 1 FROM #Effective) THROW 51213,'Select at least one column',1;

    -- 05. Build schema from approved metadata and effective visibility.
    DECLARE @SchemaCols nvarchar(max),@Schema nvarchar(max),@Include bit=IIF(JSON_VALUE(@RequestJson,'$.IncludeSchema')=N'true',1,0);
    SELECT @SchemaCols=ISNULL((
     SELECT @GridId AS GridId,a.ColumnId,a.ColumnHeader,a.DataType,
      COALESCE(e.Ord,0) AS ColumnOrder,
      CAST(IIF(a.ColumnId=@RowId,1,0) AS bit) AS IsHidden,
      a.Searchable,a.IsLink AS isLink,
      IIF(a.ColumnId=@RowId OR a.IsLink=0,NULL,@OpenTabId) AS openTab,
      a.DisplayType AS displayType,a.RendererKey AS rendererKey,
      a.ColumnWidth AS width,a.MinWidth AS minWidth,a.Align AS align,
      a.HeaderAlignment AS headerAlignment,a.Pinned AS pinned,
      JSON_QUERY(a.OptionsJson) AS options,
      a.ValueKind AS valueKind, JSON_QUERY(a.FormatJson) AS format
     FROM #Allowed a LEFT JOIN #Effective e ON e.ColumnId=a.ColumnId
     WHERE a.ColumnId=@RowId OR e.ColumnId IS NOT NULL
     ORDER BY IIF(a.ColumnId=@RowId,0,1),e.Ord
     FOR JSON PATH),N'[]');
    SELECT @Schema=(SELECT @RowId AS RowIdColumnId,JSON_QUERY(@SchemaCols) AS Columns FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);

    -- All approved columns are projected, not merely visible: hidden filter/sort references work.
    -- ============================================
    -- 06. Fixed physical sources (never supplied by the client).
    -- ============================================
    DECLARE @Projection nvarchar(max),@From nvarchar(max);
    IF @Mode='Standard'
    BEGIN
        SET @From=N' FROM dbo.'+QUOTENAME(@TableName)+N' AS r ';
        IF @SoftDelete IS NOT NULL SET @From+=N' WHERE r.'+QUOTENAME(@SoftDelete)+N'=0 ';
    END
    ELSE
    SET @From=CASE @GridId
      WHEN 1030 THEN N' FROM dbo.DocumentVersionRecords AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId '
      WHEN 1031 THEN N' FROM dbo.Documents AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId AND r.IsDeleted=1 '
      WHEN 1032 THEN N' FROM dbo.ProfileVersionRecords AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId '
      WHEN 1003 THEN N' FROM dbo.Phones AS r WHERE r.isDeleted=0 '
      WHEN 1004 THEN N' FROM dbo.Addresses AS r WHERE r.isDeleted=0 AND EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners o WHERE o.EntityTypeId=r.entityTypeId AND o.EntityId=r.entityId AND o.AddressDirectory=1) '
      WHEN 1005 THEN N' FROM dbo.Phones AS r WHERE r.employeeId=TRY_CONVERT(int,@EmployeeId) AND r.isDeleted=0 '
      WHEN 1006 THEN N' FROM dbo.Addresses AS r WHERE r.entityTypeId=@EntityTypeId AND r.entityId=@EmployeeId AND r.isDeleted=0 '
      WHEN 1007 THEN N' FROM dbo.AppChoices AS r WHERE r.IsDeleted=0 AND r.GroupId=@GroupId '
      WHEN 1008 THEN N' FROM dbo.AppChoices AS r WHERE r.IsDeleted=0 '
      WHEN 1009 THEN N' FROM dbo.AppChoicesGroups AS r WHERE r.IsDeleted=0 '
      WHEN 1024 THEN N' FROM dbo.Users AS r '
      WHEN 1025 THEN N' FROM dbo.Roles AS r '
      WHEN 1026 THEN N' FROM dbo.UserSessionRecords AS r WHERE r.UserId=@GroupId '
      WHEN 1027 THEN N' FROM dbo.UserAccountActivity AS r WHERE r.TargetUserId=@GroupId '
      WHEN 1028 THEN N' FROM dbo.UserRoleAssignments AS r WHERE r.UserId=@GroupId '
      WHEN 1029 THEN N' FROM dbo.UserRoleAssignments AS r WHERE r.RoleId=@GroupId '
      WHEN 1016 THEN N' FROM dbo.Employee AS r WHERE r.IsActive=1 '
      WHEN 1017 THEN N' FROM dbo.State AS r WHERE r.CountryId=@GroupId AND r.IsActive=1 '
      WHEN 1018 THEN N' FROM dbo.City AS r WHERE r.StateId=@GroupId AND r.IsActive=1 '
      WHEN 1019 THEN N' FROM dbo.Documents AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId AND r.IsDeleted=0 '
      WHEN 1020 THEN N' FROM dbo.Notes AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId AND r.IsDeleted=0 '
      WHEN 1033 THEN N' FROM dbo.NotificationUserState(@GroupId,SYSUTCDATETIME()) r WHERE r.State NOT IN (''Resolved'',''Closed'',''Expired'',''Postponed'') '
      WHEN 1034 THEN N' FROM dbo.NotificationUserState(@GroupId,SYSUTCDATETIME()) r WHERE r.State=''ActionRequired'' '
      WHEN 1035 THEN N' FROM dbo.NotificationUserState(@GroupId,SYSUTCDATETIME()) r WHERE r.State=''Postponed'' '
      WHEN 1036 THEN N' FROM dbo.NotificationUserState(@GroupId,SYSUTCDATETIME()) r WHERE (r.ReadUtc IS NOT NULL AND r.State NOT IN (''ActionRequired'',''Postponed'')) OR r.State IN (''Resolved'',''Closed'',''Expired'') '
      WHEN 1037 THEN N' FROM dbo.NotificationPublishedGridRows r '
      WHEN 1038 THEN N' FROM dbo.NotificationPublishedGridRows r WHERE r.SenderUserId=@GroupId '
      WHEN 1039 THEN N' FROM dbo.NotificationAdminRecipientRows r WHERE r.NotificationId=TRY_CONVERT(bigint,@EmployeeId) '
      WHEN 1040 THEN N' FROM dbo.NotificationAdminActivityRows r WHERE r.NotificationId=TRY_CONVERT(bigint,@EmployeeId) '
      WHEN 1041 THEN N' FROM dbo.NotificationAdminRecipientRows r JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId WHERE r.NotificationId=TRY_CONVERT(bigint,@EmployeeId) AND n.SenderUserId=@GroupId '
      WHEN 1021 THEN N' FROM #LogScope s CROSS APPLY dbo.fn_ApplicationLogViewerRows(s.Application,s.FromUtc,s.ToUtc,s.MaxId,s.Module,s.Source,s.Search,s.UserId,s.Level,s.EventKind,s.Status) r '
      WHEN 1022 THEN N' FROM dbo.ApplicationLogs r CROSS JOIN #LogScope s JOIN dbo.ApplicationLogs selected ON selected.ApplicationLogId=s.SelectedId AND selected.Application=s.Application WHERE r.Application=selected.Application AND r.RequestId=selected.RequestId AND NULLIF(selected.RequestId,N'''') IS NOT NULL AND r.ApplicationLogId<=s.MaxId '
    END;
    SELECT @Projection=STRING_AGG(CONVERT(nvarchar(max),
      CASE WHEN @GridId IN (1021,1022) AND ColumnName=N'Message' THEN N'LEFT(r.[Message],240)' ELSE N'r.'+QUOTENAME(ColumnName) END+N' AS '+QUOTENAME(CONVERT(varchar(20),ColumnId))),N',')
      WITHIN GROUP(ORDER BY ColumnId) FROM #Allowed;
    IF @Projection IS NULL OR @From IS NULL THROW 51214,'Missing projection',1;
    DECLARE @Cte nvarchar(max)=N';WITH projected AS (SELECT '+@Projection+@From+N') ';
    DECLARE @Where nvarchar(max)=N'1=1',@Order nvarchar(max)=N'',@Search nvarchar(500)=JSON_VALUE(@RequestJson,'$.Search');
    IF LEN(COALESCE(@Search,N''))>500 THROW 51215,'Search too long',1;
    SET @Search=COALESCE(@Search,N'');
    IF LEN(@Search)>0
    BEGIN
     DECLARE @TextSearch nvarchar(max);
     SELECT @TextSearch=STRING_AGG(CONVERT(nvarchar(max),
       N'CHARINDEX(LOWER(@Search),LOWER(CONVERT(nvarchar(4000),q.'+QUOTENAME(CONVERT(varchar(20),ColumnId))+N'))) > 0'),N' OR ')
      FROM #Allowed WHERE Searchable=1 AND DataType=N'text';
     SET @Where+=N' AND ('+COALESCE(@TextSearch,N'1=0')+N')';
    END;

    -- 07. Compile the safe filter tree; values remain in #RuleParams.
    -- The values are never concatenated into dynamic SQL.
    CREATE TABLE #RuleParams (
     RuleId int NOT NULL PRIMARY KEY,ColumnId int NOT NULL,Operator nvarchar(40) NOT NULL,
     Val nvarchar(max) NULL,Val2 nvarchar(max) NULL,CalendarZone sysname NOT NULL
    );
    CREATE TABLE #Nodes (
     NodeId int IDENTITY(1,1) PRIMARY KEY,ParentId int NULL, ChildOrder int NOT NULL DEFAULT 0,
     IsGroup bit NOT NULL, Comb nvarchar(3) NULL, Raw nvarchar(max) NOT NULL,
     Depth int NOT NULL,Parsed bit NOT NULL DEFAULT 0,Expr nvarchar(max) NULL
    );
    -- Advanced AND/OR for column header filters and the optional module criteria channel.
    DECLARE @Advanced nvarchar(max)=JSON_QUERY(@RequestJson,'$.Filters.Advanced');
    DECLARE @Criteria nvarchar(max)=JSON_QUERY(@RequestJson,'$.Criteria.Advanced');
    IF @Advanced IS NOT NULL INSERT #Nodes(ParentId,IsGroup,Comb,Raw,Depth)
     VALUES(NULL,1,JSON_VALUE(@Advanced,'$.Combinator'),@Advanced,0);
    IF @Criteria IS NOT NULL INSERT #Nodes(ParentId,IsGroup,Comb,Raw,Depth)
     VALUES(NULL,1,JSON_VALUE(@Criteria,'$.Combinator'),@Criteria,0);

    DECLARE @NodeId int,@Raw nvarchar(max),@Depth int;
    WHILE EXISTS(SELECT 1 FROM #Nodes WHERE IsGroup=1 AND Parsed=0)
    BEGIN
     SELECT TOP(1) @NodeId=NodeId,@Raw=Raw,@Depth=Depth FROM #Nodes WHERE IsGroup=1 AND Parsed=0 ORDER BY NodeId;
     IF @Depth>=8 THROW 51216,'Advanced filter nesting too deep',1;
     IF JSON_QUERY(@Raw,'$.Rules') IS NULL OR JSON_VALUE(@Raw,'$.Combinator') NOT IN(N'and',N'or')
      THROW 51217,'Invalid advanced filter group',1;
     INSERT #Nodes(ParentId,ChildOrder,IsGroup,Comb,Raw,Depth)
      SELECT @NodeId,TRY_CONVERT(int,[key]),IIF(JSON_QUERY(value,'$.Rules') IS NULL,0,1),
         JSON_VALUE(value,'$.Combinator'),value,@Depth+1
      FROM OPENJSON(@Raw,'$.Rules');
     UPDATE #Nodes SET Parsed=1 WHERE NodeId=@NodeId;
     IF (SELECT COUNT(1) FROM #Nodes)>200 THROW 51218,'Too many advanced filter rules',1;
    END;

    -- Rule compilation: fold leaves into groups from deepest to root.
    DECLARE @Rules nvarchar(max)=JSON_QUERY(@RequestJson,'$.Filters.Columns');
    IF @Rules IS NOT NULL AND (SELECT COUNT(*) FROM OPENJSON(@Rules))>100 THROW 51219,'Too many column filters',1;
    CREATE TABLE #Selections(ColumnId int NOT NULL PRIMARY KEY,ValuesJson nvarchar(max) NOT NULL);
    DECLARE @FilterColumnId int,@FilterRaw nvarchar(max),@Selection nvarchar(max),@RuleRaw nvarchar(max);
    DECLARE filterCursor CURSOR LOCAL FAST_FORWARD FOR
     SELECT TRY_CONVERT(int,[key]),value FROM OPENJSON(COALESCE(@Rules,N'{}'));
    OPEN filterCursor; FETCH NEXT FROM filterCursor INTO @FilterColumnId,@FilterRaw;
    WHILE @@FETCH_STATUS=0
    BEGIN
     IF @FilterColumnId IS NULL OR NOT EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=@FilterColumnId)
      THROW 51220,'Unapproved column filter',1;
     IF @Operation<>N'Distinct' OR @FilterColumnId<>@DistinctId
     BEGIN
      SET @Selection=JSON_QUERY(@FilterRaw,'$.SelectedValues');
      IF @Selection IS NOT NULL
      BEGIN
       IF EXISTS(SELECT 1 FROM OPENJSON(@Selection) WHERE type NOT IN (0,1,2,3))
        THROW 51221,'Invalid selected values',1;
       IF (SELECT COUNT(*) FROM OPENJSON(@Selection))>500 THROW 51222,'Too many selected values',1;
       INSERT #Selections(ColumnId,ValuesJson) VALUES(@FilterColumnId,@Selection);
      END;
      SET @RuleRaw=JSON_QUERY(@FilterRaw,'$.Rule');
      IF @RuleRaw IS NOT NULL
      BEGIN
       IF TRY_CONVERT(int,JSON_VALUE(@RuleRaw,'$.ColumnId'))<>@FilterColumnId THROW 51238,'Filter key and Rule ColumnId must match',1;
       INSERT #Nodes(ParentId,IsGroup,Raw,Depth) VALUES(NULL,0,@RuleRaw,0);
      END;
     END;
     FETCH NEXT FROM filterCursor INTO @FilterColumnId,@FilterRaw;
    END;
    CLOSE filterCursor;
    DEALLOCATE filterCursor;
    -- Add value-set tests. An empty SelectedValues array is intentionally false.
    SELECT @Where+=N' AND EXISTS(SELECT 1 FROM OPENJSON((SELECT ValuesJson FROM #Selections WHERE ColumnId='
      +CONVERT(varchar(20),s.ColumnId)+N')) j WHERE COALESCE('
      +CASE WHEN a.DataType=N'datetime' THEN N'CONVERT(nvarchar(23),q.'+QUOTENAME(CONVERT(varchar(20),s.ColumnId))+N',126)+N''Z'''
            ELSE N'CONVERT(nvarchar(4000),q.'+QUOTENAME(CONVERT(varchar(20),s.ColumnId))+N')' END
      +N',N'''')=COALESCE(j.value,N''''))'
     FROM #Selections s JOIN #Allowed a ON a.ColumnId=s.ColumnId ORDER BY s.ColumnId;

    DECLARE @RuleType nvarchar(32),@Op nvarchar(40),@Val nvarchar(max),@Val2 nvarchar(max),
            @Id int,@ColumnId int,@Condition nvarchar(max),@CalendarZone sysname,
            @RequestZone nvarchar(128)=JSON_VALUE(@RequestJson,'$.TimeZone');
    DECLARE ruleCursor CURSOR LOCAL FAST_FORWARD FOR
      SELECT NodeId,Raw FROM #Nodes WHERE IsGroup=0 ORDER BY NodeId;
    OPEN ruleCursor;
    FETCH NEXT FROM ruleCursor INTO @Id,@Raw;
    WHILE @@FETCH_STATUS=0
    BEGIN
     SET @ColumnId=TRY_CONVERT(int,JSON_VALUE(@Raw,'$.ColumnId'));
     SET @Op=JSON_VALUE(@Raw,'$.Operator');
     SET @Val=JSON_VALUE(@Raw,'$.Value');
     SET @Val2=JSON_VALUE(@Raw,'$.Value2');
     SET @RuleType=NULL;
     SELECT @RuleType=DataType,
       @CalendarZone=CASE COALESCE(JSON_VALUE(FormatJson,'$.timeZone'), @RequestZone)
         WHEN N'Asia/Kolkata' THEN N'India Standard Time'
         WHEN N'Europe/London' THEN N'GMT Standard Time'
         ELSE N'UTC' END
     FROM #Allowed WHERE ColumnId=@ColumnId;
     IF @RuleType IS NULL OR @Op IS NULL OR @Op NOT IN
     (
      N'contains',N'notContains',N'startsWith',N'endsWith',
      N'equals',N'notEquals',N'gt',N'gte',N'lt',N'lte',
      N'between',N'notBetween',N'isEmpty',N'isNotEmpty',
      N'isTrue',N'isFalse',N'today',N'yesterday',N'tomorrow',
      N'thisWeek',N'lastWeek',N'thisMonth',N'lastMonth',N'thisYear',N'lastYear'
     )
      THROW 51223,'Invalid rule ColumnId/operator',1;
     IF @Op IN (N'contains',N'notContains',N'startsWith',N'endsWith') AND @RuleType<>N'text'
       THROW 51224,'Text-only filter operator',1;
     IF @Op IN(N'isTrue',N'isFalse') AND @RuleType<>N'boolean' THROW 51225,'Boolean-only filter operator',1;
     IF @Op IN(N'today',N'yesterday',N'tomorrow',N'thisWeek',N'lastWeek',N'thisMonth',N'lastMonth',N'thisYear',N'lastYear')
       AND @RuleType NOT IN(N'date',N'datetime') THROW 51226,'Date-only filter operator',1;
     IF @Op IN(N'between',N'notBetween') AND (@Val IS NULL OR @Val2 IS NULL) THROW 51227,'Missing range values',1;
     IF @Op IN(N'equals',N'notEquals',N'gt',N'gte',N'lt',N'lte',N'between',N'notBetween',N'contains',N'notContains',N'startsWith',N'endsWith') AND @Val IS NULL
       THROW 51228,'Missing filter value',1;
     IF @RuleType=N'boolean' AND @Val IS NOT NULL AND LOWER(@Val) NOT IN(N'0',N'1',N'true',N'false') THROW 51229,'Invalid bit filter value',1;
     -- Validate typed values at compile time without ever including them in SQL text.
     IF @RuleType=N'datetime'
     BEGIN
       SET @Val=CONVERT(nvarchar(23),CONVERT(datetime2(3),SWITCHOFFSET(TRY_CONVERT(datetimeoffset(3),@Val),'+00:00')),126);
       SET @Val2=CONVERT(nvarchar(23),CONVERT(datetime2(3),SWITCHOFFSET(TRY_CONVERT(datetimeoffset(3),@Val2),'+00:00')),126);
     END;
     IF @RuleType NOT IN(N'text',N'boolean') AND @Op IN(N'equals',N'notEquals',N'gt',N'gte',N'lt',N'lte',N'between',N'notBetween')
     BEGIN
      IF (@RuleType=N'integer' AND (TRY_CONVERT(bigint,@Val) IS NULL OR (@Op IN(N'between',N'notBetween') AND TRY_CONVERT(bigint,@Val2) IS NULL)))
       OR (@RuleType IN(N'decimal',N'float') AND (TRY_CONVERT(decimal(38,10),@Val) IS NULL OR (@Op IN(N'between',N'notBetween') AND TRY_CONVERT(decimal(38,10),@Val2) IS NULL)))
       OR (@RuleType IN(N'date',N'datetime') AND (TRY_CONVERT(datetime2,@Val) IS NULL OR (@Op IN(N'between',N'notBetween') AND TRY_CONVERT(datetime2,@Val2) IS NULL)))
       OR (@RuleType=N'time' AND (TRY_CONVERT(time,@Val) IS NULL OR (@Op IN(N'between',N'notBetween') AND TRY_CONVERT(time,@Val2) IS NULL)))
        THROW 51231,'Invalid typed filter value',1;
     END;
     INSERT #RuleParams(RuleId,ColumnId,Operator,Val,Val2,CalendarZone)
       VALUES(@Id,@ColumnId,@Op,@Val,@Val2,@CalendarZone);
     -- The function ONLY emits a SQL fragment. User values are read from
     -- #RuleParams inside the parameterized statement, not interpolated.
     SET @Condition=dbo.fn_GridRuleConditionSql(@ColumnId,@Id,@RuleType,@Op);
     UPDATE #Nodes SET Expr=N'('+@Condition+N')' WHERE NodeId=@Id;
     FETCH NEXT FROM ruleCursor INTO @Id,@Raw;
    END;
    CLOSE ruleCursor;
    DEALLOCATE ruleCursor;

    -- Bottom-up group fold ensures arbitrary nested AND/OR within bounded depth.
    WHILE EXISTS(SELECT 1 FROM #Nodes WHERE IsGroup=1 AND Expr IS NULL)
    BEGIN
     SET @NodeId=NULL;
     SELECT TOP(1) @NodeId=NodeId FROM #Nodes n WHERE n.IsGroup=1 AND n.Expr IS NULL
       AND NOT EXISTS(SELECT 1 FROM #Nodes child WHERE child.ParentId=n.NodeId AND child.Expr IS NULL)
      ORDER BY n.Depth DESC,n.NodeId DESC;
     IF @NodeId IS NULL THROW 51232,'Invalid nested filter tree',1;
     DECLARE @Combined nvarchar(max),@Comb nvarchar(3),@GroupSeparator nvarchar(5);
     SELECT @Comb=Comb FROM #Nodes WHERE NodeId=@NodeId;
     SET @GroupSeparator=CASE WHEN @Comb=N'or' THEN N' OR ' ELSE N' AND ' END;
     SELECT @Combined=STRING_AGG(CONVERT(nvarchar(max),Expr),@GroupSeparator) WITHIN GROUP(ORDER BY ChildOrder,NodeId)
      FROM #Nodes WHERE ParentId=@NodeId;
     UPDATE #Nodes SET Expr=N'('+COALESCE(@Combined,N'1=1')+N')' WHERE NodeId=@NodeId;
     SET @NodeId=NULL;
    END;
    SELECT @Where+=N' AND '+Expr FROM #Nodes WHERE ParentId IS NULL ORDER BY NodeId;

    -- 08. Compile stable, allowlisted multi-column sorting.
    -- No raw ORDER BY text from the client is ever accepted.
    DECLARE @SortJson nvarchar(max)=JSON_QUERY(@RequestJson,'$.Sort');
    IF @SortJson IS NOT NULL
    BEGIN
     IF (SELECT COUNT(*) FROM OPENJSON(@SortJson))>32 THROW 51233,'Too many sort rules',1;
     IF EXISTS(SELECT 1 FROM OPENJSON(@SortJson) s WHERE
       TRY_CONVERT(int,JSON_VALUE(s.value,'$.ColumnId')) IS NULL OR
       NOT EXISTS(SELECT 1 FROM #Allowed a WHERE a.ColumnId=TRY_CONVERT(int,JSON_VALUE(s.value,'$.ColumnId')))
       OR JSON_VALUE(s.value,'$.Direction') NOT IN(N'asc',N'desc'))
      THROW 51234,'Invalid sort ColumnId/direction',1;
     IF (SELECT COUNT(1) FROM OPENJSON(@SortJson)) <> (SELECT COUNT(DISTINCT TRY_CONVERT(int,JSON_VALUE(value,'$.ColumnId'))) FROM OPENJSON(@SortJson))
      THROW 51237,'Duplicate sort ColumnId',1;
     SELECT @Order=STRING_AGG(CONVERT(nvarchar(max),N'q.'+QUOTENAME(CONVERT(varchar(20),TRY_CONVERT(int,JSON_VALUE(s.value,'$.ColumnId'))))+N' '+UPPER(JSON_VALUE(s.value,'$.Direction'))),N',')
       WITHIN GROUP(ORDER BY TRY_CONVERT(int,s.[key])) FROM OPENJSON(@SortJson) s;
    END;
    IF @GridId IN (1019,1020) AND NULLIF(@Order,N'') IS NULL
      SET @Order=CASE @GridId WHEN 1019 THEN N'q.[84304] DESC' ELSE N'q.[84403] DESC' END;
    IF @GridId IN (1037,1038) AND NULLIF(@Order,N'') IS NULL SET @Order=N'q.[86301] DESC';
    IF @GridId IN (1033,1034,1035,1036) AND NULLIF(@Order,N'') IS NULL
      SET @Order=N'q.[86201] DESC';
    IF @GridId IN (1021,1022) AND NULLIF(@Order,N'') IS NULL
      SET @Order=CASE WHEN @GridId=1021 THEN N'q.[84502] DESC,q.[84501] DESC' ELSE N'q.[84502] ASC,q.[84501] ASC' END;
    -- Use the stable RowId tie-breaker exactly once. An explicit RowId sort must not
    -- produce duplicate ORDER BY keys (SQL Server rejects duplicated columns).
    IF NOT (@GridId IN (1021,1022,1033,1034,1035,1036,1037,1038) AND NOT EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@SortJson,N'[]')))) AND NOT EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@SortJson,N'[]'))
      WHERE TRY_CONVERT(int,JSON_VALUE(value,'$.ColumnId'))=@RowId)
     SET @Order=COALESCE(NULLIF(@Order,N'')+N',',N'')+N'q.'+QUOTENAME(CONVERT(varchar(20),@RowId))+N' ASC';

    DECLARE @QueryCount bigint=0,@RowsJson nvarchar(max)=N'[]',@Dynamic nvarchar(max),@Skip bigint=(CONVERT(bigint,@Page)-1)*@Size;
    DECLARE @ReturnFields nvarchar(max);
    SELECT @ReturnFields=STRING_AGG(CONVERT(nvarchar(max),
      CASE WHEN a.DataType=N'datetime' THEN
        N'CONVERT(nvarchar(23),q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))+N',126)+N''Z'' AS '
          +QUOTENAME(CONVERT(varchar(20),entries.ColumnId))
      WHEN (a.TableName=N'Employee' AND a.ColumnName=N'RecordedAt')
        OR (@Mode='Standard' AND TYPE_NAME(physicalColumn.system_type_id)=N'datetimeoffset') THEN
        N'CONVERT(varchar(23),CONVERT(datetime2(3),q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))+N'),126)'
          +N'+DATENAME(tzoffset,q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))+N') AS '+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))
      WHEN a.DataType=N'decimal' OR (@Mode='Standard' AND TYPE_NAME(physicalColumn.system_type_id)=N'bigint') OR a.ColumnName IN (N'LargeReferenceNo',N'ApplicationLogId',N'GroupId',N'NotificationId',N'HistoryId') THEN
        N'CONVERT(varchar(48),q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))+N') AS '+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))
      ELSE N'q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId)) END),N',') WITHIN GROUP(ORDER BY Ord)
     FROM (SELECT -1 AS Ord,@RowId AS ColumnId UNION ALL SELECT Ord,ColumnId FROM #Effective) entries
     JOIN #Allowed a ON a.ColumnId=entries.ColumnId
     LEFT JOIN sys.columns physicalColumn ON physicalColumn.object_id=@ObjectId
       AND physicalColumn.name=a.ColumnName;

    -- 09. Execute exactly one requested operation and preserve its JSON shape.
    IF @Operation=N'Query'
    BEGIN
     SET @Dynamic=@Cte+N'SELECT @Cnt=COUNT_BIG(1) FROM projected q WHERE '+@Where+N';'
         +@Cte+N'SELECT @Rows=COALESCE((SELECT '+@ReturnFields+N' FROM projected q WHERE '+@Where
         +N' ORDER BY '+@Order+N' OFFSET @Skip ROWS FETCH NEXT @Take ROWS ONLY FOR JSON PATH, INCLUDE_NULL_VALUES),N''[]'');';
     EXEC sp_executesql @Dynamic,N'@Cnt bigint OUTPUT,@Rows nvarchar(max) OUTPUT,@Search nvarchar(500),@Skip bigint,@Take int,@EmployeeId nvarchar(64),@GroupId int,@EntityTypeId int',
      @Cnt=@QueryCount OUTPUT,@Rows=@RowsJson OUTPUT,@Search=@Search,@Skip=@Skip,@Take=@Size,@EmployeeId=@EmployeeId,@GroupId=@GroupId,@EntityTypeId=@EntityTypeId;
     DECLARE @Pages bigint=IIF(@QueryCount=0,0,1+((@QueryCount-1)/@Size)),@DataJson nvarchar(max);
     SELECT @DataJson=(SELECT @Page AS PageNumber,@Size AS PageSize,@QueryCount AS TotalCount,@Pages AS TotalPages,
       JSON_QUERY(@RowsJson) AS Rows FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     SELECT @ResponseJson=(SELECT @GridId AS GridId,@Version AS SchemaVersion,
       -- JSON_QUERY must be the OUTER expression: CASE(JSON_QUERY(...)) is escaped by FOR JSON.
       JSON_QUERY(CASE WHEN @Include=1 THEN @Schema ELSE NULL END) AS [Schema],
       JSON_QUERY(@DataJson) AS [Data] FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     RETURN;
    END;

    IF @Operation=N'Distinct'
    BEGIN
     DECLARE @DistinctColumn nvarchar(100)=N'q.'+QUOTENAME(CONVERT(varchar(20),@DistinctId));
     DECLARE @DistinctText nvarchar(max)=N'COALESCE('+
       CASE WHEN EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=@DistinctId AND DataType=N'datetime')
         THEN N'CONVERT(nvarchar(23),'+@DistinctColumn+N',126)+N''Z'''
         ELSE N'CONVERT(nvarchar(4000),'+@DistinctColumn+N')' END+N',N'''')',
       @ValuesJson nvarchar(max)=N'[]',@DistinctCount int=0;
     SET @Dynamic=@Cte+N'SELECT @Cnt=COUNT(1) FROM (SELECT DISTINCT '+@DistinctText+N' AS v FROM projected q WHERE '+@Where+N') d;'
         +@Cte+N'SELECT @Vals=ISNULL(N''[''+STRING_AGG(CONVERT(nvarchar(max),NCHAR(34)+STRING_ESCAPE(v,''json'')+NCHAR(34)),N'','') WITHIN GROUP(ORDER BY v)+N'']'',N''[]'')'
         +N' FROM (SELECT TOP(500) '+@DistinctText+N' AS v FROM projected q WHERE '+@Where
         +N' GROUP BY '+@DistinctText+N' ORDER BY v) d;';
     EXEC sp_executesql @Dynamic,N'@Cnt int OUTPUT,@Vals nvarchar(max) OUTPUT,@Search nvarchar(500),@EmployeeId nvarchar(64),@GroupId int,@EntityTypeId int',
        @Cnt=@DistinctCount OUTPUT,@Vals=@ValuesJson OUTPUT,@Search=@Search,@EmployeeId=@EmployeeId,@GroupId=@GroupId,@EntityTypeId=@EntityTypeId;
     SELECT @ResponseJson=(SELECT JSON_QUERY(@ValuesJson) AS [values],@DistinctCount AS [totalDistinct],
       CAST(IIF(@DistinctCount>500,1,0) AS bit) AS [truncated] FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     RETURN;
    END;

    DECLARE @SelectedRows nvarchar(max);
    IF @Operation IN (N'Export',N'ExportRows')
    BEGIN
     SET @SelectedRows=JSON_QUERY(@RequestJson,'$.SelectedRowIds');
     IF @SelectedRows IS NOT NULL
     BEGIN
      IF EXISTS(SELECT 1 FROM OPENJSON(@SelectedRows) WHERE type NOT IN(1,2)) THROW 51235,'Invalid SelectedRowIds',1;
      SET @Where+=N' AND EXISTS(SELECT 1 FROM OPENJSON(@SelectedIds) j WHERE j.value=CONVERT(nvarchar(64),q.'
        +QUOTENAME(CONVERT(varchar(20),@RowId))+N'))';
     END;
    END;

    IF @Operation=N'ExportRows'
    BEGIN
     IF @ExportMaxRows NOT BETWEEN 1 AND 50000 THROW 51236,'Invalid export row limit',1;
     IF @ExportFromUtc IS NOT NULL OR @ExportUntilUtc IS NOT NULL
     BEGIN
      IF @ExportFromUtc IS NULL OR @ExportUntilUtc IS NULL OR @ExportFromUtc>=@ExportUntilUtc
        OR NOT EXISTS (SELECT 1 FROM #Allowed WHERE ColumnId=@ExportDateColumnId AND DataType=N'datetime')
       THROW 51231,'Invalid export date range',1;
      DECLARE @ExportDateField nvarchar(40)=N'q.'+QUOTENAME(CONVERT(varchar(20),@ExportDateColumnId));
      SET @Where+=N' AND '+@ExportDateField+N'>=@FromUtc AND '+@ExportDateField+N'<@UntilUtc';
     END;

     SELECT a.ColumnId,a.ColumnName,a.ColumnHeader,a.DataType
     FROM #Effective e JOIN #Allowed a ON a.ColumnId=e.ColumnId ORDER BY e.Ord;

     DECLARE @ExportFields nvarchar(max),@ReadLimit int=@ExportMaxRows+1;
     SELECT @ExportFields=STRING_AGG(CONVERT(nvarchar(max),N'q.'+QUOTENAME(CONVERT(varchar(20),ColumnId))),N',')
         WITHIN GROUP(ORDER BY Ord) FROM #Effective;
     SET @Dynamic=@Cte+N'SELECT TOP (@Limit) '+@ExportFields+N' FROM projected q WHERE '+@Where+N' ORDER BY '+@Order+N';';
     EXEC sp_executesql @Dynamic,
         N'@Limit int,@SelectedIds nvarchar(max),@Search nvarchar(500),@EmployeeId nvarchar(64),@GroupId int,@EntityTypeId int,@FromUtc datetime2(3),@UntilUtc datetime2(3)',
         @Limit=@ReadLimit,@SelectedIds=@SelectedRows,@Search=@Search,@EmployeeId=@EmployeeId,
         @GroupId=@GroupId,@EntityTypeId=@EntityTypeId,@FromUtc=@ExportFromUtc,@UntilUtc=@ExportUntilUtc;
     RETURN;
    END;

    IF @Operation=N'Export'
    BEGIN
     DECLARE @CsvHeader nvarchar(max),@CsvExpr nvarchar(max),@Content nvarchar(max)=N'',@ExportCount bigint=0;
     DECLARE @CsvLineSeparator nvarchar(2)=NCHAR(13)+NCHAR(10);
     SELECT @CsvHeader=STRING_AGG(CONVERT(nvarchar(max),N'"'+REPLACE(CASE WHEN JSON_VALUE(@RequestJson,N'$.UseDisplayHeaders')=N'true'
       THEN COALESCE(NULLIF(JSON_VALUE(@RequestJson,N'$.LocalizedHeaders."' + CONVERT(nvarchar(20),a.ColumnId) + N'"'),N''),a.ColumnHeader)
       ELSE a.ColumnName END,N'"',N'""')+N'"'),N',') WITHIN GROUP(ORDER BY e.Ord)
      FROM #Effective e JOIN #Allowed a ON a.ColumnId=e.ColumnId;
     SELECT @CsvExpr=STRING_AGG(CONVERT(nvarchar(max),dbo.fn_GridCsvCellSql(e.ColumnId,a.DataType)),N'+N'',''+')
      WITHIN GROUP(ORDER BY e.Ord) FROM #Effective e JOIN #Allowed a ON a.ColumnId=e.ColumnId;
     SET @Dynamic=@Cte+N'SELECT @Cnt=COUNT_BIG(1) FROM projected q WHERE '+@Where+N';'
     +N'IF @Cnt<=50000 BEGIN '+@Cte
     +N'SELECT @Output=COALESCE(STRING_AGG(CONVERT(nvarchar(max),CsvLine) COLLATE DATABASE_DEFAULT,@CsvLineSeparator COLLATE DATABASE_DEFAULT) WITHIN GROUP(ORDER BY rn),N'''')'
     +N' FROM (SELECT ROW_NUMBER() OVER(ORDER BY '+@Order+N') AS rn,'+@CsvExpr+N' AS CsvLine FROM projected q WHERE '+@Where+N') rows; END;';
     EXEC sp_executesql @Dynamic,N'@Cnt bigint OUTPUT,@Output nvarchar(max) OUTPUT,@SelectedIds nvarchar(max),@Search nvarchar(500),@CsvLineSeparator nvarchar(2),@EmployeeId nvarchar(64),@GroupId int,@EntityTypeId int',
      @Cnt=@ExportCount OUTPUT,@Output=@Content OUTPUT,@SelectedIds=@SelectedRows,@Search=@Search,@CsvLineSeparator=@CsvLineSeparator,@EmployeeId=@EmployeeId,@GroupId=@GroupId,@EntityTypeId=@EntityTypeId;
     IF @ExportCount>50000 THROW 51236,'Export row limit exceeded',1;
     DECLARE @Csv nvarchar(max)=NCHAR(65279)+@CsvHeader+IIF(@ExportCount>0,NCHAR(13)+NCHAR(10)+@Content,N'');
     SELECT @ResponseJson=(SELECT @Csv AS [content],N'text/csv;charset=utf-8' AS [mimeType],N'grid-'+CONVERT(nvarchar(10),@GridId)+N'.csv' AS [fileName]
      FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     RETURN;
    END;
END;
GO

-- Source: StoredProcedures/USP_AppChoiceGroupGrid_Execute.sql
-- Scope  : Base
-- Module : USP_AppChoiceGroupGrid_Execute
-- Final definition from source 48.
CREATE OR ALTER PROCEDURE dbo.USP_AppChoiceGroupGrid_Execute
    @Operation nvarchar(20),
    @RequestJson nvarchar(max),
    @UserId int = NULL,
    @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.USP_Grid_ExecuteCore
        @ExpectedGridId = 1007,
        @Operation = @Operation,
        @RequestJson = @RequestJson,
        @UserId = @UserId,
        @ResponseJson = @ResponseJson OUTPUT,
        @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
        @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
END;
GO

-- Source: StoredProcedures/USP_AppChoice_IsUsed.sql
-- Scope  : Integration
-- Module : USP_AppChoice_IsUsed
-- Application-specific reference checks. Keep the contract stable for future metadata-driven validation.
CREATE OR ALTER PROCEDURE dbo.USP_AppChoice_IsUsed
    @GroupId INT,
    @Name NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;

    IF @GroupId IS NULL OR @GroupId <= 0
        OR @Name IS NULL OR LEN(LTRIM(RTRIM(@Name))) = 0
    BEGIN
        SELECT CAST(NULL AS BIT);
        RETURN;
    END;

    SELECT CONVERT(bit, CASE WHEN EXISTS(
        SELECT 1 FROM dbo.Employee e JOIN dbo.AppChoices c
            ON c.Id IN (e.GenderChoiceId,e.StatusChoiceId,e.EmploymentTypeChoiceId,e.SourceChoiceId)
        JOIN dbo.AppChoicesGroups g ON g.Id=c.GroupId
        WHERE c.GroupId=@GroupId AND c.ChoiceName=@Name
    ) OR EXISTS (
        SELECT 1 FROM dbo.Documents d JOIN dbo.AppChoices c ON c.Id=d.DocumentTypeChoiceId
        JOIN dbo.AppChoicesGroups g ON g.Id=c.GroupId
        WHERE c.GroupId=@GroupId AND c.ChoiceName=@Name AND d.IsDeleted=0
    ) THEN 1 ELSE 0 END);
END;
GO

-- Source: StoredProcedures/USP_AppColumnMetadata_Get.sql
-- Scope  : Base
-- Module : USP_AppColumnMetadata_Get
-- Final definition from source 57.
CREATE OR ALTER PROCEDURE dbo.USP_AppColumnMetadata_Get
 @TableId int=NULL
AS
BEGIN
 SET NOCOUNT ON;
 IF @TableId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=@TableId)
  THROW 51057,'Unknown metadata TableId.',1;
 -- A single scalar JSON string; JSON-valued configuration remains string-valued in the wire contract.
 SELECT (SELECT 1 AS [version],JSON_QUERY((SELECT
  JSON_QUERY((SELECT m.TableId,m.ColumnId,m.ColumnName,m.DataType,m.FieldName,m.ColumnHeader,m.LabelKey,m.ControlType,m.ValueKind,
    m.IsRequired,m.[Length],m.[Precision],m.IsReadOnly,m.IsHidden,m.IncludedInForm,m.SourceKey,m.ChoiceGroupId,m.ChoiceValueMode,m.ActionKey
    FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)) AS [core],
  JSON_QUERY(CASE WHEN m.HasExtension=1 THEN (SELECT m.TableId,m.ColumnId,m.ValueAdapterKey,m.Placeholder,m.PlaceholderKey,m.HelpText,m.HelpTextKey,m.[Min],m.[Max],m.[Step],
    m.IsDisabled,m.Clearable,m.Searchable,m.Creatable,m.OptionLoadingMode,m.OptionSearchMode,m.OptionColumnsJson,m.OptionDependsOnJson,m.OptionsJson,m.FormatJson,m.ControlSettingsJson,m.ValidationSettingsJson
    FOR JSON PATH,WITHOUT_ARRAY_WRAPPER) END) AS [extension],
  JSON_QUERY((SELECT m.TableName,m.TableLabel,m.PrimaryKeyColumnId,m.PhysicalObjectType,m.SqlType,m.SqlMaxLengthBytes,m.SqlPrecision,m.SqlScale,m.SqlIsNullable,m.SqlIsIdentity,m.SqlIsComputed,m.SqlDefaultDefinition FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)) AS [physical]
  FROM dbo.vw_AppColumnMetadata m WHERE @TableId IS NULL OR m.TableId=@TableId ORDER BY m.TableId,m.ColumnId FOR JSON PATH)) AS [rows]
 FOR JSON PATH,WITHOUT_ARRAY_WRAPPER) AS MetadataJson;
END;
GO

-- Source: StoredProcedures/USP_AppDropdownOptions_Get.sql
-- Scope  : Integration
-- Module : USP_AppDropdownOptions_Get
-- Final definition from source 53.
CREATE OR ALTER PROCEDURE dbo.USP_AppDropdownOptions_Get
    @Queries nvarchar(max), @ActorId int, @CanManageRoles bit
AS
BEGIN
    SET NOCOUNT ON;
    IF @ActorId IS NULL OR @ActorId <= 0 OR ISJSON(@Queries) <> 1 OR DATALENGTH(@Queries) > 524288
        THROW 51270, 'Invalid options batch.', 1;
    DECLARE @requests TABLE (Ordinal int PRIMARY KEY, RequestKey nvarchar(80) NOT NULL, SourceKey nvarchar(64) NOT NULL,
        Mode nvarchar(10) NOT NULL, ParentId int NULL, SearchText nvarchar(128) NULL, [Limit] int NOT NULL, SelectedValues nvarchar(max) NULL);
    INSERT @requests
    SELECT TRY_CONVERT(int, j.[key]), q.RequestKey, q.SourceKey, q.Mode, q.ParentId, q.SearchText, q.[Limit], q.SelectedValues
    FROM OPENJSON(@Queries) j CROSS APPLY OPENJSON(j.value) WITH (
        RequestKey nvarchar(80) '$.requestKey', SourceKey nvarchar(64) '$.sourceKey', Mode nvarchar(10) '$.mode',
        ParentId int '$.parentId', SearchText nvarchar(128) '$.searchText', [Limit] int '$.limit', SelectedValues nvarchar(max) '$.selectedValues' AS JSON) q;
    IF (SELECT COUNT(*) FROM @requests) NOT BETWEEN 1 AND 32
        OR EXISTS(SELECT RequestKey COLLATE Latin1_General_100_BIN2 FROM @requests GROUP BY RequestKey COLLATE Latin1_General_100_BIN2 HAVING COUNT(*) > 1)
        OR EXISTS(SELECT 1 FROM @requests WHERE SourceKey COLLATE Latin1_General_100_BIN2 NOT IN
            (N'Department',N'Country',N'Skill',N'State',N'StateByCountry',N'City',N'CityByState',N'Currency',N'TimeZone',N'PhoneOwner',N'Role',N'EmployeeManager')
            OR Mode COLLATE Latin1_General_100_BIN2 NOT IN (N'list',N'search',N'resolve')
            OR [Limit] NOT BETWEEN 1 AND 500 OR (Mode <> N'list' AND [Limit] > 100)
            OR (Mode = N'search' AND (SearchText IS NULL OR LEN(SearchText)<2))
            OR (Mode <> N'search' AND SearchText IS NOT NULL)
            OR (Mode = N'resolve' AND (SelectedValues IS NULL OR (SELECT COUNT(*) FROM OPENJSON(SelectedValues)) NOT BETWEEN 1 AND 100))
            OR (Mode <> N'resolve' AND SelectedValues IS NOT NULL)
            OR (ParentId IS NOT NULL AND (ParentId <= 0 OR SourceKey NOT IN (N'State',N'StateByCountry',N'City',N'CityByState')))
            OR (SourceKey IN (N'StateByCountry',N'CityByState') AND ParentId IS NULL)
            OR (SourceKey = N'Role' AND ISNULL(@CanManageRoles,0) <> 1))
        OR (SELECT SUM([Limit]) FROM @requests) > 4000
        THROW 51270, 'Invalid options batch.', 1;
    -- The application passes validated JSON; also reject non-array and noncanonical values at the DB boundary.
    IF EXISTS (SELECT 1 FROM @requests WHERE Mode=N'resolve' AND LEFT(LTRIM(SelectedValues),1)<>N'[')
        OR EXISTS (SELECT 1 FROM @requests r CROSS APPLY OPENJSON(r.SelectedValues) j
            WHERE r.Mode=N'resolve' AND (j.[type] <> CASE WHEN r.SourceKey=N'PhoneOwner' THEN 1 ELSE 2 END
                OR TRY_CONVERT(int,j.value) IS NULL OR TRY_CONVERT(int,j.value)<=0
                OR j.value COLLATE Latin1_General_100_BIN2 <> CONVERT(nvarchar(64),TRY_CONVERT(int,j.value)) COLLATE Latin1_General_100_BIN2
                OR DATALENGTH(j.value)<>DATALENGTH(CONVERT(nvarchar(64),TRY_CONVERT(int,j.value)))))
        THROW 51270, 'Invalid options selected values.', 1;
    DECLARE @result TABLE (Ordinal int PRIMARY KEY, RequestKey nvarchar(80), ItemsJson nvarchar(max));
    DECLARE @i int, @key nvarchar(80), @source nvarchar(64), @mode nvarchar(10), @parent int,
        @search nvarchar(128), @limit int, @selected nvarchar(max), @items nvarchar(max);
    DECLARE requests CURSOR LOCAL FAST_FORWARD FOR SELECT Ordinal,RequestKey,SourceKey,Mode,ParentId,SearchText,[Limit],SelectedValues FROM @requests ORDER BY Ordinal;
    OPEN requests;
    FETCH NEXT FROM requests INTO @i,@key,@source,@mode,@parent,@search,@limit,@selected;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @items = N'[]';
        IF @source = N'Department'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code], CityName AS [cells.cityName]
                FROM dbo.Department WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0 OR CHARINDEX(LOWER(@search),LOWER(CityName)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source = N'Country'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], IsoCode AS [cells.code]
                FROM dbo.Country WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(IsoCode)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source = N'Skill'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code]
                FROM dbo.Skill WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source IN (N'State',N'StateByCountry')
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code], CountryId AS [cells.countryId]
                FROM dbo.State WHERE (@mode = N'resolve' OR IsActive=1) AND (@parent IS NULL OR CountryId=@parent)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source IN (N'City',N'CityByState')
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code], StateId AS [cells.stateId]
                FROM dbo.City WHERE (@mode = N'resolve' OR IsActive=1) AND (@parent IS NULL OR StateId=@parent)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source = N'Currency'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], DisplayName AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], IsoCode AS [cells.code]
                FROM dbo.Currency WHERE IsActive=1
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(DisplayName)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY DisplayName, Id FOR JSON PATH);
        ELSE IF @source = N'TimeZone'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], DisplayName AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], IanaId AS [cells.code]
                FROM dbo.TimeZoneCatalog WHERE IsActive=1
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(DisplayName)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY DisplayName, Id FOR JSON PATH);
        ELSE IF @source = N'PhoneOwner'
            SELECT @items = (SELECT TOP (@limit+1) EmployeeId AS [id], CONVERT(nvarchar(64),EmployeeId) AS [value], CONCAT(FullName,N' (',EmployeeId,N')') AS [displayText], CONVERT(bit,0) AS [disabled]
                FROM dbo.Employee WHERE 1=1
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(CONCAT(FullName,N' (',EmployeeId,N')'))) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=1 AND j.value=CONVERT(nvarchar(64),EmployeeId)))
                ORDER BY FullName, EmployeeId FOR JSON PATH);
        ELSE IF @source = N'Role'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code]
                FROM dbo.Roles WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Description)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source = N'EmployeeManager'
            SELECT @items = (SELECT TOP (@limit+1) EmployeeId AS [id], EmployeeId AS [value], FullName AS [displayText],
                CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], EmployeeCode AS [cells.code]
                FROM dbo.Employee WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(FullName)) > 0 OR CHARINDEX(LOWER(@search),LOWER(EmployeeCode)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),EmployeeId)))
                ORDER BY FullName, EmployeeId FOR JSON PATH);
        INSERT @result VALUES(@i,@key,COALESCE(@items,N'[]'));
        FETCH NEXT FROM requests INTO @i,@key,@source,@mode,@parent,@search,@limit,@selected;
    END;
    CLOSE requests;
    DEALLOCATE requests;
    SELECT RequestKey, ItemsJson FROM @result ORDER BY Ordinal;
END;
GO

-- Source: StoredProcedures/USP_ApplicationLogsGrid_Execute.sql
-- Scope  : Base
-- Module : USP_ApplicationLogsGrid_Execute
-- Final definition from source 44.
CREATE OR ALTER PROCEDURE dbo.USP_ApplicationLogsGrid_Execute
 @Operation nvarchar(20),@RequestJson nvarchar(max),@UserId int=NULL,@ResponseJson nvarchar(max) OUTPUT
AS
BEGIN
 SET NOCOUNT ON;
 DECLARE @GridId int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
 IF @GridId NOT IN (1021,1022) OR @GridId IS NULL THROW 51202,'Unregistered diagnostic GridId',1;
 IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Diagnostic exports are disabled',1;
 EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@GridId,@Operation=@Operation,@RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
END;
GO

-- Source: StoredProcedures/USP_ApplicationLogs_Purge.sql
-- Scope  : Base
-- Module : USP_ApplicationLogs_Purge
-- Final definition from source 36.
CREATE OR ALTER PROCEDURE dbo.USP_ApplicationLogs_Purge
    @Application NVARCHAR(128), @RetentionDays INT = 30, @BatchSize INT = 1000, @MaxBatches INT = 20
AS
BEGIN
    SET NOCOUNT ON;
    IF @Application IS NULL OR LEN(@Application) NOT BETWEEN 1 AND 64
        OR @Application COLLATE Latin1_General_100_BIN2 NOT LIKE N'[A-Z]%'
        OR @Application COLLATE Latin1_General_100_BIN2 LIKE N'%[^A-Z0-9_]%'
        OR DATALENGTH(@Application) <> LEN(@Application) * 2
        OR @Application IN (N'CON', N'PRN', N'AUX', N'NUL', N'COM1', N'COM2', N'COM3', N'COM4', N'COM5', N'COM6', N'COM7', N'COM8', N'COM9', N'LPT1', N'LPT2', N'LPT3', N'LPT4', N'LPT5', N'LPT6', N'LPT7', N'LPT8', N'LPT9')
        OR @RetentionDays IS NULL OR @BatchSize IS NULL OR @MaxBatches IS NULL
        OR @RetentionDays NOT BETWEEN 1 AND 3650 OR @BatchSize NOT BETWEEN 1 AND 10000 OR @MaxBatches NOT BETWEEN 1 AND 100
        THROW 51900, 'Invalid log retention limits.', 1;
    DECLARE @Cutoff DATETIME2(3)=DATEADD(DAY,-@RetentionDays,SYSUTCDATETIME()), @Batch INT=0;
    WHILE @Batch<@MaxBatches
    BEGIN
        DELETE TOP (@BatchSize) FROM dbo.ApplicationLogs WHERE Application=@Application AND CreatedUtc<@Cutoff;
        IF @@ROWCOUNT<@BatchSize BREAK;
        SET @Batch+=1;
    END;
END;
GO

-- Source: StoredProcedures/USP_AttachmentGrid_Execute.sql
-- Scope  : Integration
-- Module : USP_AttachmentGrid_Execute
-- Final definition from source 51.
CREATE OR ALTER PROCEDURE dbo.USP_AttachmentGrid_Execute
 @Operation nvarchar(20),@RequestJson nvarchar(max),@UserId int=NULL,@ResponseJson nvarchar(max) OUTPUT AS
BEGIN
 SET NOCOUNT ON;
 DECLARE @id int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
 IF @id NOT IN(1030,1031,1032) OR @Operation NOT IN(N'Query',N'Chooser',N'Distinct') THROW 51202,'Unsupported attachment grid operation.',1;
 EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@id,@Operation=@Operation,@RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
END;
GO

-- Source: StoredProcedures/USP_EmployeePhonesGrid_Execute.sql
-- Scope  : Project
-- Module : USP_EmployeePhonesGrid_Execute
-- Final definition from source 48.
CREATE OR ALTER PROCEDURE dbo.USP_EmployeePhonesGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=1005, @Operation=@Operation,
        @RequestJson=@RequestJson, @UserId=@UserId, @ResponseJson=@ResponseJson OUTPUT,
        @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
        @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
END;
GO

-- Source: StoredProcedures/USP_Grid_Execute.sql
-- Scope  : Integration
-- Module : USP_Grid_Execute
-- Common entry point. Route keys select reviewed procedures, never arbitrary SQL names.
CREATE OR ALTER PROCEDURE dbo.USP_Grid_Execute
    @Operation nvarchar(20),
    @RequestJson nvarchar(max),
    @UserId int = NULL,
    @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    SET @ResponseJson=NULL;
    IF @Operation IS NULL OR @Operation NOT IN (N'Query',N'Chooser',N'Distinct',N'Export',N'ExportRows')
        THROW 51200,'Unsupported Grid operation',1;
    IF @RequestJson IS NULL OR LEN(@RequestJson)>262144 OR ISJSON(@RequestJson)<>1
        THROW 51201,'Invalid or oversized JSON request',1;
    IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE LOWER([key])=N'gridid')<>1
        OR NOT EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key] COLLATE Latin1_General_100_BIN2=N'GridId'
            AND [type]=2 AND TRY_CONVERT(int,value)>0 AND CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value)
        THROW 51202,'Invalid GridId envelope',1;
    DECLARE @GridId int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
    DECLARE @Mode varchar(16),@Route varchar(40);
    SELECT @Mode=ExecutionMode,@Route=ExecutionRouteKey FROM dbo.AppGrids WHERE GridId=@GridId;
    IF @Mode IS NULL THROW 51202,'Unregistered GridId',1;
    IF @Mode='Standard' AND @Route IS NULL
    BEGIN
        EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@GridId,@Operation=@Operation,
            @RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Mode<>'Specialized' OR @Route IS NULL THROW 51202,'Invalid Grid execution route',1;
    IF @Route='LiveSpecialized' AND @GridId IN (1003,1004,1008,1009,1016,1017,1018,1024,1025,1026,1027,1028,1029)
    BEGIN
        EXEC dbo.USP_LiveApplicationGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='EmployeePhones' AND @GridId IN (1005)
    BEGIN
        EXEC dbo.USP_EmployeePhonesGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='OwnerAddresses' AND @GridId IN (1006)
    BEGIN
        EXEC dbo.USP_OwnerAddressesGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='AppChoiceGroup' AND @GridId IN (1007)
    BEGIN
        EXEC dbo.USP_AppChoiceGroupGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='OwnerDocuments' AND @GridId IN (1019)
    BEGIN
        EXEC dbo.USP_OwnerDocumentsGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='OwnerNotes' AND @GridId IN (1020)
    BEGIN
        EXEC dbo.USP_OwnerNotesGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='Attachment' AND @GridId IN (1030,1031,1032)
    BEGIN
        IF @Operation=N'ExportRows' THROW 51200,'Streaming export is not enabled for this route',1;
        EXEC dbo.USP_AttachmentGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
        RETURN;
    END;
    IF @Route='ApplicationLogs' AND @GridId IN (1021,1022)
    BEGIN
        IF @Operation=N'ExportRows' THROW 51200,'Streaming export is not enabled for this route',1;
        EXEC dbo.USP_ApplicationLogsGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
        RETURN;
    END;
    IF @Route='Notification' AND @GridId IN (1033,1034,1035,1036,1037,1038,1039,1040,1041)
    BEGIN
        IF @Operation=N'ExportRows' THROW 51200,'Streaming export is not enabled for this route',1;
        EXEC dbo.USP_NotificationGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
        RETURN;
    END;
    THROW 51202,'Invalid Grid execution route',1;
END;
GO

-- Source: StoredProcedures/USP_LiveApplicationGrid_Execute.sql
-- Scope  : Integration
-- Module : USP_LiveApplicationGrid_Execute
-- Final definition from source 48.
CREATE OR ALTER PROCEDURE dbo.USP_LiveApplicationGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL, @ExportFromUtc datetime2(3) = NULL, @ExportUntilUtc datetime2(3) = NULL, @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @GridId int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
    IF @GridId IS NULL OR (@GridId NOT IN (1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010, 1011, 1012, 1013, 1014, 1015, 1016, 1017, 1018, 1024, 1025, 1026, 1027, 1028, 1029) AND NOT EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId=@GridId AND ExecutionMode='Standard'))
        THROW 51202,'Unregistered application GridId',1;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@GridId,@Operation=@Operation,
        @RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
        @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
        @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
END;
GO

-- Source: StoredProcedures/USP_NotificationGrid_Execute.sql
-- Scope  : Base
-- Module : USP_NotificationGrid_Execute
CREATE OR ALTER PROCEDURE dbo.USP_NotificationGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @GridId int = TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
    IF @GridId IS NULL OR @GridId NOT IN (1033,1034,1035,1036,1037,1038,1039,1040,1041) THROW 51202,'Unregistered notification GridId',1;
    IF @UserId IS NULL OR @UserId <= 0 THROW 51203,'Authenticated notification account required',1;
    IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@GridId,@Operation=@Operation,
        @RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
END;
GO

-- Source: StoredProcedures/USP_OwnerAddressesGrid_Execute.sql
-- Scope  : Base
-- Module : USP_OwnerAddressesGrid_Execute
-- Final definition from source 48.
CREATE OR ALTER PROCEDURE dbo.USP_OwnerAddressesGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=1006, @Operation=@Operation,
        @RequestJson=@RequestJson, @UserId=@UserId, @ResponseJson=@ResponseJson OUTPUT,
        @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
        @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
END;
GO

-- Source: StoredProcedures/USP_OwnerDocumentsGrid_Execute.sql
-- Scope  : Base
-- Module : USP_OwnerDocumentsGrid_Execute
-- Final definition from source 48.
CREATE OR ALTER PROCEDURE dbo.USP_OwnerDocumentsGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=1019, @Operation=@Operation,
        @RequestJson=@RequestJson, @UserId=@UserId, @ResponseJson=@ResponseJson OUTPUT,
        @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
        @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
END;
GO

-- Source: StoredProcedures/USP_OwnerNotesGrid_Execute.sql
-- Scope  : Base
-- Module : USP_OwnerNotesGrid_Execute
-- Final definition from source 48.
CREATE OR ALTER PROCEDURE dbo.USP_OwnerNotesGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=1020, @Operation=@Operation,
        @RequestJson=@RequestJson, @UserId=@UserId, @ResponseJson=@ResponseJson OUTPUT,
        @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
        @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
END;
GO

-- Source: SeedData/001_SystemRoles.sql
-- Scope  : Base
-- Module : SystemRoles
-- Reserved system role; resolve identity by stable code, not a fixed ID.
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Code=N'ADMIN')
    INSERT dbo.Roles(Code,Name,IsActive,Description)
    VALUES(N'ADMIN',N'Administrator',1,N'Initial system administrator');
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Code COLLATE Latin1_General_100_BIN2=N'ADMIN' AND IsActive=1)
    THROW 51950, 'The reserved ADMIN role must be active.', 1;
GO

-- Source: SeedData/002_AppChoices.sql
-- Scope  : Integration
-- Module : AppChoices
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DECLARE @Groups TABLE(Id INT, GroupKey nvarchar(80), GroupName nvarchar(100));
INSERT @Groups VALUES (1,N'employee-gender',N'Employee Gender'),(2,N'employee-status',N'Employee Status'),
    (3,N'employee-employment-type',N'Employment Type'),(4,N'employee-source',N'Employee Source');
IF EXISTS (SELECT 1 FROM @Groups s JOIN dbo.AppChoicesGroups g ON g.Id=s.Id OR g.GroupKey=s.GroupKey WHERE g.Id<>s.Id OR g.GroupKey<>s.GroupKey)
    THROW 51056, 'AppChoice group identity mismatch.', 1;
SET IDENTITY_INSERT dbo.AppChoicesGroups ON;
INSERT dbo.AppChoicesGroups(Id,GroupKey,GroupName)
SELECT s.Id,s.GroupKey,s.GroupName FROM @Groups s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppChoicesGroups g WHERE g.Id=s.Id);
SET IDENTITY_INSERT dbo.AppChoicesGroups OFF;

DECLARE @Choices TABLE(GroupId INT, ChoiceCode nvarchar(100), ChoiceName nvarchar(200));
INSERT @Choices VALUES (1,N'female',N'Female'),(1,N'male',N'Male'),
    (2,N'active',N'Active'),(2,N'inactive',N'Inactive'),
    (3,N'full-time',N'Full-time'),(3,N'part-time',N'Part-time'),
    (4,N'referral',N'Referral'),(4,N'direct',N'Direct');
INSERT dbo.AppChoices(GroupId,ChoiceCode,ChoiceName)
SELECT s.GroupId,s.ChoiceCode,s.ChoiceName FROM @Choices s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppChoices c WHERE c.GroupId=s.GroupId AND c.ChoiceCode=s.ChoiceCode);
COMMIT TRANSACTION;
GO

-- Source: SeedData/003_EntityTypes.sql
-- Scope  : Integration
-- Module : EntityTypes
IF EXISTS (SELECT 1 FROM dbo.EntityTypes WHERE entityTypeId = 102 AND entityTypeCode <> N'EMP')
    THROW 51041, 'Entity type ID 102 is already assigned to another entity type.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.EntityTypes WHERE entityTypeCode = N'EMP')
    INSERT dbo.EntityTypes (entityTypeId, entityTypeCode, entityTypeName, isActive)
    VALUES (102, N'EMP', N'Employee', 1);


GO

-- Source: SeedData/004_ReferenceMasters.sql
-- Scope  : Base
-- Module : ReferenceMasters
IF NOT EXISTS(SELECT 1 FROM dbo.Currency WHERE IsoCode='INR') INSERT dbo.Currency(IsoCode,DisplayName,Symbol,DecimalPlaces) VALUES('INR',N'Indian Rupee',N'₹',2);
IF NOT EXISTS(SELECT 1 FROM dbo.Currency WHERE IsoCode='GBP') INSERT dbo.Currency(IsoCode,DisplayName,Symbol,DecimalPlaces) VALUES('GBP',N'Pound Sterling',N'£',2);
IF NOT EXISTS(SELECT 1 FROM dbo.TimeZoneCatalog WHERE IanaId=N'Asia/Kolkata') INSERT dbo.TimeZoneCatalog(IanaId,DisplayName) VALUES(N'Asia/Kolkata',N'Asia/Kolkata');
IF NOT EXISTS(SELECT 1 FROM dbo.TimeZoneCatalog WHERE IanaId=N'Europe/London') INSERT dbo.TimeZoneCatalog(IanaId,DisplayName) VALUES(N'Europe/London',N'Europe/London');
GO

-- Source: SeedData/005_GridMetadata.sql
-- Scope  : Integration
-- Module : GridMetadata
INSERT dbo.[AppTables](TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName,IsStandardGridSource)
SELECT s.TableId,s.TableName,s.PrimaryKeyColumnId,s.TableLabel,s.SoftDeleteColumnName,s.IsStandardGridSource FROM (VALUES
    (8320,N'Phones',83201,N'Phone Numbers',N'isDeleted',0),
    (8330,N'Addresses',83301,N'Addresses',N'isDeleted',0),
    (8350,N'AppChoices',83501,N'App Choices',N'IsDeleted',0),
    (8360,N'AppChoicesGroups',83601,N'App Choice Groups',N'IsDeleted',0),
    (8370,N'Employee',83701,N'Employees',NULL,1),
    (8380,N'Department',83801,N'Departments',NULL,1),
    (8390,N'Skill',83901,N'Skills',NULL,1),
    (8400,N'Country',84001,N'Countries',NULL,1),
    (8410,N'State',84101,N'States',NULL,1),
    (8420,N'City',84201,N'Cities',NULL,1)
) s(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName,IsStandardGridSource)
WHERE NOT EXISTS(SELECT 1 FROM dbo.[AppTables] t WHERE t.TableId=s.TableId);
GO
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType)
SELECT s.ColumnId,s.TableId,s.ColumnName,s.DataType FROM (VALUES
    (83201,8320,N'phoneId',N'integer'),
    (83202,8320,N'employeeId',N'integer'),
    (83204,8320,N'fullPhone',N'text'),
    (83203,8320,N'phoneType',N'text'),
    (83205,8320,N'dial',N'boolean'),
    (83206,8320,N'remarks',N'text'),
    (83301,8330,N'addressId',N'integer'),
    (83302,8330,N'entityId',N'text'),
    (83303,8330,N'addressType',N'text'),
    (83304,8330,N'completeAddress',N'text'),
    (83305,8330,N'map',N'boolean'),
    (83402,8330,N'entityTypeId',N'integer'),
    (83501,8350,N'Id',N'text'),
    (83502,8350,N'ChoiceCode',N'text'),
    (83503,8350,N'ChoiceName',N'text'),
    (83504,8350,N'IsActive',N'boolean'),
    (83505,8350,N'Notes',N'text'),
    (83506,8350,N'GroupId',N'integer'),
    (83601,8360,N'Id',N'text'),
    (83602,8360,N'GroupKey',N'text'),
    (83603,8360,N'GroupName',N'text'),
    (83604,8360,N'IsActive',N'boolean'),
    (83701,8370,N'EmployeeId',N'integer'),
    (83702,8370,N'FullName',N'text'),
    (83703,8370,N'EmployeeCode',N'text'),
    (83704,8370,N'Description',N'text'),
    (83705,8370,N'Email',N'text'),
    (83706,8370,N'Phone',N'text'),
    (83707,8370,N'Website',N'text'),
    (83708,8370,N'IsActive',N'boolean'),
    (83709,8370,N'ConsentStatus',N'boolean'),
    (83710,8370,N'Age',N'integer'),
    (83711,8370,N'LargeReferenceNo',N'text'),
    (83712,8370,N'Quantity',N'decimal'),
    (83713,8370,N'SalaryAmount',N'decimal'),
    (83714,8370,N'SalaryCurrencyId',N'integer'),
    (83715,8370,N'GrowthPercent',N'decimal'),
    (83716,8370,N'ApproximateMeasurement',N'float'),
    (83717,8370,N'BirthDate',N'date'),
    (83718,8370,N'WorkStartTime',N'text'),
    (83719,8370,N'MeetingLocalAt',N'text'),
    (83720,8370,N'MeetingTimeZoneId',N'integer'),
    (83721,8370,N'CreatedUtc',N'datetime'),
    (83722,8370,N'RecordedAt',N'text'),
    (83723,8370,N'ExternalGuid',N'text'),
    (83724,8370,N'CustomLabel',N'text'),
    (83725,8370,N'DepartmentId',N'integer'),
    (83726,8370,N'ManagerEmployeeId',N'integer'),
    (83727,8370,N'CountryId',N'integer'),
    (83728,8370,N'StateId',N'integer'),
    (83729,8370,N'CityId',N'integer'),
    (83730,8370,N'GenderChoiceId',N'integer'),
    (83731,8370,N'StatusChoiceId',N'integer'),
    (83732,8370,N'EmploymentTypeChoiceId',N'integer'),
    (83733,8370,N'SourceChoiceId',N'integer'),
    (83734,8370,N'ModifiedUtc',N'datetime'),
    (83801,8380,N'Id',N'integer'),
    (83802,8380,N'Name',N'text'),
    (83803,8380,N'Code',N'text'),
    (83804,8380,N'CityName',N'text'),
    (83805,8380,N'IsActive',N'boolean'),
    (83806,8380,N'CreatedUtc',N'datetime'),
    (83901,8390,N'Id',N'integer'),
    (83902,8390,N'Name',N'text'),
    (83903,8390,N'Code',N'text'),
    (83904,8390,N'IsActive',N'boolean'),
    (84001,8400,N'Id',N'integer'),
    (84002,8400,N'Name',N'text'),
    (84003,8400,N'IsoCode',N'text'),
    (84004,8400,N'IsActive',N'boolean'),
    (84101,8410,N'Id',N'integer'),
    (84102,8410,N'Name',N'text'),
    (84103,8410,N'Code',N'text'),
    (84104,8410,N'CountryId',N'integer'),
    (84105,8410,N'IsActive',N'boolean'),
    (84201,8420,N'Id',N'integer'),
    (84202,8420,N'Name',N'text'),
    (84203,8420,N'Code',N'text'),
    (84204,8420,N'StateId',N'integer'),
    (84205,8420,N'IsActive',N'boolean')
) s(ColumnId,TableId,ColumnName,DataType)
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns t WHERE t.ColumnId=s.ColumnId);
GO
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT s.GridId,s.TableId,s.RowIdColumnId,s.OpenTabId,s.SchemaVersion,s.ExecutionMode,s.ExecutionRouteKey FROM (VALUES
    (1003,8320,83201,1202,1,'Specialized','LiveSpecialized'),
    (1004,8330,83301,1302,1,'Specialized','LiveSpecialized'),
    (1005,8320,83201,NULL,1,'Specialized','EmployeePhones'),
    (1006,8330,83301,NULL,1,'Specialized','OwnerAddresses'),
    (1007,8350,83501,1402,1,'Specialized','AppChoiceGroup'),
    (1008,8350,83501,1402,1,'Specialized','LiveSpecialized'),
    (1009,8360,83601,1502,1,'Specialized','LiveSpecialized'),
    (1010,8370,83701,1002,1,'Standard',NULL),
    (1011,8380,83801,1102,1,'Standard',NULL),
    (1012,8390,83901,1602,1,'Standard',NULL),
    (1013,8400,84001,1702,1,'Standard',NULL),
    (1014,8410,84101,1802,1,'Standard',NULL),
    (1015,8420,84201,1902,1,'Standard',NULL),
    (1016,8370,83701,NULL,1,'Specialized','LiveSpecialized'),
    (1017,8410,84101,NULL,1,'Specialized','LiveSpecialized'),
    (1018,8420,84201,NULL,1,'Specialized','LiveSpecialized')
) s(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids t WHERE t.GridId=s.GridId);
GO
INSERT dbo.AppGridSources(SourceId,GridId,TableId)
SELECT s.SourceId,s.GridId,s.TableId FROM (VALUES
    (1003,1003,8320),
    (1004,1004,8330),
    (1005,1005,8320),
    (1006,1006,8330),
    (1007,1007,8350),
    (1008,1008,8350),
    (1009,1009,8360),
    (1010,1010,8370),
    (1011,1011,8380),
    (1012,1012,8390),
    (1013,1013,8400),
    (1014,1014,8410),
    (1015,1015,8420),
    (1016,1016,8370),
    (1017,1017,8410),
    (1018,1018,8420)
) s(SourceId,GridId,TableId)
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources t WHERE t.SourceId=s.SourceId);
GO
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind)
SELECT s.GridId,s.ColumnId,s.ColumnHeader,s.ColumnOrder,s.IsHidden,s.IsLink,s.DisplayType,s.Searchable,s.ValueKind FROM (VALUES
    (1003,83201,N'Phone ID',0,1,0,N'integer',0,NULL),
    (1003,83202,N'Employee ID',1,0,0,N'integer',0,NULL),
    (1003,83204,N'Phone Number',2,0,1,N'text',1,NULL),
    (1003,83203,N'phone Type',3,0,0,N'text',1,NULL),
    (1003,83205,N'Dial',4,0,0,N'boolean',0,NULL),
    (1003,83206,N'Remarks',5,0,0,N'text',1,NULL),
    (1004,83301,N'Address ID',0,1,0,N'integer',0,NULL),
    (1004,83302,N'Owner ID',1,0,0,N'text',1,NULL),
    (1004,83303,N'address Type',2,0,0,N'text',1,NULL),
    (1004,83304,N'complete Address',3,0,1,N'text',1,NULL),
    (1004,83305,N'Map',4,0,0,N'boolean',0,NULL),
    (1004,83402,N'Owner Type ID',5,1,0,N'integer',0,NULL),
    (1005,83201,N'Phone ID',0,1,0,N'integer',0,NULL),
    (1005,83202,N'Employee ID',1,0,0,N'integer',0,NULL),
    (1005,83204,N'Phone Number',2,0,0,N'text',1,NULL),
    (1005,83203,N'phone Type',3,0,0,N'text',1,NULL),
    (1005,83205,N'Dial',4,0,0,N'boolean',0,NULL),
    (1005,83206,N'Remarks',5,0,0,N'text',1,NULL),
    (1006,83301,N'Address ID',0,1,0,N'integer',0,NULL),
    (1006,83302,N'Owner ID',1,0,0,N'text',1,NULL),
    (1006,83303,N'address Type',2,0,0,N'text',1,NULL),
    (1006,83304,N'complete Address',3,0,0,N'text',1,NULL),
    (1006,83305,N'Map',4,0,0,N'boolean',0,NULL),
    (1006,83402,N'Owner Type ID',5,1,0,N'integer',0,NULL),
    (1007,83501,N'ID',0,1,0,N'text',0,NULL),
    (1007,83502,N'Choice Code',1,0,0,N'text',1,NULL),
    (1007,83503,N'Choice Name',2,0,1,N'text',1,NULL),
    (1007,83504,N'Active',3,0,0,N'boolean',0,NULL),
    (1007,83505,N'Notes',4,0,0,N'text',1,NULL),
    (1007,83506,N'Group ID',5,0,0,N'integer',0,NULL),
    (1008,83501,N'ID',0,1,0,N'text',0,NULL),
    (1008,83502,N'Choice Code',1,0,0,N'text',1,NULL),
    (1008,83503,N'Choice Name',2,0,1,N'text',1,NULL),
    (1008,83504,N'Active',3,0,0,N'boolean',0,NULL),
    (1008,83505,N'Notes',4,0,0,N'text',1,NULL),
    (1008,83506,N'Group ID',5,0,0,N'integer',0,NULL),
    (1009,83601,N'ID',0,1,0,N'text',0,NULL),
    (1009,83602,N'Group Key',1,0,0,N'text',1,NULL),
    (1009,83603,N'Group Name',2,0,1,N'text',1,NULL),
    (1009,83604,N'Active',3,0,0,N'boolean',0,NULL),
    (1010,83701,N'Employee ID',0,1,0,N'integer',0,NULL),
    (1010,83702,N'Employee Name',1,0,1,N'text',1,NULL),
    (1010,83703,N'Employee Code',2,0,0,N'text',1,NULL),
    (1010,83704,N'Description',3,0,0,N'text',1,NULL),
    (1010,83705,N'Email',4,0,0,N'text',1,NULL),
    (1010,83706,N'Phone',5,0,0,N'text',1,NULL),
    (1010,83707,N'Website',6,0,0,N'text',1,NULL),
    (1010,83708,N'Active',7,0,0,N'boolean',0,NULL),
    (1010,83709,N'Consent Status',8,0,0,N'boolean',0,NULL),
    (1010,83710,N'Age',9,1,0,N'integer',0,NULL),
    (1010,83711,N'Large Reference No',10,1,0,N'text',0,NULL),
    (1010,83712,N'Quantity',11,1,0,N'number',0,NULL),
    (1010,83713,N'Salary Amount',12,1,0,N'number',0,NULL),
    (1010,83714,N'Salary Currency ID',13,1,0,N'integer',0,NULL),
    (1010,83715,N'Growth Percent',14,1,0,N'number',0,N'percent'),
    (1010,83716,N'Approximate Measurement',15,1,0,N'number',0,NULL),
    (1010,83717,N'Birth Date',16,1,0,N'date',0,N'day'),
    (1010,83718,N'Work Start Time',17,1,0,N'text',0,NULL),
    (1010,83719,N'Meeting Local At',18,1,0,N'text',0,NULL),
    (1010,83720,N'Meeting Time Zone ID',19,1,0,N'integer',0,NULL),
    (1010,83721,N'Created Utc',20,1,0,N'datetime',0,N'instant'),
    (1010,83722,N'Recorded At',21,1,0,N'text',0,NULL),
    (1010,83723,N'External Guid',22,1,0,N'text',0,NULL),
    (1010,83724,N'Custom Label',23,1,0,N'text',0,NULL),
    (1010,83725,N'Department ID',24,1,0,N'integer',0,NULL),
    (1010,83726,N'Manager Employee ID',25,1,0,N'integer',0,NULL),
    (1010,83727,N'Country ID',26,1,0,N'integer',0,NULL),
    (1010,83728,N'State ID',27,1,0,N'integer',0,NULL),
    (1010,83729,N'City ID',28,1,0,N'integer',0,NULL),
    (1010,83730,N'Gender Choice ID',29,1,0,N'integer',0,NULL),
    (1010,83731,N'Status Choice ID',30,1,0,N'integer',0,NULL),
    (1010,83732,N'Employment Type Choice ID',31,1,0,N'integer',0,NULL),
    (1010,83733,N'Source Choice ID',32,1,0,N'integer',0,NULL),
    (1010,83734,N'Modified Utc',33,1,0,N'datetime',0,N'instant'),
    (1011,83801,N'ID',0,1,0,N'integer',0,NULL),
    (1011,83802,N'Name',1,0,1,N'text',1,NULL),
    (1011,83803,N'Code',2,0,0,N'text',1,NULL),
    (1011,83804,N'City Name',3,0,0,N'text',1,NULL),
    (1011,83805,N'Active',4,0,0,N'boolean',0,NULL),
    (1011,83806,N'Created Utc',5,0,0,N'datetime',0,N'instant'),
    (1012,83901,N'ID',0,1,0,N'integer',0,NULL),
    (1012,83902,N'Name',1,0,1,N'text',1,NULL),
    (1012,83903,N'Code',2,0,0,N'text',1,NULL),
    (1012,83904,N'Active',3,0,0,N'boolean',0,NULL),
    (1013,84001,N'ID',0,1,0,N'integer',0,NULL),
    (1013,84002,N'Name',1,0,1,N'text',1,NULL),
    (1013,84003,N'Iso Code',2,0,0,N'text',1,NULL),
    (1013,84004,N'Active',3,0,0,N'boolean',0,NULL),
    (1014,84101,N'ID',0,1,0,N'integer',0,NULL),
    (1014,84102,N'Name',1,0,1,N'text',1,NULL),
    (1014,84103,N'Code',2,0,0,N'text',1,NULL),
    (1014,84104,N'Country ID',3,0,0,N'integer',0,NULL),
    (1014,84105,N'Active',4,0,0,N'boolean',0,NULL),
    (1015,84201,N'ID',0,1,0,N'integer',0,NULL),
    (1015,84202,N'Name',1,0,1,N'text',1,NULL),
    (1015,84203,N'Code',2,0,0,N'text',1,NULL),
    (1015,84204,N'State ID',3,0,0,N'integer',0,NULL),
    (1015,84205,N'Active',4,0,0,N'boolean',0,NULL),
    (1016,83701,N'Employee ID',0,1,0,N'integer',0,NULL),
    (1016,83702,N'Employee Name',1,0,0,N'text',1,NULL),
    (1016,83703,N'Employee Code',2,0,0,N'text',1,NULL),
    (1017,84101,N'ID',0,1,0,N'integer',0,NULL),
    (1017,84102,N'Name',1,0,0,N'text',1,NULL),
    (1017,84103,N'Code',2,0,0,N'text',1,NULL),
    (1018,84201,N'ID',0,1,0,N'integer',0,NULL),
    (1018,84202,N'Name',1,0,0,N'text',1,NULL),
    (1018,84203,N'Code',2,0,0,N'text',1,NULL)
) s(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind)
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns t WHERE t.GridId=s.GridId AND t.ColumnId=s.ColumnId);
GO

UPDATE dbo.AppGridColumns SET RendererKey=N'choiceName' WHERE GridId=1007 AND ColumnId=83503;
GO

-- Source: SeedData/006_DocumentsNotesMetadata.sql
-- Scope  : Integration
-- Module : DocumentsNotesMetadata
SET XACT_ABORT ON;
BEGIN TRAN;
DECLARE @AppTables TABLE (TableId int,TableName sysname,PrimaryKeyColumnId int,TableLabel nvarchar(100),SoftDeleteColumnName sysname);
INSERT @AppTables VALUES
(8430,N'Documents',84301,N'Documents',N'IsDeleted'),(8440,N'Notes',84401,N'Notes',N'IsDeleted');
IF EXISTS (SELECT t.TableId,t.TableName,t.PrimaryKeyColumnId,t.TableLabel,t.SoftDeleteColumnName FROM dbo.AppTables t JOIN @AppTables s ON t.TableId=s.TableId
    EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables)
    THROW 51831, 'Conflicting AppTables ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName)
SELECT s.TableId,s.TableName,s.PrimaryKeyColumnId,s.TableLabel,s.SoftDeleteColumnName FROM @AppTables s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables t WHERE t.TableId=s.TableId);

DECLARE @AppColumns TABLE (ColumnId int,TableId int,ColumnName sysname,DataType nvarchar(32));
INSERT @AppColumns VALUES
(84301,8430,N'DocumentId',N'integer'),(84302,8430,N'Title',N'text'),(84303,8430,N'DocumentTypeChoiceId',N'integer'),(84304,8430,N'CreatedUtc',N'datetime'),(84305,8430,N'ModifiedUtc',N'datetime'),
(84401,8440,N'NoteId',N'integer'),(84402,8440,N'Subject',N'text'),(84403,8440,N'CreatedUtc',N'datetime'),(84404,8440,N'ModifiedUtc',N'datetime');
IF EXISTS (SELECT t.ColumnId,t.TableId,t.ColumnName,t.DataType FROM dbo.AppColumns t JOIN @AppColumns s ON t.ColumnId=s.ColumnId
    EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns)
    THROW 51831, 'Conflicting AppColumns ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType)
SELECT s.ColumnId,s.TableId,s.ColumnName,s.DataType FROM @AppColumns s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns t WHERE t.ColumnId=s.ColumnId);

DECLARE @AppGrids TABLE (GridId int,TableId int,RowIdColumnId int,OpenTabId int,SchemaVersion int);
INSERT @AppGrids VALUES
(1019,8430,84301,NULL,1),(1020,8440,84401,NULL,1);
IF EXISTS (SELECT t.GridId,t.TableId,t.RowIdColumnId,t.OpenTabId,t.SchemaVersion FROM dbo.AppGrids t JOIN @AppGrids s ON t.GridId=s.GridId
    EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM @AppGrids)
    THROW 51831, 'Conflicting AppGrids ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT s.GridId,s.TableId,s.RowIdColumnId,s.OpenTabId,s.SchemaVersion,'Specialized',CASE s.GridId WHEN 1019 THEN 'OwnerDocuments' ELSE 'OwnerNotes' END FROM @AppGrids s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids t WHERE t.GridId=s.GridId);

DECLARE @AppGridSources TABLE (SourceId int,GridId int,TableId int,ParentSourceId int,RelationId int);
INSERT @AppGridSources VALUES
(1019,1019,8430,NULL,NULL),(1020,1020,8440,NULL,NULL);
IF EXISTS (SELECT t.SourceId,t.GridId,t.TableId,t.ParentSourceId,t.RelationId FROM dbo.AppGridSources t JOIN @AppGridSources s ON t.SourceId=s.SourceId
    EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources)
    THROW 51831, 'Conflicting AppGridSources ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId)
SELECT s.SourceId,s.GridId,s.TableId,s.ParentSourceId,s.RelationId FROM @AppGridSources s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources t WHERE t.SourceId=s.SourceId);

DECLARE @AppGridColumns TABLE (GridId int,ColumnId int,ColumnHeader nvarchar(150),ColumnOrder int,IsHidden bit,IsLink bit,DisplayType nvarchar(32),Searchable bit,ValueKind nvarchar(24));
INSERT @AppGridColumns VALUES
(1019,84301,N'ID',0,1,0,N'integer',0,NULL),(1019,84302,N'Title',1,0,0,N'text',1,NULL),(1019,84303,N'Type',2,0,0,N'integer',0,NULL),(1019,84304,N'Created',3,0,0,N'datetime',0,N'instant'),(1019,84305,N'Modified',4,1,0,N'datetime',0,N'instant'),
(1020,84401,N'ID',0,1,0,N'integer',0,NULL),(1020,84402,N'Subject',1,0,0,N'text',1,NULL),(1020,84403,N'Created',2,0,0,N'datetime',0,N'instant'),(1020,84404,N'Modified',3,1,0,N'datetime',0,N'instant');
IF EXISTS (SELECT t.GridId,t.ColumnId,t.ColumnHeader,t.ColumnOrder,t.IsHidden,t.IsLink,t.DisplayType,t.Searchable,t.ValueKind FROM dbo.AppGridColumns t JOIN @AppGridColumns s ON t.GridId=s.GridId AND t.ColumnId=s.ColumnId
    EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM @AppGridColumns)
    THROW 51831, 'Conflicting AppGridColumns ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind)
SELECT s.GridId,s.ColumnId,s.ColumnHeader,s.ColumnOrder,s.IsHidden,s.IsLink,s.DisplayType,s.Searchable,s.ValueKind FROM @AppGridColumns s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns t WHERE t.GridId=s.GridId AND t.ColumnId=s.ColumnId);

IF EXISTS (SELECT 1 FROM dbo.AppChoicesGroups WHERE (Id=5 OR GroupKey=N'document-type') AND (Id<>5 OR GroupKey<>N'document-type'))
    THROW 51056, 'Document choice group identity mismatch.', 1;
SET IDENTITY_INSERT dbo.AppChoicesGroups ON;
IF NOT EXISTS (SELECT 1 FROM dbo.AppChoicesGroups WHERE Id=5)
    INSERT dbo.AppChoicesGroups(Id,GroupKey,GroupName) VALUES(5,N'document-type',N'Document Type');
SET IDENTITY_INSERT dbo.AppChoicesGroups OFF;
DECLARE @DocumentGroupId INT=5;
INSERT dbo.AppChoices(GroupId,ChoiceCode,ChoiceName)
SELECT @DocumentGroupId,c.Code,c.Label FROM (VALUES (N'general',N'General'),(N'agreement',N'Agreement'),(N'certificate',N'Certificate')) c(Code,Label)
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppChoices WHERE GroupId=@DocumentGroupId AND ChoiceCode=c.Code);
COMMIT;
GO

-- Source: SeedData/007_ToolbarActions.sql
-- Scope  : Integration
-- Module : ToolbarActions
-- Sparse override baseline: legacy positive rows remain explicit Show; absent rows inherit developer registration.
-- IsVisible defaults to 1; use IsVisible=0 for an intentional Hide.
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
SELECT s.ChildTabId,s.SectionId,s.ActionId,s.ActionOrder FROM (VALUES
    (1201,N'',1,0),
    (1201,N'',2,1),
    (1201,N'',3,2),
    (1201,N'',14,3),
    (1201,N'',15,4),
    (1201,N'',101,5),
    (1201,N'',102,6),
    (1201,N'',16,7),
    (1201,N'',103,8),
    (1201,N'',104,9),
    (1202,N'',9,0),
    (1202,N'',105,1),
    (1301,N'',1,0),
    (1301,N'',2,1),
    (1301,N'',3,2),
    (1301,N'',14,3),
    (1301,N'',15,4),
    (1301,N'',101,5),
    (1301,N'',102,6),
    (1301,N'',16,7),
    (1301,N'',103,8),
    (1301,N'',104,9),
    (1302,N'',9,0),
    (1302,N'',105,1),
    (1401,N'',1,0),
    (1401,N'',2,1),
    (1401,N'',3,2),
    (1401,N'',14,3),
    (1401,N'',15,4),
    (1401,N'',101,5),
    (1401,N'',102,6),
    (1401,N'',16,7),
    (1401,N'',103,8),
    (1401,N'',104,9),
    (1402,N'',9,0),
    (1402,N'',105,1),
    (1501,N'',1,0),
    (1501,N'',2,1),
    (1501,N'',3,2),
    (1501,N'',14,3),
    (1501,N'',15,4),
    (1501,N'',101,5),
    (1501,N'',102,6),
    (1501,N'',16,7),
    (1501,N'',103,8),
    (1501,N'',104,9),
    (1502,N'',9,0),
    (1502,N'',105,1),
    (1001,N'',1,0),
    (1001,N'',2,1),
    (1001,N'',3,2),
    (1001,N'',14,3),
    (1001,N'',15,4),
    (1001,N'',101,5),
    (1001,N'',102,6),
    (1001,N'',16,7),
    (1001,N'',103,8),
    (1001,N'',104,9),
    (1002,N'',9,0),
    (1002,N'',105,1),
    (1101,N'',1,0),
    (1101,N'',2,1),
    (1101,N'',3,2),
    (1101,N'',14,3),
    (1101,N'',15,4),
    (1101,N'',101,5),
    (1101,N'',102,6),
    (1101,N'',16,7),
    (1101,N'',103,8),
    (1101,N'',104,9),
    (1102,N'',9,0),
    (1102,N'',105,1),
    (1601,N'',1,0),
    (1601,N'',2,1),
    (1601,N'',3,2),
    (1601,N'',14,3),
    (1601,N'',15,4),
    (1601,N'',101,5),
    (1601,N'',102,6),
    (1601,N'',16,7),
    (1601,N'',103,8),
    (1601,N'',104,9),
    (1602,N'',9,0),
    (1602,N'',105,1),
    (1701,N'',1,0),
    (1701,N'',2,1),
    (1701,N'',3,2),
    (1701,N'',14,3),
    (1701,N'',15,4),
    (1701,N'',101,5),
    (1701,N'',102,6),
    (1701,N'',16,7),
    (1701,N'',103,8),
    (1701,N'',104,9),
    (1702,N'',9,0),
    (1702,N'',105,1),
    (1801,N'',1,0),
    (1801,N'',2,1),
    (1801,N'',3,2),
    (1801,N'',14,3),
    (1801,N'',15,4),
    (1801,N'',101,5),
    (1801,N'',102,6),
    (1801,N'',16,7),
    (1801,N'',103,8),
    (1801,N'',104,9),
    (1802,N'',9,0),
    (1802,N'',105,1),
    (1901,N'',1,0),
    (1901,N'',2,1),
    (1901,N'',3,2),
    (1901,N'',14,3),
    (1901,N'',15,4),
    (1901,N'',101,5),
    (1901,N'',102,6),
    (1901,N'',16,7),
    (1901,N'',103,8),
    (1901,N'',104,9),
    (1902,N'',9,0),
    (1902,N'',105,1),
    (1002,N'employee-phone-numbers',1,0),
    (1002,N'employee-phone-numbers',2,1),
    (1002,N'employee-phone-numbers',3,2),
    (1002,N'employee-phone-numbers',14,3),
    (1002,N'employee-phone-numbers',15,4),
    (1002,N'employee-phone-numbers',101,5),
    (1002,N'employee-phone-numbers',102,6),
    (1002,N'employee-phone-numbers',16,7),
    (1002,N'employee-phone-numbers',104,8),
    (1002,N'postal-addresses',1,0),
    (1002,N'postal-addresses',2,1),
    (1002,N'postal-addresses',3,2),
    (1002,N'postal-addresses',14,3),
    (1002,N'postal-addresses',15,4),
    (1002,N'postal-addresses',101,5),
    (1002,N'postal-addresses',102,6),
    (1002,N'postal-addresses',16,7),
    (1002,N'postal-addresses',104,8),
    (1003,N'employee-documents',1,0),
    (1003,N'employee-documents',2,1),
    (1003,N'employee-documents',14,2),
    (1003,N'employee-documents',15,3),
    (1003,N'employee-documents',101,4),
    (1003,N'employee-documents',102,5),
    (1003,N'employee-documents',16,6),
    (1003,N'employee-documents',103,7),
    (1003,N'employee-documents',104,8),
    (1004,N'employee-notes-list',1,0),
    (1004,N'employee-notes-list',2,1),
    (1004,N'employee-notes-list',14,2),
    (1004,N'employee-notes-list',15,3),
    (1004,N'employee-notes-list',101,4),
    (1004,N'employee-notes-list',102,5),
    (1004,N'employee-notes-list',16,6),
    (1004,N'employee-notes-list',103,7),
    (1004,N'employee-notes-list',104,8),
    (1502,N'group-choices',1,0),
    (1502,N'group-choices',2,1),
    (1502,N'group-choices',3,2),
    (1502,N'group-choices',14,3),
    (1502,N'group-choices',15,4),
    (1502,N'group-choices',101,5),
    (1502,N'group-choices',102,6),
    (1502,N'group-choices',16,7),
    (1502,N'group-choices',104,8)
) s(ChildTabId,SectionId,ActionId,ActionOrder)
WHERE NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions t WHERE t.ChildTabId=s.ChildTabId AND t.SectionId=s.SectionId AND t.ActionId=s.ActionId);
GO
-- Add the download actions after any existing Employee List actions.
-- Preserve the configured IDs and orders established by preceding fresh setup seeds.
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
SELECT 1001,N'',exportAction.ActionId,existing.LastOrder+exportAction.Ordinal
FROM (VALUES (108,1),(109,2),(110,3)) exportAction(ActionId,Ordinal)
CROSS JOIN (
    SELECT COALESCE(MAX(ActionOrder),-1) LastOrder FROM dbo.ToolbarActions WHERE ChildTabId=1001 AND SectionId=N''
) existing
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.ToolbarActions t WHERE t.ChildTabId=1001 AND t.SectionId=N'' AND t.ActionId=exportAction.ActionId
);
GO

-- Source: SeedData/008_AppChoiceTranslations.sql
-- Scope  : Integration
-- Module : AppChoiceTranslations
INSERT dbo.AppChoiceTranslations(AppChoiceId,LanguageCode,DisplayLabel)
    SELECT c.Id,N'hi',v.Caption FROM dbo.AppChoices c
    JOIN (VALUES (1,N'female',N'महिला'),(1,N'male',N'पुरुष'),
        (2,N'active',N'सक्रिय'),(2,N'inactive',N'निष्क्रिय'),
        (3,N'full-time',N'पूर्णकालिक'),(3,N'part-time',N'अंशकालिक'),
        (4,N'referral',N'सिफारिश'),(4,N'direct',N'सीधा'))
        v(GroupId,ChoiceCode,Caption) ON v.GroupId=c.GroupId AND v.ChoiceCode=c.ChoiceCode;

GO

-- Source: SeedData/009_ApplicationHierarchy.sql
-- Scope  : Integration
-- Module : ApplicationHierarchy
-- Generated from client/src/app/metadata/applicationMetadata.json.
-- Regenerate with node scripts/generate-application-metadata-seed.mjs.
SET XACT_ABORT ON;
SET NOCOUNT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @lockResult int;
    EXEC @lockResult = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
    IF @lockResult < 0 THROW 51010, 'Could not lock the application metadata seed.', 1;

    -- AppPages: compare the full seed payload before inserting missing rows.
    DECLARE @AppPages TABLE (
        PageID int NOT NULL PRIMARY KEY,
        PageName nvarchar(128),
        PageTitle nvarchar(200),
        PageKey nvarchar(128),
        PrimaryTableID int,
        ShowInMenu bit,
        SortOrder int,
        IsActive bit
    );
    INSERT @AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive) VALUES
        (1000, N'Employee', N'Employees', N'employees', 8370, 1, 1, 1),
        (1300, N'Addresses', N'Addresses', N'addresses', 8330, 1, 2, 1),
        (1200, N'Phone Numbers', N'Phone Numbers', N'phoneNumbers', 8320, 1, 3, 1),
        (1100, N'Department', N'Departments', N'departments', 8380, 1, 4, 1),
        (1600, N'Skill', N'Skills', N'skills', 8390, 1, 5, 1),
        (1700, N'Country', N'Countries', N'countries', 8400, 1, 6, 1),
        (1800, N'State', N'States', N'states', 8410, 1, 7, 1),
        (1900, N'City', N'Cities', N'cities', 8420, 1, 8, 1),
        (1400, N'App Choices', N'App Choices', N'appChoices', 8350, 0, NULL, 1),
        (1500, N'App Choice Groups', N'App Choice Groups', N'appChoicesGroups', 8360, 0, NULL, 1);

    IF EXISTS (
        SELECT expected.PageID, expected.PageName, expected.PageTitle, expected.PageKey, expected.PrimaryTableID, expected.ShowInMenu, expected.SortOrder, expected.IsActive
        FROM @AppPages expected
        JOIN dbo.AppPages actual ON actual.PageID = expected.PageID
        EXCEPT
        SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM dbo.AppPages
    ) THROW 51011, 'Existing AppPages seed values differ from the manifest.', 1;

    INSERT dbo.AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive)
    SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM @AppPages expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppPages actual WHERE actual.PageID = expected.PageID);

    -- AppTabs: compare the full seed payload before inserting missing rows.
    DECLARE @AppTabs TABLE (
        TabID int NOT NULL PRIMARY KEY,
        TabName nvarchar(128),
        TabTitle nvarchar(200),
        TabType nvarchar(40),
        SortOrder int,
        FormID int,
        GridID int,
        IsVisible bit,
        IsActive bit
    );
    INSERT @AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive) VALUES
        (1001, N'list', N'List', N'List', 1, NULL, 1010, 1, 1),
        (1002, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1003, N'documents', N'Documents', N'Section', 3, NULL, NULL, 1, 1),
        (1004, N'notes', N'Notes', N'Section', 4, NULL, NULL, 1, 1),
        (1101, N'list', N'List', N'List', 1, NULL, 1011, 1, 1),
        (1102, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1201, N'list', N'List', N'List', 1, NULL, 1003, 1, 1),
        (1202, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1301, N'list', N'List', N'List', 1, NULL, 1004, 1, 1),
        (1302, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1401, N'list', N'List', N'List', 1, NULL, 1008, 1, 1),
        (1402, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1501, N'list', N'List', N'List', 1, NULL, 1009, 1, 1),
        (1502, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1601, N'list', N'List', N'List', 1, NULL, 1012, 1, 1),
        (1602, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1701, N'list', N'List', N'List', 1, NULL, 1013, 1, 1),
        (1702, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1801, N'list', N'List', N'List', 1, NULL, 1014, 1, 1),
        (1802, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1901, N'list', N'List', N'List', 1, NULL, 1015, 1, 1),
        (1902, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1);

    IF EXISTS (
        SELECT expected.TabID, expected.TabName, expected.TabTitle, expected.TabType, expected.SortOrder, expected.FormID, expected.GridID, expected.IsVisible, expected.IsActive
        FROM @AppTabs expected
        JOIN dbo.AppTabs actual ON actual.TabID = expected.TabID
        EXCEPT
        SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM dbo.AppTabs
    ) THROW 51012, 'Existing AppTabs seed values differ from the manifest.', 1;

    INSERT dbo.AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive)
    SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM @AppTabs expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppTabs actual WHERE actual.TabID = expected.TabID);

    -- AppSections: compare the full seed payload before inserting missing rows.
    DECLARE @AppSections TABLE (
        SectionID int NOT NULL PRIMARY KEY,
        SectionName nvarchar(128),
        SectionTitle nvarchar(200),
        SectionType nvarchar(40),
        FormID int,
        GridID int,
        SortOrder int,
        IsCollapsible bit,
        DefaultExpanded bit,
        IsVisible bit
    );
    INSERT @AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible) VALUES
        (100201, N'employee-details', N'Employee Details', N'Form', NULL, NULL, 1, 1, 1, 1),
        (100202, N'employee-employment', N'Employment', N'Form', NULL, NULL, 2, 1, 1, 1),
        (100203, N'employee-geography', N'Geography', N'Form', NULL, NULL, 3, 1, 1, 1),
        (100204, N'employee-phone-numbers', N'Phone Numbers', N'Grid', NULL, 1005, 4, 1, 1, 1),
        (100205, N'postal-addresses', N'Postal Addresses', N'Grid', NULL, 1006, 5, 1, 1, 1),
        (100206, N'employee-numerics', N'Numeric Values', N'Form', NULL, NULL, 6, 1, 1, 1),
        (100207, N'employee-files', N'Files', N'Form', NULL, NULL, 7, 1, 1, 1),
        (100208, N'employee-notes', N'Employee Notes', N'Form', NULL, NULL, 8, 1, 0, 1),
        (100209, N'employee-audit', N'Audit and Extra Data', N'Form', NULL, NULL, 9, 1, 0, 1),
        (100301, N'employee-documents', N'Documents', N'Grid', NULL, 1019, 1, 1, 1, 1),
        (100401, N'employee-notes-list', N'Notes', N'Grid', NULL, 1020, 1, 1, 1, 1),
        (110201, N'department-detail', N'Department', N'Form', NULL, NULL, 1, 1, 1, 1),
        (120201, N'phone-detail', N'Phone Detail', N'Form', NULL, NULL, 1, 1, 1, 1),
        (130201, N'address-detail', N'Address Detail', N'Form', NULL, NULL, 1, 1, 1, 1),
        (140201, N'app-choice-detail', N'App Choice Detail', N'Form', NULL, NULL, 1, 0, 1, 1),
        (150201, N'app-choice-group-detail', N'App Choice Group Detail', N'Form', NULL, NULL, 1, 0, 1, 1),
        (150202, N'group-choices', N'Group Choices', N'Grid', NULL, 1007, 2, 1, 1, 1),
        (160201, N'skill-detail', N'Skill', N'Form', NULL, NULL, 1, 1, 1, 1),
        (170201, N'country-detail', N'Country', N'Form', NULL, NULL, 1, 1, 1, 1),
        (180201, N'state-detail', N'State', N'Form', NULL, NULL, 1, 1, 1, 1),
        (190201, N'city-detail', N'City', N'Form', NULL, NULL, 1, 1, 1, 1);

    IF EXISTS (
        SELECT expected.SectionID, expected.SectionName, expected.SectionTitle, expected.SectionType, expected.FormID, expected.GridID, expected.SortOrder, expected.IsCollapsible, expected.DefaultExpanded, expected.IsVisible
        FROM @AppSections expected
        JOIN dbo.AppSections actual ON actual.SectionID = expected.SectionID
        EXCEPT
        SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM dbo.AppSections
    ) THROW 51013, 'Existing AppSections seed values differ from the manifest.', 1;

    INSERT dbo.AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible)
    SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM @AppSections expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppSections actual WHERE actual.SectionID = expected.SectionID);

    -- AppLayoutMappings: compare the full seed payload before inserting missing rows.
    DECLARE @AppLayoutMappings TABLE (
        LayoutID int NOT NULL PRIMARY KEY,
        LayoutType varchar(30),
        ParentLayoutID int,
        PageID int,
        TabID int,
        SectionID int,
        ColumnID int,
        PositionIndex int,
        RowNo int,
        ColumnNo int,
        RowSpan int,
        ColSpan int
    );
    INSERT @AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan) VALUES
        (900001, N'Page', NULL, 1000, NULL, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (900002, N'Page', NULL, 1300, NULL, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (900003, N'Page', NULL, 1200, NULL, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (900004, N'Page', NULL, 1100, NULL, NULL, NULL, 4, NULL, NULL, NULL, NULL),
        (900005, N'Page', NULL, 1600, NULL, NULL, NULL, 5, NULL, NULL, NULL, NULL),
        (900006, N'Page', NULL, 1700, NULL, NULL, NULL, 6, NULL, NULL, NULL, NULL),
        (900007, N'Page', NULL, 1800, NULL, NULL, NULL, 7, NULL, NULL, NULL, NULL),
        (900008, N'Page', NULL, 1900, NULL, NULL, NULL, 8, NULL, NULL, NULL, NULL),
        (900009, N'Page', NULL, 1400, NULL, NULL, NULL, 9, NULL, NULL, NULL, NULL),
        (900010, N'Page', NULL, 1500, NULL, NULL, NULL, 10, NULL, NULL, NULL, NULL),
        (910001, N'Tab', 900001, NULL, 1001, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910002, N'Tab', 900001, NULL, 1002, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910021, N'Tab', 900001, NULL, 1003, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (910022, N'Tab', 900001, NULL, 1004, NULL, NULL, 4, NULL, NULL, NULL, NULL),
        (910003, N'Tab', 900004, NULL, 1101, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910004, N'Tab', 900004, NULL, 1102, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910005, N'Tab', 900003, NULL, 1201, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910006, N'Tab', 900003, NULL, 1202, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910007, N'Tab', 900002, NULL, 1301, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910008, N'Tab', 900002, NULL, 1302, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910009, N'Tab', 900009, NULL, 1401, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910010, N'Tab', 900009, NULL, 1402, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910011, N'Tab', 900010, NULL, 1501, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910012, N'Tab', 900010, NULL, 1502, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910013, N'Tab', 900005, NULL, 1601, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910014, N'Tab', 900005, NULL, 1602, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910015, N'Tab', 900006, NULL, 1701, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910016, N'Tab', 900006, NULL, 1702, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910017, N'Tab', 900007, NULL, 1801, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910018, N'Tab', 900007, NULL, 1802, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910019, N'Tab', 900008, NULL, 1901, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910020, N'Tab', 900008, NULL, 1902, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (920001, N'Row', 910002, NULL, NULL, NULL, NULL, 1, 1, 1, 1, 6),
        (920002, N'Row', 910002, NULL, NULL, NULL, NULL, 2, 1, 7, 1, 6),
        (930001, N'Section', 920001, NULL, NULL, 100201, NULL, 1, NULL, NULL, NULL, NULL),
        (930002, N'Section', 920001, NULL, NULL, 100202, NULL, 2, NULL, NULL, NULL, NULL),
        (930003, N'Section', 920002, NULL, NULL, 100203, NULL, 1, NULL, NULL, NULL, NULL),
        (930004, N'Section', 920002, NULL, NULL, 100204, NULL, 2, NULL, NULL, NULL, NULL),
        (930005, N'Section', 920002, NULL, NULL, 100205, NULL, 3, NULL, NULL, NULL, NULL),
        (930006, N'Section', 920002, NULL, NULL, 100206, NULL, 4, NULL, NULL, NULL, NULL),
        (930007, N'Section', 920002, NULL, NULL, 100207, NULL, 5, NULL, NULL, NULL, NULL),
        (930008, N'Section', 920002, NULL, NULL, 100208, NULL, 6, NULL, NULL, NULL, NULL),
        (930009, N'Section', 920002, NULL, NULL, 100209, NULL, 7, NULL, NULL, NULL, NULL),
        (930020, N'Section', 910021, NULL, NULL, 100301, NULL, 1, NULL, NULL, NULL, NULL),
        (930021, N'Section', 910022, NULL, NULL, 100401, NULL, 1, NULL, NULL, NULL, NULL),
        (930010, N'Section', 910004, NULL, NULL, 110201, NULL, 1, NULL, NULL, NULL, NULL),
        (930011, N'Section', 910006, NULL, NULL, 120201, NULL, 1, NULL, NULL, NULL, NULL),
        (930012, N'Section', 910008, NULL, NULL, 130201, NULL, 1, NULL, NULL, NULL, NULL),
        (930013, N'Section', 910010, NULL, NULL, 140201, NULL, 1, NULL, NULL, NULL, NULL),
        (930014, N'Section', 910012, NULL, NULL, 150201, NULL, 1, NULL, NULL, NULL, NULL),
        (930015, N'Section', 910012, NULL, NULL, 150202, NULL, 2, NULL, NULL, NULL, NULL),
        (930016, N'Section', 910014, NULL, NULL, 160201, NULL, 1, NULL, NULL, NULL, NULL),
        (930017, N'Section', 910016, NULL, NULL, 170201, NULL, 1, NULL, NULL, NULL, NULL),
        (930018, N'Section', 910018, NULL, NULL, 180201, NULL, 1, NULL, NULL, NULL, NULL),
        (930019, N'Section', 910020, NULL, NULL, 190201, NULL, 1, NULL, NULL, NULL, NULL);

    IF EXISTS (
        SELECT expected.LayoutID, expected.LayoutType, expected.ParentLayoutID, expected.PageID, expected.TabID, expected.SectionID, expected.ColumnID, expected.PositionIndex, expected.RowNo, expected.ColumnNo, expected.RowSpan, expected.ColSpan
        FROM @AppLayoutMappings expected
        JOIN dbo.AppLayoutMappings actual ON actual.LayoutID = expected.LayoutID
        EXCEPT
        SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM dbo.AppLayoutMappings
    ) THROW 51014, 'Existing AppLayoutMappings seed values differ from the manifest.', 1;

    INSERT dbo.AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan)
    SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM @AppLayoutMappings expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings actual WHERE actual.LayoutID = expected.LayoutID);

    COMMIT TRANSACTION;
    PRINT 'PASS: application metadata seed matches the manifest.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- Source: SeedData/010_InitialHierarchyVerification.sql
-- Scope  : Integration
-- Module : InitialHierarchyVerification
-- Verify the locked initial Employee metadata snapshot after running 25 and 26.
SET NOCOUNT ON;

IF (SELECT COUNT(*) FROM dbo.AppPages) <> 10
    OR (SELECT COUNT(*) FROM dbo.AppPages WHERE ShowInMenu = 1) <> 8
    OR (SELECT COUNT(*) FROM dbo.AppTabs WHERE TabType = N'List' AND GridID IS NOT NULL) <> 10
    OR (SELECT COUNT(*) FROM dbo.AppTabs WHERE TabType = N'Detail' AND GridID IS NULL) <> 10
    OR (SELECT COUNT(*) FROM dbo.AppTabs WHERE TabType=N'Section' AND GridID IS NULL AND TabID IN (1003,1004)) <> 2
    OR (SELECT COUNT(*) FROM dbo.AppTabs) <> 22
    OR (SELECT COUNT(*) FROM dbo.AppSections) <> 21
    OR EXISTS (SELECT 1 FROM dbo.AppTabs WHERE FormID IS NOT NULL)
    OR EXISTS (SELECT 1 FROM dbo.AppSections WHERE FormID IS NOT NULL)
    THROW 51020, 'Unexpected Employee page, tab or section inventory.', 1;

IF EXISTS (
    SELECT required.SectionID, required.GridID
    FROM (VALUES (100204, 1005), (100205, 1006), (100301, 1019), (100401, 1020), (150202, 1007)) required(SectionID, GridID)
    EXCEPT
    SELECT SectionID, GridID FROM dbo.AppSections WHERE SectionType = N'Grid'
) OR (SELECT COUNT(*) FROM dbo.AppSections WHERE GridID IS NOT NULL OR SectionType = N'Grid') <> 5
    THROW 51021, 'Unexpected Employee section grid bindings.', 1;

IF EXISTS (
    SELECT 1 FROM dbo.AppGrids g
    LEFT JOIN dbo.AppTabs t ON t.TabID = g.OpenTabId
    WHERE g.GridId BETWEEN 1003 AND 1020 AND g.OpenTabId IS NOT NULL AND t.TabID IS NULL
) OR EXISTS (
    SELECT 1 FROM dbo.AppPages p
    LEFT JOIN dbo.AppTables t ON t.TableId = p.PrimaryTableID
    WHERE t.TableId IS NULL
) THROW 51022, 'A baseline table or grid destination binding is unresolved.', 1;

IF (SELECT COUNT(*) FROM dbo.AppLayoutMappings WHERE LayoutType = 'Page') <> 10
    OR (SELECT COUNT(*) FROM dbo.AppLayoutMappings WHERE LayoutType = 'Tab') <> 22
    OR (SELECT COUNT(*) FROM dbo.AppLayoutMappings WHERE LayoutType = 'Section') <> 21
    OR (SELECT COUNT(*) FROM dbo.AppLayoutMappings WHERE LayoutType = 'Row') <> 2
    OR (SELECT COUNT(*) FROM dbo.AppLayoutMappings) <> 55
    THROW 51023, 'Unexpected Employee layout mapping inventory.', 1;

IF EXISTS (
    SELECT 1 FROM dbo.AppLayoutMappings child
    JOIN dbo.AppLayoutMappings parent ON parent.LayoutID = child.ParentLayoutID
    WHERE NOT (
        (parent.LayoutType = 'Page' AND child.LayoutType = 'Tab')
        OR (parent.LayoutType = 'Tab' AND child.LayoutType IN ('Tab', 'Row', 'Section'))
        OR (parent.LayoutType = 'Row' AND child.LayoutType IN ('Row', 'Section', 'Control'))
        OR (parent.LayoutType = 'Section' AND child.LayoutType IN ('Row', 'Control'))
    )
) OR EXISTS (
    SELECT ParentLayoutID, PositionIndex FROM dbo.AppLayoutMappings
    WHERE PositionIndex IS NOT NULL
    GROUP BY ParentLayoutID, PositionIndex HAVING COUNT(*) > 1
) THROW 51024, 'Invalid layout parent type or duplicate sibling position.', 1;

DECLARE @Reachable table (LayoutID int PRIMARY KEY, PageID int NOT NULL, CurrentTabID int NULL);
-- A cycle cannot be reachable from a root in a single-parent tree.
;WITH LayoutTree AS (
    SELECT LayoutID, PageID, TabID AS CurrentTabID
    FROM dbo.AppLayoutMappings WHERE ParentLayoutID IS NULL AND LayoutType = 'Page'
    UNION ALL
    SELECT m.LayoutID, t.PageID, COALESCE(m.TabID, t.CurrentTabID)
    FROM dbo.AppLayoutMappings m
    JOIN LayoutTree t ON t.LayoutID = m.ParentLayoutID
)
INSERT @Reachable SELECT LayoutID, PageID, CurrentTabID FROM LayoutTree
OPTION (MAXRECURSION 0);

IF (SELECT COUNT(*) FROM @Reachable) <> (SELECT COUNT(*) FROM dbo.AppLayoutMappings)
    THROW 51025, 'A layout node is outside the page trees or has cyclic ancestry.', 1;

-- This baseline has one placement per current definition. Verify its owning
-- module and detail tab against the existing navigation ID blocks.
IF EXISTS (
    SELECT 1 FROM @Reachable r
    JOIN dbo.AppLayoutMappings l ON l.LayoutID = r.LayoutID
    WHERE (l.LayoutType = 'Tab' AND l.TabID NOT IN (r.PageID + 1, r.PageID + 2)
            AND NOT (r.PageID = 1000 AND l.TabID IN (1003,1004)))
        OR (l.LayoutType = 'Section' AND (r.CurrentTabID IS NULL
            OR r.CurrentTabID <> l.SectionID / 100
            OR (r.CurrentTabID <> r.PageID + 2 AND NOT (r.PageID = 1000 AND r.CurrentTabID IN (1003,1004)))))
) OR 10 <> (SELECT COUNT(DISTINCT PageID) FROM dbo.AppLayoutMappings WHERE PageID IS NOT NULL)
  OR 22 <> (SELECT COUNT(DISTINCT TabID) FROM dbo.AppLayoutMappings WHERE TabID IS NOT NULL)
  OR 21 <> (SELECT COUNT(DISTINCT SectionID) FROM dbo.AppLayoutMappings WHERE SectionID IS NOT NULL)
    THROW 51026, 'Incorrect definition placement or module ancestry.', 1;

IF EXISTS (
    SELECT expected.LayoutID, expected.ParentLayoutID, expected.TabID, expected.SectionID, expected.PositionIndex
    FROM (VALUES
       (910021,900001,1003,NULL,3), (910022,900001,1004,NULL,4),
       (930020,910021,NULL,100301,1), (930021,910022,NULL,100401,1)
    ) expected(LayoutID,ParentLayoutID,TabID,SectionID,PositionIndex)
    EXCEPT SELECT LayoutID,ParentLayoutID,TabID,SectionID,PositionIndex FROM dbo.AppLayoutMappings
) THROW 51028, 'Unexpected Documents or Notes layout placement.', 1;

IF EXISTS (
    SELECT 1 FROM dbo.AppLayoutMappings a
    JOIN dbo.AppLayoutMappings b ON a.ParentLayoutID = b.ParentLayoutID
        AND a.LayoutID < b.LayoutID AND a.RowNo = b.RowNo
    WHERE a.LayoutType = 'Row' AND b.LayoutType = 'Row'
        AND a.ColumnNo < b.ColumnNo + b.ColSpan AND b.ColumnNo < a.ColumnNo + a.ColSpan
) THROW 51027, 'Employee layout stack coordinates overlap.', 1;

SELECT LayoutType, COUNT(*) AS MappingCount
FROM dbo.AppLayoutMappings GROUP BY LayoutType ORDER BY LayoutType;
PRINT 'PASS: Employee application metadata hierarchy.';

GO

-- Source: SeedData/012_AppSettings.sql
-- Scope  : Base
-- Module : AppSettings
SET XACT_ABORT ON;
BEGIN TRAN;
INSERT dbo.AppSettings(SettingKey, Category, ValueType, DefaultValueJson, IsUserOverridable)
SELECT v.SettingKey, v.Category, v.ValueType, v.DefaultValueJson, 1
FROM (VALUES
    ('ui.language', 'Language', 'string', N'"en"'),
    ('format.date', 'DateTime', 'string', N'"default"'),
    ('format.time', 'DateTime', 'string', N'"default"'),
    ('format.timeZone', 'DateTime', 'string', N'"UTC"'),
    ('grid.density', 'Grid', 'string', N'"normal"'),
    ('grid.cellWrap', 'Grid', 'boolean', N'false'),
    ('grid.horizontalLines', 'Grid', 'boolean', N'true'),
    ('grid.verticalLines', 'Grid', 'boolean', N'true'),
    ('grid.verticalAlign', 'Grid', 'string', N'"top"')
) v(SettingKey, Category, ValueType, DefaultValueJson)
WHERE NOT EXISTS (SELECT 1 FROM dbo.AppSettings s WHERE s.SettingKey=v.SettingKey);
INSERT dbo.AppUserPreferences(UserId, SettingKey, ValueJson)
SELECT l.UserId, 'ui.language', N'"'+STRING_ESCAPE(l.LanguageCode,'json')+N'"'
FROM dbo.UserLanguagePreferences l
WHERE NOT EXISTS (SELECT 1 FROM dbo.AppUserPreferences p WHERE p.UserId=l.UserId AND p.SettingKey='ui.language');
DELETE FROM dbo.UserLanguagePreferences;
COMMIT;
GO

-- Source: SeedData/013_OwnerGridPresentation.sql
-- Scope  : Integration
-- Module : OwnerGridPresentation
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- Assign casing by stable column IDs, including on case-insensitive databases.
UPDATE dbo.AppGridColumns
SET ColumnHeader = N'Phone Type'
WHERE GridId IN (1003, 1005) AND ColumnId = 83203;

UPDATE dbo.AppGridColumns
SET ColumnHeader = N'Address Type'
WHERE GridId IN (1004, 1006) AND ColumnId = 83303;

UPDATE dbo.AppGridColumns
SET ColumnHeader = N'Complete Address'
WHERE GridId IN (1004, 1006) AND ColumnId = 83304;

-- Keep the columns and saved preferences. Only revise default visibility.
UPDATE dbo.AppGridColumns
SET IsHidden = 1
WHERE ((GridId = 1005 AND ColumnId = 83202) OR (GridId = 1006 AND ColumnId = 83302))
  AND IsHidden = 0;

COMMIT TRANSACTION;
GO

-- Source: SeedData/014_NumericAlignment.sql
-- Scope  : Integration
-- Module : NumericAlignment
SET XACT_ABORT ON;
BEGIN TRAN;

INSERT dbo.AppSettings (SettingKey, Category, ValueType, DefaultValueJson, IsUserOverridable)
SELECT 'format.numericAlignment', 'DateTime', 'string', N'"right"', 1
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.AppSettings WITH (UPDLOCK, HOLDLOCK)
    WHERE SettingKey = 'format.numericAlignment'
);

COMMIT;
GO

-- Source: SeedData/015_NotificationSettings.sql
-- Scope  : Base
-- Module : NotificationSettings
INSERT dbo.AppPreferenceDefaultSignal(Id, Revision) VALUES (1, NEWID());
IF NOT EXISTS(SELECT 1 FROM dbo.AppSettings WHERE SettingKey='notification.quietHours')
    INSERT dbo.AppSettings(SettingKey,Category,ValueType,DefaultValueJson,IsUserOverridable)
    VALUES('notification.quietHours','Notification','string',N'"off"',1);

GO

-- Source: SeedData/016_ApplicationLogMetadata.sql
-- Scope  : Base
-- Module : ApplicationLogMetadata
-- Batch 1: read-only diagnostic GridIds. Existing ApplicationLogs PK/storage is preserved.
SET XACT_ABORT ON;
GO
BEGIN TRANSACTION;
DECLARE @AppTables TABLE (TableId int, TableName sysname, PrimaryKeyColumnId int, TableLabel nvarchar(100), SoftDeleteColumnName sysname NULL);
INSERT @AppTables VALUES
(8450,N'ApplicationLogs',84501,N'Application Logs',NULL);
IF EXISTS(SELECT t.TableId,t.TableName,t.PrimaryKeyColumnId,t.TableLabel,t.SoftDeleteColumnName FROM dbo.AppTables t JOIN @AppTables s ON t.TableId=s.TableId EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) SELECT s.TableId,s.TableName,s.PrimaryKeyColumnId,s.TableLabel,s.SoftDeleteColumnName FROM @AppTables s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables t WHERE t.TableId=s.TableId);
DECLARE @AppColumns TABLE (ColumnId int, TableId int, ColumnName sysname, DataType nvarchar(32));
INSERT @AppColumns VALUES
(84501,8450,N'ApplicationLogId',N'integer'),
(84502,8450,N'CreatedUtc',N'datetime'),
(84503,8450,N'Module',N'text'),
(84504,8450,N'EventKind',N'text'),
(84505,8450,N'LogType',N'text'),
(84506,8450,N'Message',N'text'),
(84507,8450,N'StatusCode',N'integer'),
(84508,8450,N'RequestId',N'text'),
(84509,8450,N'UserId',N'integer'),
(84510,8450,N'Source',N'text'),
(84511,8450,N'DurationMs',N'float'),
(84512,8450,N'Outcome',N'text'),
(84513,8450,N'HttpMethod',N'text'),
(84514,8450,N'Route',N'text'),
(84515,8450,N'Severity',N'text'),
(84516,8450,N'Application',N'text');
IF EXISTS(SELECT t.ColumnId,t.TableId,t.ColumnName,t.DataType FROM dbo.AppColumns t JOIN @AppColumns s ON t.ColumnId=s.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT s.ColumnId,s.TableId,s.ColumnName,s.DataType FROM @AppColumns s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns t WHERE t.ColumnId=s.ColumnId);
DECLARE @AppGrids TABLE (GridId int, TableId int, RowIdColumnId int, OpenTabId int, SchemaVersion int);
INSERT @AppGrids VALUES
(1021,8450,84501,2002,2),
(1022,8450,84501,2002,2);
IF EXISTS(SELECT t.GridId,t.TableId,t.RowIdColumnId,t.OpenTabId,t.SchemaVersion FROM dbo.AppGrids t JOIN @AppGrids s ON t.GridId=s.GridId EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM @AppGrids) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT s.GridId,s.TableId,s.RowIdColumnId,s.OpenTabId,s.SchemaVersion,'Specialized','ApplicationLogs' FROM @AppGrids s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids t WHERE t.GridId=s.GridId);
DECLARE @AppGridSources TABLE (SourceId int, GridId int, TableId int, ParentSourceId int, RelationId int);
INSERT @AppGridSources VALUES
(1021,1021,8450,NULL,NULL),
(1022,1022,8450,NULL,NULL);
IF EXISTS(SELECT t.SourceId,t.GridId,t.TableId,t.ParentSourceId,t.RelationId FROM dbo.AppGridSources t JOIN @AppGridSources s ON t.SourceId=s.SourceId EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) SELECT s.SourceId,s.GridId,s.TableId,s.ParentSourceId,s.RelationId FROM @AppGridSources s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources t WHERE t.SourceId=s.SourceId);
DECLARE @AppGridColumns TABLE (GridId int, ColumnId int, ColumnHeader nvarchar(150), ColumnOrder int, IsHidden bit, IsLink bit, DisplayType nvarchar(32), Searchable bit, ValueKind nvarchar(24), RendererKey nvarchar(60), ColumnWidth int);
INSERT @AppGridColumns VALUES
(1021,84501,N'ID',0,1,0,N'integer',0,NULL,NULL,110),
(1021,84502,N'Time',1,0,0,N'datetime',0,N'instant',NULL,180),
(1021,84503,N'Module',2,0,0,N'text',1,NULL,NULL,110),
(1021,84504,N'Event',3,0,0,N'text',0,NULL,N'logEvent',110),
(1021,84505,N'Level',4,0,0,N'text',0,NULL,N'logLevel',110),
(1021,84506,N'Message',5,0,1,N'text',1,NULL,NULL,300),
(1021,84507,N'HTTP',6,0,0,N'integer',0,NULL,N'logHttp',110),
(1021,84508,N'Request ID',7,0,0,N'text',1,NULL,NULL,220),
(1021,84509,N'User ID',8,1,0,N'integer',0,NULL,NULL,110),
(1021,84510,N'Source',9,1,0,N'text',1,NULL,NULL,240),
(1021,84511,N'Duration (ms)',10,1,0,N'float',0,NULL,NULL,110),
(1021,84512,N'Outcome',11,1,0,N'text',0,NULL,N'logOutcome',110),
(1021,84513,N'Method',12,1,0,N'text',0,NULL,NULL,110),
(1021,84514,N'Route',13,1,0,N'text',0,NULL,NULL,110),
(1021,84515,N'Severity',14,1,0,N'text',0,NULL,NULL,110),
(1021,84516,N'Application',15,1,0,N'text',0,NULL,NULL,110),
(1022,84501,N'ID',0,1,0,N'integer',0,NULL,NULL,110),
(1022,84502,N'Time',1,0,0,N'datetime',0,N'instant',NULL,180),
(1022,84503,N'Module',2,0,0,N'text',1,NULL,NULL,110),
(1022,84504,N'Event',3,0,0,N'text',0,NULL,N'logEvent',110),
(1022,84505,N'Level',4,0,0,N'text',0,NULL,N'logLevel',110),
(1022,84506,N'Message',5,0,1,N'text',1,NULL,NULL,300),
(1022,84507,N'HTTP',6,0,0,N'integer',0,NULL,N'logHttp',110),
(1022,84508,N'Request ID',7,1,0,N'text',1,NULL,NULL,220),
(1022,84509,N'User ID',8,1,0,N'integer',0,NULL,NULL,110),
(1022,84510,N'Source',9,0,0,N'text',1,NULL,NULL,240),
(1022,84511,N'Duration (ms)',10,0,0,N'float',0,NULL,NULL,110),
(1022,84512,N'Outcome',11,0,0,N'text',0,NULL,N'logOutcome',110),
(1022,84513,N'Method',12,1,0,N'text',0,NULL,NULL,110),
(1022,84514,N'Route',13,1,0,N'text',0,NULL,NULL,110),
(1022,84515,N'Severity',14,1,0,N'text',0,NULL,NULL,110),
(1022,84516,N'Application',15,1,0,N'text',0,NULL,NULL,110);
IF EXISTS(SELECT t.GridId,t.ColumnId,t.ColumnHeader,t.ColumnOrder,t.IsHidden,t.IsLink,t.DisplayType,t.Searchable,t.ValueKind,t.RendererKey,t.ColumnWidth FROM dbo.AppGridColumns t JOIN @AppGridColumns s ON t.GridId=s.GridId AND t.ColumnId=s.ColumnId EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,RendererKey,ColumnWidth FROM @AppGridColumns) THROW 51831,'Conflicting Application Logs metadata.',1;
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,RendererKey,ColumnWidth) SELECT s.GridId,s.ColumnId,s.ColumnHeader,s.ColumnOrder,s.IsHidden,s.IsLink,s.DisplayType,s.Searchable,s.ValueKind,s.RendererKey,s.ColumnWidth FROM @AppGridColumns s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns t WHERE t.GridId=s.GridId AND t.ColumnId=s.ColumnId);
COMMIT;
GO
-- Application page/tab/section identities.
-- Generated from client/src/app/metadata/applicationMetadata.json.
-- Regenerate with node scripts/generate-application-metadata-seed.mjs.
SET XACT_ABORT ON;
SET NOCOUNT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @lockResult int;
    EXEC @lockResult = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
    IF @lockResult < 0 THROW 51010, 'Could not lock the application metadata seed.', 1;

    -- AppPages: compare the full seed payload before inserting missing rows.
    DECLARE @AppPages TABLE (
        PageID int NOT NULL PRIMARY KEY,
        PageName nvarchar(128),
        PageTitle nvarchar(200),
        PageKey nvarchar(128),
        PrimaryTableID int,
        ShowInMenu bit,
        SortOrder int,
        IsActive bit
    );
    INSERT @AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive) VALUES
        (2000, N'Application Logs', N'Application Logs', N'applicationLogs', 8450, 1, 9, 1);

    IF EXISTS (
        SELECT expected.PageID, expected.PageName, expected.PageTitle, expected.PageKey, expected.PrimaryTableID, expected.ShowInMenu, expected.SortOrder, expected.IsActive
        FROM @AppPages expected
        JOIN dbo.AppPages actual ON actual.PageID = expected.PageID
        EXCEPT
        SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM dbo.AppPages
    ) THROW 51011, 'Existing AppPages seed values differ from the manifest.', 1;

    INSERT dbo.AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive)
    SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM @AppPages expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppPages actual WHERE actual.PageID = expected.PageID);

    -- AppTabs: compare the full seed payload before inserting missing rows.
    DECLARE @AppTabs TABLE (
        TabID int NOT NULL PRIMARY KEY,
        TabName nvarchar(128),
        TabTitle nvarchar(200),
        TabType nvarchar(40),
        SortOrder int,
        FormID int,
        GridID int,
        IsVisible bit,
        IsActive bit
    );
    INSERT @AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive) VALUES
        (2001, N'list', N'List', N'List', 1, NULL, 1021, 1, 1),
        (2002, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1);

    IF EXISTS (
        SELECT expected.TabID, expected.TabName, expected.TabTitle, expected.TabType, expected.SortOrder, expected.FormID, expected.GridID, expected.IsVisible, expected.IsActive
        FROM @AppTabs expected
        JOIN dbo.AppTabs actual ON actual.TabID = expected.TabID
        EXCEPT
        SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM dbo.AppTabs
    ) THROW 51012, 'Existing AppTabs seed values differ from the manifest.', 1;

    INSERT dbo.AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive)
    SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM @AppTabs expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppTabs actual WHERE actual.TabID = expected.TabID);

    -- AppSections: compare the full seed payload before inserting missing rows.
    DECLARE @AppSections TABLE (
        SectionID int NOT NULL PRIMARY KEY,
        SectionName nvarchar(128),
        SectionTitle nvarchar(200),
        SectionType nvarchar(40),
        FormID int,
        GridID int,
        SortOrder int,
        IsCollapsible bit,
        DefaultExpanded bit,
        IsVisible bit
    );
    INSERT @AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible) VALUES
        (200201, N'application-log-information', N'Log Information', N'Form', NULL, NULL, 1, 1, 1, 1),
        (200202, N'application-log-api-request', N'Related API Request', N'Form', NULL, NULL, 2, 1, 1, 1),
        (200203, N'application-log-exception', N'Saved Exception & Context', N'Form', NULL, NULL, 3, 1, 1, 1),
        (200204, N'application-log-timeline', N'Request Timeline', N'Grid', NULL, 1022, 4, 1, 1, 1);

    IF EXISTS (
        SELECT expected.SectionID, expected.SectionName, expected.SectionTitle, expected.SectionType, expected.FormID, expected.GridID, expected.SortOrder, expected.IsCollapsible, expected.DefaultExpanded, expected.IsVisible
        FROM @AppSections expected
        JOIN dbo.AppSections actual ON actual.SectionID = expected.SectionID
        EXCEPT
        SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM dbo.AppSections
    ) THROW 51013, 'Existing AppSections seed values differ from the manifest.', 1;

    INSERT dbo.AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible)
    SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM @AppSections expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppSections actual WHERE actual.SectionID = expected.SectionID);

    -- AppLayoutMappings: compare the full seed payload before inserting missing rows.
    DECLARE @AppLayoutMappings TABLE (
        LayoutID int NOT NULL PRIMARY KEY,
        LayoutType varchar(30),
        ParentLayoutID int,
        PageID int,
        TabID int,
        SectionID int,
        ColumnID int,
        PositionIndex int,
        RowNo int,
        ColumnNo int,
        RowSpan int,
        ColSpan int
    );
    INSERT @AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan) VALUES
        (900011, N'Page', NULL, 2000, NULL, NULL, NULL, 11, NULL, NULL, NULL, NULL),
        (910023, N'Tab', 900011, NULL, 2001, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910024, N'Tab', 900011, NULL, 2002, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (930024, N'Section', 910024, NULL, NULL, 200201, NULL, 1, NULL, NULL, NULL, NULL),
        (930025, N'Section', 910024, NULL, NULL, 200202, NULL, 2, NULL, NULL, NULL, NULL),
        (930026, N'Section', 910024, NULL, NULL, 200203, NULL, 3, NULL, NULL, NULL, NULL),
        (930027, N'Section', 910024, NULL, NULL, 200204, NULL, 4, NULL, NULL, NULL, NULL);

    IF EXISTS (
        SELECT expected.LayoutID, expected.LayoutType, expected.ParentLayoutID, expected.PageID, expected.TabID, expected.SectionID, expected.ColumnID, expected.PositionIndex, expected.RowNo, expected.ColumnNo, expected.RowSpan, expected.ColSpan
        FROM @AppLayoutMappings expected
        JOIN dbo.AppLayoutMappings actual ON actual.LayoutID = expected.LayoutID
        EXCEPT
        SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM dbo.AppLayoutMappings
    ) THROW 51014, 'Existing AppLayoutMappings seed values differ from the manifest.', 1;

    INSERT dbo.AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan)
    SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM @AppLayoutMappings expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings actual WHERE actual.LayoutID = expected.LayoutID);

    COMMIT TRANSACTION;
    PRINT 'PASS: application metadata seed matches the manifest.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- Source: SeedData/018_ApplicationLogNavigation.sql
-- Scope  : Base
-- Module : ApplicationLogNavigation
-- Batch 3: align the existing log List tab's navigation kind with the workspace host.
-- Normalize the Application Logs List navigation after seeding its metadata.
IF NOT EXISTS (SELECT 1 FROM dbo.AppTabs WHERE TabId=2001 AND GridId=1021)
    THROW 51045, 'Application Logs List metadata is required.', 1;
GO
UPDATE dbo.AppTabs SET TabType=N'List' WHERE TabId=2001 AND GridId=1021;
GO

-- Standard read-only Application Logs List toolbar. Search registration remains in module.ts.
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
SELECT 2001,N'',a.ActionId,a.ActionOrder
FROM (VALUES (111,0),(14,1),(15,2),(101,3),(102,4),(106,5),(104,6)) a(ActionId,ActionOrder)
WHERE NOT EXISTS (SELECT 1 FROM dbo.ToolbarActions t WHERE t.ChildTabId=2001 AND t.SectionId=N'' AND t.ActionId=a.ActionId);
GO

-- Source: SeedData/019_UsersRolesMetadata.sql
-- Scope  : Base
-- Module : UsersRolesMetadata
-- Users and Roles basic List/Detail. Seed after the initial navigation metadata.
-- Existing Users credentials, provisioning and sessions are not altered.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF OBJECT_ID(N'dbo.Users',N'U') IS NULL OR COL_LENGTH(N'dbo.Users',N'ActivatedUtc') IS NULL
    OR NOT EXISTS(SELECT 1 FROM dbo.AppTabs WHERE TabId=2001 AND TabType=N'List')
 THROW 51046,'Fresh setup prerequisite missing: Users schema or initial Application Logs List tab.',1;
GO
BEGIN TRY
 BEGIN TRANSACTION;
 DECLARE @lock int;
 EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
 IF @lock<0 THROW 51046,'Could not lock module metadata.',1;
 DECLARE @AppTables TABLE (TableId int NULL,TableName sysname NULL,PrimaryKeyColumnId int NULL,TableLabel nvarchar(100) NULL,SoftDeleteColumnName sysname NULL);
 INSERT @AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) VALUES
 (8470,N'Users',84701,N'Users',NULL),
 (8480,N'Roles',84801,N'Roles',NULL);
 IF EXISTS(SELECT e.TableId,e.TableName,e.PrimaryKeyColumnId,e.TableLabel,e.SoftDeleteColumnName FROM @AppTables e JOIN dbo.AppTables a ON a.TableId=e.TableId EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM dbo.AppTables) THROW 51046,'Conflicting AppTables registration for Users/Roles.',1;
 INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables a WHERE a.TableId=e.TableId);
 DECLARE @AppColumns TABLE (ColumnId int NULL,TableId int NULL,ColumnName sysname NULL,DataType nvarchar(32) NULL);
 INSERT @AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES
 (84701,8470,N'UserId',N'integer'),
 (84702,8470,N'UserCode',N'text'),
 (84703,8470,N'DisplayName',N'text'),
 (84704,8470,N'Email',N'text'),
 (84705,8470,N'IsActive',N'boolean'),
 (84706,8470,N'ActivatedUtc',N'datetime'),
 (84707,8470,N'CreatedUtc',N'datetime'),
 (84801,8480,N'Id',N'integer'),
 (84802,8480,N'Name',N'text'),
 (84803,8480,N'Code',N'text'),
 (84804,8480,N'Description',N'text'),
 (84805,8480,N'IsActive',N'boolean'),
 (84806,8480,N'CreatedUtc',N'datetime');
 IF EXISTS(SELECT e.ColumnId,e.TableId,e.ColumnName,e.DataType FROM @AppColumns e JOIN dbo.AppColumns a ON a.ColumnId=e.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM dbo.AppColumns) THROW 51046,'Conflicting AppColumns registration for Users/Roles.',1;
 INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=e.ColumnId);
 DECLARE @AppGrids TABLE (GridId int NULL,TableId int NULL,RowIdColumnId int NULL,OpenTabId int NULL,SchemaVersion int NULL);
 INSERT @AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion) VALUES
 (1024,8470,84701,2102,1),
 (1025,8480,84801,2202,1);
 IF EXISTS(SELECT e.GridId,e.TableId,e.RowIdColumnId,e.OpenTabId,e.SchemaVersion FROM @AppGrids e JOIN dbo.AppGrids a ON a.GridId=e.GridId EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM dbo.AppGrids) THROW 51046,'Conflicting AppGrids registration for Users/Roles.',1;
 INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,'Specialized','LiveSpecialized' FROM @AppGrids e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=e.GridId);
 DECLARE @AppGridSources TABLE (SourceId int NULL,GridId int NULL,TableId int NULL,ParentSourceId int NULL,RelationId int NULL);
 INSERT @AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) VALUES
 (1024,1024,8470,NULL,NULL),
 (1025,1025,8480,NULL,NULL);
 IF EXISTS(SELECT e.SourceId,e.GridId,e.TableId,e.ParentSourceId,e.RelationId FROM @AppGridSources e JOIN dbo.AppGridSources a ON a.SourceId=e.SourceId EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM dbo.AppGridSources) THROW 51046,'Conflicting AppGridSources registration for Users/Roles.',1;
 INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=e.SourceId);
 DECLARE @AppGridColumns TABLE (GridId int NULL,ColumnId int NULL,ColumnHeader nvarchar(150) NULL,ColumnOrder int NULL,IsHidden bit NULL,IsLink bit NULL,DisplayType nvarchar(32) NULL,Searchable bit NULL,ValueKind nvarchar(24) NULL);
 INSERT @AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES
 (1024,84701,N'User ID',0,1,0,N'integer',0,NULL),
 (1024,84702,N'Login ID',1,0,1,N'text',1,NULL),
 (1024,84703,N'Display name',2,0,0,N'text',1,NULL),
 (1024,84704,N'Email',3,0,0,N'text',0,NULL),
 (1024,84705,N'Active',4,0,0,N'boolean',0,NULL),
 (1024,84706,N'Activated',5,0,0,N'datetime',0,N'instant'),
 (1024,84707,N'Created',6,0,0,N'datetime',0,N'instant'),
 (1025,84801,N'ID',0,1,0,N'integer',0,NULL),
 (1025,84802,N'Name',1,0,1,N'text',1,NULL),
 (1025,84803,N'Code',2,0,0,N'text',1,NULL),
 (1025,84804,N'Description',3,0,0,N'text',1,NULL),
 (1025,84805,N'Active',4,0,0,N'boolean',0,NULL),
 (1025,84806,N'Created',5,0,0,N'datetime',0,N'instant');
 IF EXISTS(SELECT e.GridId,e.ColumnId,e.ColumnHeader,e.ColumnOrder,e.IsHidden,e.IsLink,e.DisplayType,e.Searchable,e.ValueKind FROM @AppGridColumns e JOIN dbo.AppGridColumns a ON a.GridId=e.GridId AND a.ColumnId=e.ColumnId EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM dbo.AppGridColumns) THROW 51046,'Conflicting AppGridColumns registration for Users/Roles.',1;
 INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM @AppGridColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=e.GridId AND a.ColumnId=e.ColumnId);
 COMMIT TRANSACTION;
END TRY
BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
 THROW;
END CATCH;
GO
-- Matching React Page/Tab/Section/Layout manifest. Historical seed26 stays unchanged.
-- Generated from client/src/app/metadata/applicationMetadata.json.
-- Regenerate with node scripts/generate-application-metadata-seed.mjs.
SET XACT_ABORT ON;
SET NOCOUNT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @lockResult int;
    EXEC @lockResult = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
    IF @lockResult < 0 THROW 51010, 'Could not lock the application metadata seed.', 1;

    -- AppPages: compare the full seed payload before inserting missing rows.
    DECLARE @AppPages TABLE (
        PageID int NOT NULL PRIMARY KEY,
        PageName nvarchar(128),
        PageTitle nvarchar(200),
        PageKey nvarchar(128),
        PrimaryTableID int,
        ShowInMenu bit,
        SortOrder int,
        IsActive bit
    );
    INSERT @AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive) VALUES
        (2100, N'User', N'Users', N'users', 8470, 1, 10, 1),
        (2200, N'Role', N'Roles', N'roles', 8480, 1, 11, 1);

    IF EXISTS (
        SELECT expected.PageID, expected.PageName, expected.PageTitle, expected.PageKey, expected.PrimaryTableID, expected.ShowInMenu, expected.SortOrder, expected.IsActive
        FROM @AppPages expected
        JOIN dbo.AppPages actual ON actual.PageID = expected.PageID
        EXCEPT
        SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM dbo.AppPages
    ) THROW 51011, 'Existing AppPages seed values differ from the manifest.', 1;

    INSERT dbo.AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive)
    SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM @AppPages expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppPages actual WHERE actual.PageID = expected.PageID);

    -- AppTabs: compare the full seed payload before inserting missing rows.
    DECLARE @AppTabs TABLE (
        TabID int NOT NULL PRIMARY KEY,
        TabName nvarchar(128),
        TabTitle nvarchar(200),
        TabType nvarchar(40),
        SortOrder int,
        FormID int,
        GridID int,
        IsVisible bit,
        IsActive bit
    );
    INSERT @AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive) VALUES
        (2101, N'list', N'List', N'List', 1, NULL, 1024, 1, 1),
        (2102, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (2201, N'list', N'List', N'List', 1, NULL, 1025, 1, 1),
        (2202, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1);

    IF EXISTS (
        SELECT expected.TabID, expected.TabName, expected.TabTitle, expected.TabType, expected.SortOrder, expected.FormID, expected.GridID, expected.IsVisible, expected.IsActive
        FROM @AppTabs expected
        JOIN dbo.AppTabs actual ON actual.TabID = expected.TabID
        EXCEPT
        SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM dbo.AppTabs
    ) THROW 51012, 'Existing AppTabs seed values differ from the manifest.', 1;

    INSERT dbo.AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive)
    SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM @AppTabs expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppTabs actual WHERE actual.TabID = expected.TabID);

    -- AppSections: compare the full seed payload before inserting missing rows.
    DECLARE @AppSections TABLE (
        SectionID int NOT NULL PRIMARY KEY,
        SectionName nvarchar(128),
        SectionTitle nvarchar(200),
        SectionType nvarchar(40),
        FormID int,
        GridID int,
        SortOrder int,
        IsCollapsible bit,
        DefaultExpanded bit,
        IsVisible bit
    );
    INSERT @AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible) VALUES
        (210201, N'user-detail', N'User', N'Form', NULL, NULL, 1, 1, 1, 1),
        (220201, N'role-detail', N'Role', N'Form', NULL, NULL, 1, 1, 1, 1);

    IF EXISTS (
        SELECT expected.SectionID, expected.SectionName, expected.SectionTitle, expected.SectionType, expected.FormID, expected.GridID, expected.SortOrder, expected.IsCollapsible, expected.DefaultExpanded, expected.IsVisible
        FROM @AppSections expected
        JOIN dbo.AppSections actual ON actual.SectionID = expected.SectionID
        EXCEPT
        SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM dbo.AppSections
    ) THROW 51013, 'Existing AppSections seed values differ from the manifest.', 1;

    INSERT dbo.AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible)
    SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM @AppSections expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppSections actual WHERE actual.SectionID = expected.SectionID);

    -- AppLayoutMappings: compare the full seed payload before inserting missing rows.
    DECLARE @AppLayoutMappings TABLE (
        LayoutID int NOT NULL PRIMARY KEY,
        LayoutType varchar(30),
        ParentLayoutID int,
        PageID int,
        TabID int,
        SectionID int,
        ColumnID int,
        PositionIndex int,
        RowNo int,
        ColumnNo int,
        RowSpan int,
        ColSpan int
    );
    INSERT @AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan) VALUES
        (900012, N'Page', NULL, 2100, NULL, NULL, NULL, 12, NULL, NULL, NULL, NULL),
        (900013, N'Page', NULL, 2200, NULL, NULL, NULL, 13, NULL, NULL, NULL, NULL),
        (910025, N'Tab', 900012, NULL, 2101, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910026, N'Tab', 900012, NULL, 2102, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910027, N'Tab', 900013, NULL, 2201, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910028, N'Tab', 900013, NULL, 2202, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (930029, N'Section', 910026, NULL, NULL, 210201, NULL, 1, NULL, NULL, NULL, NULL),
        (930030, N'Section', 910028, NULL, NULL, 220201, NULL, 1, NULL, NULL, NULL, NULL);

    IF EXISTS (
        SELECT expected.LayoutID, expected.LayoutType, expected.ParentLayoutID, expected.PageID, expected.TabID, expected.SectionID, expected.ColumnID, expected.PositionIndex, expected.RowNo, expected.ColumnNo, expected.RowSpan, expected.ColSpan
        FROM @AppLayoutMappings expected
        JOIN dbo.AppLayoutMappings actual ON actual.LayoutID = expected.LayoutID
        EXCEPT
        SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM dbo.AppLayoutMappings
    ) THROW 51014, 'Existing AppLayoutMappings seed values differ from the manifest.', 1;

    INSERT dbo.AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan)
    SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM @AppLayoutMappings expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings actual WHERE actual.LayoutID = expected.LayoutID);

    COMMIT TRANSACTION;
    PRINT 'PASS: application metadata seed matches the manifest.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- Source: SeedData/020_UserSecurityMetadata.sql
-- Scope  : Base
-- Module : UserSecurityMetadata
-- Seed User child tabs after Users and Roles List/Detail metadata.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTabs WHERE TabId=2102) THROW 51047,'Fresh setup prerequisite missing: Users Detail tab (seed 019).',1;
GO
BEGIN TRY
BEGIN TRANSACTION;
DECLARE @lock int; EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @lock<0 THROW 51047,'Metadata lock unavailable.',1;
DECLARE @AppTables TABLE (TableId int NULL,TableName sysname NULL,PrimaryKeyColumnId int NULL,TableLabel nvarchar(100) NULL,SoftDeleteColumnName sysname NULL);
INSERT @AppTables VALUES
(8490,N'UserSessionRecords',84901,N'User Sessions',NULL),
(8500,N'UserAccountActivity',85001,N'User Activity',NULL);
IF EXISTS(SELECT e.TableId,e.TableName,e.PrimaryKeyColumnId,e.TableLabel,e.SoftDeleteColumnName FROM @AppTables e JOIN dbo.AppTables a ON a.TableId=e.TableId EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM dbo.AppTables) THROW 51047,'Conflicting AppTables metadata for user child tabs.',1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables a WHERE a.TableId=e.TableId);
DECLARE @AppColumns TABLE (ColumnId int NULL,TableId int NULL,ColumnName sysname NULL,DataType nvarchar(32) NULL);
INSERT @AppColumns VALUES
(84901,8490,N'Id',N'integer'),
(84902,8490,N'UserId',N'integer'),
(84903,8490,N'CreatedUtc',N'datetime'),
(84904,8490,N'ExpiresUtc',N'datetime'),
(84905,8490,N'AbsoluteExpiresUtc',N'datetime'),
(84906,8490,N'RememberMe',N'boolean'),
(84907,8490,N'RevokedUtc',N'datetime'),
(84908,8490,N'Status',N'text'),
(85001,8500,N'Id',N'integer'),
(85002,8500,N'TargetUserId',N'integer'),
(85003,8500,N'ActorUserId',N'integer'),
(85004,8500,N'Action',N'text'),
(85005,8500,N'Result',N'text'),
(85006,8500,N'CreatedUtc',N'datetime');
IF EXISTS(SELECT e.ColumnId,e.TableId,e.ColumnName,e.DataType FROM @AppColumns e JOIN dbo.AppColumns a ON a.ColumnId=e.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM dbo.AppColumns) THROW 51047,'Conflicting AppColumns metadata for user child tabs.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=e.ColumnId);
-- Safe persisted form state; derived flags and credential/concurrency fields are not grid projections.
DECLARE @UserSecurityColumns TABLE(ColumnId int,TableId int,ColumnName sysname,DataType nvarchar(32));
INSERT @UserSecurityColumns VALUES(84708,8470,N'FailedLoginCount',N'integer'),(84709,8470,N'LockedUntilUtc',N'datetime'),(84710,8470,N'PasswordChangedUtc',N'datetime');
IF EXISTS(SELECT e.ColumnId,e.TableId,e.ColumnName,e.DataType FROM @UserSecurityColumns e JOIN dbo.AppColumns a ON a.ColumnId=e.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM dbo.AppColumns) THROW 51047,'Conflicting security form columns.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,ColumnName,DataType FROM @UserSecurityColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=e.ColumnId);
DECLARE @AppGrids TABLE (GridId int NULL,TableId int NULL,RowIdColumnId int NULL,OpenTabId int NULL,SchemaVersion int NULL);
INSERT @AppGrids VALUES
(1026,8490,84901,NULL,1),
(1027,8500,85001,NULL,1);
IF EXISTS(SELECT e.GridId,e.TableId,e.RowIdColumnId,e.OpenTabId,e.SchemaVersion FROM @AppGrids e JOIN dbo.AppGrids a ON a.GridId=e.GridId EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM dbo.AppGrids) THROW 51047,'Conflicting AppGrids metadata for user child tabs.',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,'Specialized','LiveSpecialized' FROM @AppGrids e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=e.GridId);
DECLARE @AppGridSources TABLE (SourceId int NULL,GridId int NULL,TableId int NULL,ParentSourceId int NULL,RelationId int NULL);
INSERT @AppGridSources VALUES
(1026,1026,8490,NULL,NULL),
(1027,1027,8500,NULL,NULL);
IF EXISTS(SELECT e.SourceId,e.GridId,e.TableId,e.ParentSourceId,e.RelationId FROM @AppGridSources e JOIN dbo.AppGridSources a ON a.SourceId=e.SourceId EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM dbo.AppGridSources) THROW 51047,'Conflicting AppGridSources metadata for user child tabs.',1;
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=e.SourceId);
DECLARE @AppGridColumns TABLE (GridId int NULL,ColumnId int NULL,ColumnHeader nvarchar(150) NULL,ColumnOrder int NULL,IsHidden bit NULL,IsLink bit NULL,DisplayType nvarchar(32) NULL,Searchable bit NULL,ValueKind nvarchar(24) NULL);
INSERT @AppGridColumns VALUES
(1026,84901,N'Session reference',0,1,0,N'integer',0,NULL),
(1026,84902,N'User ID',1,1,0,N'integer',0,NULL),
(1026,84903,N'Created',2,0,0,N'datetime',0,N'instant'),
(1026,84904,N'Expires',3,0,0,N'datetime',0,N'instant'),
(1026,84905,N'Maximum expiry',4,0,0,N'datetime',0,N'instant'),
(1026,84906,N'Remember me',5,0,0,N'boolean',0,NULL),
(1026,84907,N'Revoked',6,0,0,N'datetime',0,N'instant'),
(1026,84908,N'Status',7,0,0,N'text',1,NULL),
(1027,85001,N'Activity ID',8,1,0,N'integer',0,NULL),
(1027,85002,N'User ID',9,1,0,N'integer',0,NULL),
(1027,85003,N'Performed by user ID',10,0,0,N'integer',0,NULL),
(1027,85004,N'Action',11,0,0,N'text',1,NULL),
(1027,85005,N'Result',12,0,0,N'text',1,NULL),
(1027,85006,N'When',13,0,0,N'datetime',0,N'instant');
IF EXISTS(SELECT e.GridId,e.ColumnId,e.ColumnHeader,e.ColumnOrder,e.IsHidden,e.IsLink,e.DisplayType,e.Searchable,e.ValueKind FROM @AppGridColumns e JOIN dbo.AppGridColumns a ON a.GridId=e.GridId AND a.ColumnId=e.ColumnId EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM dbo.AppGridColumns) THROW 51047,'Conflicting AppGridColumns metadata for user child tabs.',1;
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM @AppGridColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=e.GridId AND a.ColumnId=e.ColumnId);
COMMIT;
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK; THROW; END CATCH;
GO
-- Generated from client/src/app/metadata/applicationMetadata.json.
-- Regenerate with node scripts/generate-application-metadata-seed.mjs.
SET XACT_ABORT ON;
SET NOCOUNT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @lockResult int;
    EXEC @lockResult = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
    IF @lockResult < 0 THROW 51010, 'Could not lock the application metadata seed.', 1;

    -- AppPages: compare the full seed payload before inserting missing rows.
    DECLARE @AppPages TABLE (
        PageID int NOT NULL PRIMARY KEY,
        PageName nvarchar(128),
        PageTitle nvarchar(200),
        PageKey nvarchar(128),
        PrimaryTableID int,
        ShowInMenu bit,
        SortOrder int,
        IsActive bit
    );
    INSERT @AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive) VALUES
        (2100, N'User', N'Users', N'users', 8470, 1, 10, 1);

    IF EXISTS (
        SELECT expected.PageID, expected.PageName, expected.PageTitle, expected.PageKey, expected.PrimaryTableID, expected.ShowInMenu, expected.SortOrder, expected.IsActive
        FROM @AppPages expected
        JOIN dbo.AppPages actual ON actual.PageID = expected.PageID
        EXCEPT
        SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM dbo.AppPages
    ) THROW 51011, 'Existing AppPages seed values differ from the manifest.', 1;

    INSERT dbo.AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive)
    SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM @AppPages expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppPages actual WHERE actual.PageID = expected.PageID);

    -- AppTabs: compare the full seed payload before inserting missing rows.
    DECLARE @AppTabs TABLE (
        TabID int NOT NULL PRIMARY KEY,
        TabName nvarchar(128),
        TabTitle nvarchar(200),
        TabType nvarchar(40),
        SortOrder int,
        FormID int,
        GridID int,
        IsVisible bit,
        IsActive bit
    );
    INSERT @AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive) VALUES
        (2103, N'security', N'Security', N'Section', 3, NULL, NULL, 1, 1),
        (2104, N'sessions', N'Sessions', N'Section', 4, NULL, NULL, 1, 1),
        (2105, N'activity', N'Activity', N'Section', 5, NULL, NULL, 1, 1);

    IF EXISTS (
        SELECT expected.TabID, expected.TabName, expected.TabTitle, expected.TabType, expected.SortOrder, expected.FormID, expected.GridID, expected.IsVisible, expected.IsActive
        FROM @AppTabs expected
        JOIN dbo.AppTabs actual ON actual.TabID = expected.TabID
        EXCEPT
        SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM dbo.AppTabs
    ) THROW 51012, 'Existing AppTabs seed values differ from the manifest.', 1;

    INSERT dbo.AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive)
    SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM @AppTabs expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppTabs actual WHERE actual.TabID = expected.TabID);

    -- AppSections: compare the full seed payload before inserting missing rows.
    DECLARE @AppSections TABLE (
        SectionID int NOT NULL PRIMARY KEY,
        SectionName nvarchar(128),
        SectionTitle nvarchar(200),
        SectionType nvarchar(40),
        FormID int,
        GridID int,
        SortOrder int,
        IsCollapsible bit,
        DefaultExpanded bit,
        IsVisible bit
    );
    INSERT @AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible) VALUES
        (210301, N'user-account-access', N'Account Access', N'Form', NULL, NULL, 1, 1, 1, 1),
        (210302, N'user-activation', N'Activation', N'Form', NULL, NULL, 2, 1, 1, 1),
        (210303, N'user-password', N'Password', N'Form', NULL, NULL, 3, 1, 1, 1),
        (210304, N'user-sign-in-protection', N'Sign-in Protection', N'Form', NULL, NULL, 4, 1, 1, 1),
        (210401, N'user-sessions', N'Sessions', N'Grid', NULL, 1026, 1, 1, 1, 1),
        (210501, N'user-activity', N'Activity', N'Grid', NULL, 1027, 1, 1, 1, 1);

    IF EXISTS (
        SELECT expected.SectionID, expected.SectionName, expected.SectionTitle, expected.SectionType, expected.FormID, expected.GridID, expected.SortOrder, expected.IsCollapsible, expected.DefaultExpanded, expected.IsVisible
        FROM @AppSections expected
        JOIN dbo.AppSections actual ON actual.SectionID = expected.SectionID
        EXCEPT
        SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM dbo.AppSections
    ) THROW 51013, 'Existing AppSections seed values differ from the manifest.', 1;

    INSERT dbo.AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible)
    SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM @AppSections expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppSections actual WHERE actual.SectionID = expected.SectionID);

    -- AppLayoutMappings: compare the full seed payload before inserting missing rows.
    DECLARE @AppLayoutMappings TABLE (
        LayoutID int NOT NULL PRIMARY KEY,
        LayoutType varchar(30),
        ParentLayoutID int,
        PageID int,
        TabID int,
        SectionID int,
        ColumnID int,
        PositionIndex int,
        RowNo int,
        ColumnNo int,
        RowSpan int,
        ColSpan int
    );
    INSERT @AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan) VALUES
        (900012, N'Page', NULL, 2100, NULL, NULL, NULL, 12, NULL, NULL, NULL, NULL),
        (910029, N'Tab', 900012, NULL, 2103, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (910030, N'Tab', 900012, NULL, 2104, NULL, NULL, 4, NULL, NULL, NULL, NULL),
        (910031, N'Tab', 900012, NULL, 2105, NULL, NULL, 5, NULL, NULL, NULL, NULL),
        (930031, N'Section', 910029, NULL, NULL, 210301, NULL, 1, NULL, NULL, NULL, NULL),
        (930032, N'Section', 910029, NULL, NULL, 210302, NULL, 2, NULL, NULL, NULL, NULL),
        (930033, N'Section', 910029, NULL, NULL, 210303, NULL, 3, NULL, NULL, NULL, NULL),
        (930034, N'Section', 910029, NULL, NULL, 210304, NULL, 4, NULL, NULL, NULL, NULL),
        (930035, N'Section', 910030, NULL, NULL, 210401, NULL, 1, NULL, NULL, NULL, NULL),
        (930036, N'Section', 910031, NULL, NULL, 210501, NULL, 1, NULL, NULL, NULL, NULL);

    IF EXISTS (
        SELECT expected.LayoutID, expected.LayoutType, expected.ParentLayoutID, expected.PageID, expected.TabID, expected.SectionID, expected.ColumnID, expected.PositionIndex, expected.RowNo, expected.ColumnNo, expected.RowSpan, expected.ColSpan
        FROM @AppLayoutMappings expected
        JOIN dbo.AppLayoutMappings actual ON actual.LayoutID = expected.LayoutID
        EXCEPT
        SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM dbo.AppLayoutMappings
    ) THROW 51014, 'Existing AppLayoutMappings seed values differ from the manifest.', 1;

    INSERT dbo.AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan)
    SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM @AppLayoutMappings expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings actual WHERE actual.LayoutID = expected.LayoutID);

    COMMIT TRANSACTION;
    PRINT 'PASS: application metadata seed matches the manifest.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- Source: SeedData/021_UserRoleLinkMetadata.sql
-- Scope  : Base
-- Module : UserRoleLinkMetadata
-- Membership only. No permission grants or predefined Role records.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTabs WHERE TabId=2105) THROW 51048,'Fresh setup prerequisite missing: User security child tabs (seed 020).',1;
GO
BEGIN TRY
BEGIN TRANSACTION;
DECLARE @lock int; EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; IF @lock<0 THROW 51048,'Metadata lock unavailable.',1;
DECLARE @AppTables TABLE (TableId int NULL,TableName sysname NULL,PrimaryKeyColumnId int NULL,TableLabel nvarchar(100) NULL,SoftDeleteColumnName sysname NULL);
INSERT @AppTables VALUES
(8510,N'UserRoleAssignments',85101,N'User Role assignments',NULL),
(8520,N'UserRoles',85201,N'User Role links',NULL);
IF EXISTS(SELECT e.TableId,e.TableName,e.PrimaryKeyColumnId,e.TableLabel,e.SoftDeleteColumnName FROM @AppTables e JOIN dbo.AppTables a ON a.TableId=e.TableId EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM dbo.AppTables) THROW 51048,'Conflicting AppTables membership metadata.',1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName) SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables a WHERE a.TableId=e.TableId);
DECLARE @AppColumns TABLE (ColumnId int NULL,TableId int NULL,ColumnName sysname NULL,DataType nvarchar(32) NULL);
INSERT @AppColumns VALUES
(85101,8510,N'UserRoleId',N'integer'),
(85102,8510,N'UserId',N'integer'),
(85103,8510,N'RoleId',N'integer'),
(85104,8510,N'UserCode',N'text'),
(85105,8510,N'UserName',N'text'),
(85106,8510,N'RoleCode',N'text'),
(85107,8510,N'RoleName',N'text'),
(85108,8510,N'UserActive',N'boolean'),
(85109,8510,N'RoleActive',N'boolean'),
(85110,8510,N'AssignedUtc',N'datetime'),
(85111,8510,N'AssignedByUserId',N'integer'),
(85201,8520,N'UserRoleId',N'integer'),
(85202,8520,N'UserId',N'integer'),
(85203,8520,N'RoleId',N'integer'),
(85204,8520,N'AssignedByUserId',N'integer'),
(85205,8520,N'AssignedUtc',N'datetime'),
(85007,8500,N'RelatedRoleId',N'integer'),
(85008,8500,N'RelatedRoleCode',N'text'),
(85009,8500,N'RelatedRoleName',N'text');
IF EXISTS(SELECT e.ColumnId,e.TableId,e.ColumnName,e.DataType FROM @AppColumns e JOIN dbo.AppColumns a ON a.ColumnId=e.ColumnId EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM dbo.AppColumns) THROW 51048,'Conflicting AppColumns membership metadata.',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=e.ColumnId);
DECLARE @AppGrids TABLE (GridId int NULL,TableId int NULL,RowIdColumnId int NULL,OpenTabId int NULL,SchemaVersion int NULL);
INSERT @AppGrids VALUES
(1028,8510,85101,NULL,1),
(1029,8510,85101,NULL,1);
IF EXISTS(SELECT e.GridId,e.TableId,e.RowIdColumnId,e.OpenTabId,e.SchemaVersion FROM @AppGrids e JOIN dbo.AppGrids a ON a.GridId=e.GridId EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM dbo.AppGrids) THROW 51048,'Conflicting AppGrids membership metadata.',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,'Specialized','LiveSpecialized' FROM @AppGrids e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=e.GridId);
DECLARE @AppGridSources TABLE (SourceId int NULL,GridId int NULL,TableId int NULL,ParentSourceId int NULL,RelationId int NULL);
INSERT @AppGridSources VALUES
(1028,1028,8510,NULL,NULL),
(1029,1029,8510,NULL,NULL);
IF EXISTS(SELECT e.SourceId,e.GridId,e.TableId,e.ParentSourceId,e.RelationId FROM @AppGridSources e JOIN dbo.AppGridSources a ON a.SourceId=e.SourceId EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM dbo.AppGridSources) THROW 51048,'Conflicting AppGridSources membership metadata.',1;
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=e.SourceId);
DECLARE @AppGridColumns TABLE (GridId int NULL,ColumnId int NULL,ColumnHeader nvarchar(150) NULL,ColumnOrder int NULL,IsHidden bit NULL,IsLink bit NULL,DisplayType nvarchar(32) NULL,Searchable bit NULL,ValueKind nvarchar(24) NULL);
INSERT @AppGridColumns VALUES
(1028,85101,N'Assignment ID',0,1,0,N'integer',0,NULL),
(1028,85102,N'User ID',1,1,0,N'integer',0,NULL),
(1028,85103,N'Role ID',2,1,0,N'integer',0,NULL),
(1028,85104,N'Login ID',3,1,0,N'text',1,NULL),
(1028,85105,N'User name',4,1,0,N'text',1,NULL),
(1028,85106,N'Role code',5,0,0,N'text',1,NULL),
(1028,85107,N'Role name',6,0,0,N'text',1,NULL),
(1028,85108,N'User active',7,1,0,N'boolean',0,NULL),
(1028,85109,N'Role active',8,0,0,N'boolean',0,NULL),
(1028,85110,N'Assigned on',9,0,0,N'datetime',0,N'instant'),
(1028,85111,N'Assigned by user ID',10,0,0,N'integer',0,NULL),
(1029,85101,N'Assignment ID',0,1,0,N'integer',0,NULL),
(1029,85102,N'User ID',1,1,0,N'integer',0,NULL),
(1029,85103,N'Role ID',2,1,0,N'integer',0,NULL),
(1029,85104,N'Login ID',3,0,0,N'text',1,NULL),
(1029,85105,N'User name',4,0,0,N'text',1,NULL),
(1029,85106,N'Role code',5,1,0,N'text',1,NULL),
(1029,85107,N'Role name',6,1,0,N'text',1,NULL),
(1029,85108,N'User active',7,0,0,N'boolean',0,NULL),
(1029,85109,N'Role active',8,1,0,N'boolean',0,NULL),
(1029,85110,N'Assigned on',9,0,0,N'datetime',0,N'instant'),
(1029,85111,N'Assigned by user ID',10,0,0,N'integer',0,NULL),
(1027,85007,N'Related Role ID',6,1,0,N'integer',0,NULL),
(1027,85008,N'Related Role code',7,0,0,N'text',1,NULL),
(1027,85009,N'Related Role name',8,0,0,N'text',1,NULL);
IF EXISTS(SELECT e.GridId,e.ColumnId,e.ColumnHeader,e.ColumnOrder,e.IsHidden,e.IsLink,e.DisplayType,e.Searchable,e.ValueKind FROM @AppGridColumns e JOIN dbo.AppGridColumns a ON a.GridId=e.GridId AND a.ColumnId=e.ColumnId EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM dbo.AppGridColumns) THROW 51048,'Conflicting AppGridColumns membership metadata.',1;
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM @AppGridColumns e WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=e.GridId AND a.ColumnId=e.ColumnId);
UPDATE dbo.AppGrids SET SchemaVersion=2 WHERE GridId=1027 AND SchemaVersion=1;
COMMIT;
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK; THROW; END CATCH;
GO
-- Generated from client/src/app/metadata/applicationMetadata.json.
-- Regenerate with node scripts/generate-application-metadata-seed.mjs.
SET XACT_ABORT ON;
SET NOCOUNT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @lockResult int;
    EXEC @lockResult = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
    IF @lockResult < 0 THROW 51010, 'Could not lock the application metadata seed.', 1;

    -- AppPages: compare the full seed payload before inserting missing rows.
    DECLARE @AppPages TABLE (
        PageID int NOT NULL PRIMARY KEY,
        PageName nvarchar(128),
        PageTitle nvarchar(200),
        PageKey nvarchar(128),
        PrimaryTableID int,
        ShowInMenu bit,
        SortOrder int,
        IsActive bit
    );
    INSERT @AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive) VALUES
        (2100, N'User', N'Users', N'users', 8470, 1, 10, 1),
        (2200, N'Role', N'Roles', N'roles', 8480, 1, 11, 1);

    IF EXISTS (
        SELECT expected.PageID, expected.PageName, expected.PageTitle, expected.PageKey, expected.PrimaryTableID, expected.ShowInMenu, expected.SortOrder, expected.IsActive
        FROM @AppPages expected
        JOIN dbo.AppPages actual ON actual.PageID = expected.PageID
        EXCEPT
        SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM dbo.AppPages
    ) THROW 51011, 'Existing AppPages seed values differ from the manifest.', 1;

    INSERT dbo.AppPages (PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive)
    SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM @AppPages expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppPages actual WHERE actual.PageID = expected.PageID);

    -- AppTabs: compare the full seed payload before inserting missing rows.
    DECLARE @AppTabs TABLE (
        TabID int NOT NULL PRIMARY KEY,
        TabName nvarchar(128),
        TabTitle nvarchar(200),
        TabType nvarchar(40),
        SortOrder int,
        FormID int,
        GridID int,
        IsVisible bit,
        IsActive bit
    );
    INSERT @AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive) VALUES
        (2106, N'roles', N'Roles', N'Section', 6, NULL, NULL, 1, 1),
        (2203, N'users', N'Users', N'Section', 3, NULL, NULL, 1, 1);

    IF EXISTS (
        SELECT expected.TabID, expected.TabName, expected.TabTitle, expected.TabType, expected.SortOrder, expected.FormID, expected.GridID, expected.IsVisible, expected.IsActive
        FROM @AppTabs expected
        JOIN dbo.AppTabs actual ON actual.TabID = expected.TabID
        EXCEPT
        SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM dbo.AppTabs
    ) THROW 51012, 'Existing AppTabs seed values differ from the manifest.', 1;

    INSERT dbo.AppTabs (TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive)
    SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM @AppTabs expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppTabs actual WHERE actual.TabID = expected.TabID);

    -- AppSections: compare the full seed payload before inserting missing rows.
    DECLARE @AppSections TABLE (
        SectionID int NOT NULL PRIMARY KEY,
        SectionName nvarchar(128),
        SectionTitle nvarchar(200),
        SectionType nvarchar(40),
        FormID int,
        GridID int,
        SortOrder int,
        IsCollapsible bit,
        DefaultExpanded bit,
        IsVisible bit
    );
    INSERT @AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible) VALUES
        (210601, N'user-roles', N'Assigned Roles', N'Grid', NULL, 1028, 1, 1, 1, 1),
        (220301, N'role-users', N'Assigned Users', N'Grid', NULL, 1029, 1, 1, 1, 1);

    IF EXISTS (
        SELECT expected.SectionID, expected.SectionName, expected.SectionTitle, expected.SectionType, expected.FormID, expected.GridID, expected.SortOrder, expected.IsCollapsible, expected.DefaultExpanded, expected.IsVisible
        FROM @AppSections expected
        JOIN dbo.AppSections actual ON actual.SectionID = expected.SectionID
        EXCEPT
        SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM dbo.AppSections
    ) THROW 51013, 'Existing AppSections seed values differ from the manifest.', 1;

    INSERT dbo.AppSections (SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible)
    SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM @AppSections expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppSections actual WHERE actual.SectionID = expected.SectionID);

    -- AppLayoutMappings: compare the full seed payload before inserting missing rows.
    DECLARE @AppLayoutMappings TABLE (
        LayoutID int NOT NULL PRIMARY KEY,
        LayoutType varchar(30),
        ParentLayoutID int,
        PageID int,
        TabID int,
        SectionID int,
        ColumnID int,
        PositionIndex int,
        RowNo int,
        ColumnNo int,
        RowSpan int,
        ColSpan int
    );
    INSERT @AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan) VALUES
        (900012, N'Page', NULL, 2100, NULL, NULL, NULL, 12, NULL, NULL, NULL, NULL),
        (900013, N'Page', NULL, 2200, NULL, NULL, NULL, 13, NULL, NULL, NULL, NULL),
        (910032, N'Tab', 900012, NULL, 2106, NULL, NULL, 6, NULL, NULL, NULL, NULL),
        (910033, N'Tab', 900013, NULL, 2203, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (930037, N'Section', 910032, NULL, NULL, 210601, NULL, 1, NULL, NULL, NULL, NULL),
        (930038, N'Section', 910033, NULL, NULL, 220301, NULL, 1, NULL, NULL, NULL, NULL);

    IF EXISTS (
        SELECT expected.LayoutID, expected.LayoutType, expected.ParentLayoutID, expected.PageID, expected.TabID, expected.SectionID, expected.ColumnID, expected.PositionIndex, expected.RowNo, expected.ColumnNo, expected.RowSpan, expected.ColSpan
        FROM @AppLayoutMappings expected
        JOIN dbo.AppLayoutMappings actual ON actual.LayoutID = expected.LayoutID
        EXCEPT
        SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM dbo.AppLayoutMappings
    ) THROW 51014, 'Existing AppLayoutMappings seed values differ from the manifest.', 1;

    INSERT dbo.AppLayoutMappings (LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan)
    SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM @AppLayoutMappings expected
    WHERE NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings actual WHERE actual.LayoutID = expected.LayoutID);

    COMMIT TRANSACTION;
    PRINT 'PASS: application metadata seed matches the manifest.';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- Source: SeedData/022_DistributedControlsMetadata.sql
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

-- Source: SeedData/023_AuthenticationMetadata.sql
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

-- Source: SeedData/024_AttachmentMetadata.sql
-- Scope  : Integration
-- Module : AttachmentMetadata
-- GENERATED EXTENSIONS: stable catalog and shared processor registrations.
BEGIN TRANSACTION;
IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE (TableId=8550 AND TableName<>N'DocumentVersionRecords') OR (TableName=N'DocumentVersionRecords' AND TableId<>8550)) THROW 51051,'File catalog conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8550) INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8550,N'DocumentVersionRecords',85501,N'DocumentVersionRecords');
IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE (TableId=8560 AND TableName<>N'DocumentFileVersions') OR (TableName=N'DocumentFileVersions' AND TableId<>8560)) THROW 51051,'File catalog conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8560) INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8560,N'DocumentFileVersions',85601,N'DocumentFileVersions');
IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE (TableId=8570 AND TableName<>N'DocumentOperations') OR (TableName=N'DocumentOperations' AND TableId<>8570)) THROW 51051,'File catalog conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8570) INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8570,N'DocumentOperations',85701,N'DocumentOperations');
IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE (TableId=8580 AND TableName<>N'ProfileVersionRecords') OR (TableName=N'ProfileVersionRecords' AND TableId<>8580)) THROW 51051,'File catalog conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8580) INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8580,N'ProfileVersionRecords',85801,N'ProfileVersionRecords');
IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE (TableId=8590 AND TableName<>N'ProfileFileVersions') OR (TableName=N'ProfileFileVersions' AND TableId<>8590)) THROW 51051,'File catalog conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8590) INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8590,N'ProfileFileVersions',85901,N'ProfileFileVersions');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85501 AND (TableId<>8550 OR ColumnName<>N'Id' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85501) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85501,8550,N'Id',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85502 AND (TableId<>8550 OR ColumnName<>N'DocumentId' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85502) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85502,8550,N'DocumentId',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85503 AND (TableId<>8550 OR ColumnName<>N'EntityTypeId' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85503) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85503,8550,N'EntityTypeId',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85504 AND (TableId<>8550 OR ColumnName<>N'EntityId' OR DataType<>N'text')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85504) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85504,8550,N'EntityId',N'text');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85505 AND (TableId<>8550 OR ColumnName<>N'VersionNo' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85505) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85505,8550,N'VersionNo',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85506 AND (TableId<>8550 OR ColumnName<>N'OriginalName' OR DataType<>N'text')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85506) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85506,8550,N'OriginalName',N'text');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85507 AND (TableId<>8550 OR ColumnName<>N'MimeType' OR DataType<>N'text')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85507) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85507,8550,N'MimeType',N'text');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85508 AND (TableId<>8550 OR ColumnName<>N'ByteLength' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85508) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85508,8550,N'ByteLength',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85509 AND (TableId<>8550 OR ColumnName<>N'CreatedUtc' OR DataType<>N'datetime')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85509) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85509,8550,N'CreatedUtc',N'datetime');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85510 AND (TableId<>8550 OR ColumnName<>N'CreatedByUserId' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85510) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85510,8550,N'CreatedByUserId',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85511 AND (TableId<>8550 OR ColumnName<>N'IsCurrent' OR DataType<>N'boolean')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85511) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85511,8550,N'IsCurrent',N'boolean');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85801 AND (TableId<>8580 OR ColumnName<>N'Id' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85801) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85801,8580,N'Id',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85802 AND (TableId<>8580 OR ColumnName<>N'EmployeeId' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85802) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85802,8580,N'EmployeeId',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85803 AND (TableId<>8580 OR ColumnName<>N'EntityTypeId' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85803) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85803,8580,N'EntityTypeId',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85804 AND (TableId<>8580 OR ColumnName<>N'EntityId' OR DataType<>N'text')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85804) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85804,8580,N'EntityId',N'text');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85805 AND (TableId<>8580 OR ColumnName<>N'Kind' OR DataType<>N'text')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85805) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85805,8580,N'Kind',N'text');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85806 AND (TableId<>8580 OR ColumnName<>N'FileAssetId' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85806) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85806,8580,N'FileAssetId',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85807 AND (TableId<>8580 OR ColumnName<>N'VersionNo' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85807) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85807,8580,N'VersionNo',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85808 AND (TableId<>8580 OR ColumnName<>N'OriginalName' OR DataType<>N'text')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85808) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85808,8580,N'OriginalName',N'text');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85809 AND (TableId<>8580 OR ColumnName<>N'MimeType' OR DataType<>N'text')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85809) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85809,8580,N'MimeType',N'text');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85810 AND (TableId<>8580 OR ColumnName<>N'CreatedUtc' OR DataType<>N'datetime')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85810) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85810,8580,N'CreatedUtc',N'datetime');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85811 AND (TableId<>8580 OR ColumnName<>N'CreatedByUserId' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85811) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85811,8580,N'CreatedByUserId',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85812 AND (TableId<>8580 OR ColumnName<>N'IsCurrent' OR DataType<>N'boolean')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85812) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85812,8580,N'IsCurrent',N'boolean');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85601 AND (TableId<>8560 OR ColumnName<>N'Id' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85601) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85601,8560,N'Id',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85701 AND (TableId<>8570 OR ColumnName<>N'Id' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85701) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85701,8570,N'Id',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85901 AND (TableId<>8590 OR ColumnName<>N'Id' OR DataType<>N'integer')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=85901) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(85901,8590,N'Id',N'integer');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=84307 AND (TableId<>8430 OR ColumnName<>N'DeletedUtc' OR DataType<>N'datetime')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=84307) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(84307,8430,N'DeletedUtc',N'datetime');
IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=84308 AND (TableId<>8430 OR ColumnName<>N'RestoreUntilUtc' OR DataType<>N'datetime')) THROW 51051,'File column allocation conflict.',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppColumns WHERE ColumnId=84308) INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(84308,8430,N'RestoreUntilUtc',N'datetime');
IF NOT EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId=1030) INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
VALUES(1030,8550,85501,1,'Specialized','Attachment');
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridSources WHERE SourceId=1030) INSERT dbo.AppGridSources(SourceId,GridId,TableId) VALUES(1030,1030,8550);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85501) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85501,N'Version reference',1,1,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85502) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85502,N'Document ID',2,1,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85503) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85503,N'EntityTypeId',3,1,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85504) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85504,N'EntityId',4,1,0,N'text',1,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85505) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85505,N'Version',5,0,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85506) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85506,N'File name',6,0,0,N'text',1,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85507) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85507,N'File type',7,0,0,N'text',1,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85508) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85508,N'Size',8,0,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85509) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85509,N'Version date',9,0,0,N'datetime',0,N'instant');
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85510) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85510,N'Performed by user ID',10,0,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1030 AND ColumnId=85511) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1030,85511,N'Current version',11,0,0,N'boolean',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId=1031) INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
VALUES(1031,8430,84301,1,'Specialized','Attachment');
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridSources WHERE SourceId=1031) INSERT dbo.AppGridSources(SourceId,GridId,TableId) VALUES(1031,1031,8430);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) SELECT 1031,ColumnId,ColumnHeader,ColumnOrder,IsHidden,0,DisplayType,Searchable,ValueKind FROM dbo.AppGridColumns c WHERE GridId=1019 AND NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=1031 AND a.ColumnId=c.ColumnId);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1031 AND ColumnId=84307) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1031,84307,N'Deleted',7,0,0,N'datetime',0,N'instant');
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1031 AND ColumnId=84308) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1031,84308,N'Restore until',8,0,0,N'datetime',0,N'instant');
IF NOT EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId=1032) INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
VALUES(1032,8580,85801,1,'Specialized','Attachment');
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridSources WHERE SourceId=1032) INSERT dbo.AppGridSources(SourceId,GridId,TableId) VALUES(1032,1032,8580);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85801) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85801,N'Version reference',1,1,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85802) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85802,N'Employee ID',2,1,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85803) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85803,N'EntityTypeId',3,1,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85804) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85804,N'EntityId',4,1,0,N'text',1,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85805) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85805,N'Kind',5,0,0,N'text',1,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85806) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85806,N'File reference',6,1,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85807) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85807,N'Version',7,0,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85808) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85808,N'File name',8,0,0,N'text',1,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85809) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85809,N'File type',9,0,0,N'text',1,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85810) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85810,N'Version date',10,0,0,N'datetime',0,N'instant');
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85811) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85811,N'Performed by user ID',11,0,0,N'integer',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns WHERE GridId=1032 AND ColumnId=85812) INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind) VALUES(1032,85812,N'Current file',12,0,0,N'boolean',0,NULL);
IF NOT EXISTS(SELECT 1 FROM dbo.AppSections WHERE SectionID=100302) INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,GridID,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(100302,N'document-version-history',N'Document versions',N'Grid',1030,2,1,0,1);
IF NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID=930039) INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930039,'Section',910021,100302,2);
IF NOT EXISTS(SELECT 1 FROM dbo.AppSections WHERE SectionID=100303) INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,GridID,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(100303,N'deleted-documents',N'Deleted documents',N'Grid',1031,3,1,0,1);
IF NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID=930040) INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930040,'Section',910021,100303,3);
IF NOT EXISTS(SELECT 1 FROM dbo.AppSections WHERE SectionID=100210) INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,GridID,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(100210,N'employee-file-versions',N'Profile file versions',N'Grid',1032,8,1,0,1);
IF NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID=930041) INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930041,'Section',920002,100210,8);
COMMIT;
GO

-- Source: SeedData/025_FileAssetMetadata.sql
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

-- Source: SeedData/026_FormSchemaMetadata.sql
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

-- Source: SeedData/027_AppColumnMetadata.sql
-- Scope  : Integration
-- Module : AppColumnMetadata
-- GENERATED from all V7 authored SchemaFormDef fields and registered SQL identities. Do not edit by hand.
-- Run after 55_AppColumn_Metadata_Tables.sql. Existing grid identities are immutable.
SET XACT_ABORT ON;
BEGIN TRY
 BEGIN TRANSACTION;
 DECLARE @lock int;
 EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
 IF @lock<0 THROW 51056,'Metadata lock unavailable.',1;
 IF NOT EXISTS(SELECT 1 FROM sys.extended_properties WHERE class=1 AND major_id=OBJECT_ID(N'dbo.AppColumns') AND minor_id=0 AND name=N'AppColumnDefaultsV1Seeded')
 BEGIN
 DECLARE @core TABLE([TableId] int NOT NULL, [ColumnId] int NOT NULL, [ColumnName] sysname NULL, [FieldName] nvarchar(128) NULL, [DataType] nvarchar(32) NULL, [ColumnHeader] nvarchar(150) NULL, [LabelKey] nvarchar(128) NULL, [ControlType] varchar(3) NULL, [ValueKind] varchar(30) NULL, [IsRequired] bit NULL, [Length] int NULL, [Precision] int NULL, [IsReadOnly] bit NULL, [IsHidden] bit NULL, [IncludedInForm] bit NULL, [SourceKey] nvarchar(80) NULL, [ChoiceGroupId] int NULL, [ChoiceValueMode] varchar(10) NULL, [ActionKey] nvarchar(100) NULL,PRIMARY KEY(TableId,ColumnId));
 INSERT @core([TableId],[ColumnId],[ColumnName],[FieldName],[DataType],[ColumnHeader],[LabelKey],[ControlType],[ValueKind],[IsRequired],[Length],[Precision],[IsReadOnly],[IsHidden],[IncludedInForm],[SourceKey],[ChoiceGroupId],[ChoiceValueMode],[ActionKey]) VALUES
 (8320,83201,N'phoneId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8320,83202,N'employeeId',N'employeeId',N'integer',N'Employee',N'Employee',N'CMB',NULL,1,NULL,NULL,NULL,NULL,NULL,N'PhoneOwner',NULL,NULL,NULL),
 (8320,83203,N'phoneType',N'phoneType',N'text',N'Phone Type',N'PhoneType',N'CMB',NULL,1,60,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8320,83204,N'fullPhone',N'fullPhone',N'text',N'Phone Number',N'PhoneNumber',N'TEL',NULL,1,60,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8320,83205,N'dial',N'dial',N'boolean',N'Dial',N'Dial',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8320,83206,N'remarks',N'remarks',N'text',N'Remarks',N'Remarks',N'TXT',NULL,NULL,500,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8330,83301,N'addressId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8330,83302,N'entityId',N'entityId',N'text',N'Owner',N'Owner',N'CMB',NULL,1,100,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8330,83303,N'addressType',N'addressType',N'text',N'Address Type',N'AddressType',N'CMB',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8330,83304,N'completeAddress',N'completeAddress',N'text',N'Complete Address',N'CompleteAddress',N'TXA',NULL,1,2000,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8330,83305,N'map',N'map',N'boolean',N'Map',N'Map',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8330,83402,N'entityTypeId',N'entityTypeId',N'integer',N'Entity Type',N'EntityType',N'CMB',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8350,83501,N'Id',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8350,83502,N'ChoiceCode',N'choiceCode',N'text',N'Choice Code',N'ChoiceCode',N'TXT',NULL,1,100,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8350,83503,N'ChoiceName',N'choiceName',N'text',N'Choice Name',N'ChoiceName',N'TXT',NULL,1,200,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8350,83504,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8350,83505,N'Notes',N'notes',N'text',N'Notes',N'Notes',N'TXA',NULL,NULL,500,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8350,83506,N'GroupId',N'groupId',N'integer',N'Choice Group',N'ChoiceGroup',N'CMB',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8360,83601,N'Id',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8360,83602,N'GroupKey',N'groupKey',N'text',N'Group Key',N'GroupKey',N'TXT',NULL,1,80,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8360,83603,N'GroupName',N'groupName',N'text',N'Group Name',N'GroupName',N'TXT',NULL,1,200,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8360,83604,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8360,83605,N'Notes',N'notes',N'text',N'Notes',N'Notes',N'TXA',NULL,NULL,500,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83701,N'EmployeeId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8370,83702,N'FullName',N'fullName',N'text',N'Employee Name',N'EmployeeName',N'TXT',NULL,1,150,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83703,N'EmployeeCode',N'employeeCode',N'text',N'Employee Code',N'EmployeeCode',N'TXT',NULL,1,30,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83704,N'Description',N'description',N'text',N'Description',N'Description',N'TXA',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83705,N'Email',N'email',N'text',N'Email',N'Email',N'EML',NULL,1,254,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83706,N'Phone',N'phone',N'text',N'Phone',N'Phone',N'TEL',N'phone',NULL,30,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83707,N'Website',N'website',N'text',N'Website',N'Website',N'URL',NULL,NULL,500,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83708,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83709,N'ConsentStatus',N'consentStatus',N'boolean',N'Consent Status',N'ConsentStatus',N'RAD',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83710,N'Age',N'age',N'integer',N'Age',N'Age',N'SPN',N'integer',NULL,NULL,0,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83711,N'LargeReferenceNo',N'largeReferenceNo',N'text',N'Large Reference No',N'LargeReferenceNo',N'NUM',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83712,N'Quantity',N'quantity',N'decimal',N'Quantity',N'Quantity',N'DEC',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83713,N'SalaryAmount',N'salaryAmount',N'decimal',N'Salary Amount',N'SalaryAmount',N'CUR',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83714,N'SalaryCurrencyId',N'salaryCurrencyId',N'integer',N'Salary Currency',N'SalaryCurrency',N'CMB',NULL,1,NULL,NULL,NULL,NULL,NULL,N'Currency',NULL,NULL,NULL),
 (8370,83715,N'GrowthPercent',N'growthPercent',N'decimal',N'Growth Percent',N'GrowthPercent',N'PCT',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83716,N'ApproximateMeasurement',N'approximateMeasurement',N'float',N'Approximate Measurement',N'ApproximateMeasurement',N'NUM',N'float',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83717,N'BirthDate',N'birthDate',N'date',N'Birth Date',N'BirthDate',N'DAT',N'date',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83718,N'WorkStartTime',N'workStartTime',N'text',N'Work Start Time',N'WorkStartTime',N'TIM',N'time',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83719,N'MeetingLocalAt',N'meetingLocalAt',N'text',N'Meeting Local At',N'MeetingLocalAt',N'DTM',N'localDateTime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83720,N'MeetingTimeZoneId',N'meetingTimeZoneId',N'integer',N'Meeting Timezone',N'MeetingTimezone',N'CMB',NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'TimeZone',NULL,NULL,NULL),
 (8370,83721,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8370,83722,N'RecordedAt',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8370,83723,N'ExternalGuid',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8370,83724,N'CustomLabel',N'customLabel',N'text',N'Custom Label',N'CustomLabel',N'CMB',NULL,NULL,100,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83725,N'DepartmentId',N'departmentId',N'integer',N'Department',N'Department',N'LKP',NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'Department',NULL,NULL,N'lookup.department'),
 (8370,83726,N'ManagerEmployeeId',N'managerEmployeeId',N'integer',N'Manager',N'Manager',N'LKP',NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'EmployeeManager',NULL,NULL,N'lookup.manager'),
 (8370,83727,N'CountryId',N'countryId',N'integer',N'Country',N'Country',N'LKP',NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'Country',NULL,NULL,N'lookup.country'),
 (8370,83728,N'StateId',N'stateId',N'integer',N'State',N'State',N'LKP',NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'StateByCountry',NULL,NULL,N'lookup.state'),
 (8370,83729,N'CityId',N'cityId',N'integer',N'City',N'City',N'LKP',NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'CityByState',NULL,NULL,N'lookup.city'),
 (8370,83730,N'GenderChoiceId',N'genderChoiceId',N'integer',N'Gender',N'Gender',N'CMB',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,N'id',N'manage.appChoices'),
 (8370,83731,N'StatusChoiceId',N'statusChoiceId',N'integer',N'Employment Status',N'EmploymentStatus',N'CMB',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,2,N'id',N'manage.appChoices'),
 (8370,83732,N'EmploymentTypeChoiceId',N'employmentTypeChoiceId',N'integer',N'Employment Type',N'EmploymentType',N'CMB',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,3,N'id',N'manage.appChoices'),
 (8370,83733,N'SourceChoiceId',N'sourceChoiceId',N'integer',N'Source',N'Source',N'CMB',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,4,N'id',N'manage.appChoices'),
 (8370,83734,N'ModifiedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8370,83735,N'NotesHtml',N'notesHtml',N'text',N'Employee Notes',N'EmployeeNotes',N'RTE',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83736,N'ExtraDataJson',N'extraDataJson',N'text',N'Extra Data JSON',N'ExtraDataJson',N'JSE',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83737,N'PhotoFileId',N'photoFileId',N'integer',N'Photo',N'Photo',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83738,N'ResumeFileId',N'resumeFileId',N'integer',N'Résumé',N'Resume',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83750,N'RemoteWorkAllowed',N'remoteWorkAllowed',N'boolean',N'Remote Work Allowed',N'RemoteWorkAllowed',N'SWT',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83751,N'PreferredContactMethodsJson',N'preferredContactMethods',N'text',N'Preferred Contact Methods',N'PreferredContactMethods',N'MCB',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8380,83801,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8380,83802,N'Name',N'name',N'text',N'Name',N'Name',N'TXT',NULL,1,150,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8380,83803,N'Code',N'code',N'text',N'Code',N'Code',N'TXT',NULL,1,30,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8380,83804,N'CityName',N'cityName',N'text',N'City Name',N'CityName',N'TXT',NULL,NULL,150,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8380,83805,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8380,83806,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8380,83807,N'Category',N'category',N'text',N'Department Category',N'DepartmentCategory',N'DRP',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8390,83901,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8390,83902,N'Name',N'name',N'text',N'Name',N'Name',N'TXT',NULL,1,150,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8390,83903,N'Code',N'code',N'text',N'Code',N'Code',N'TXT',NULL,1,30,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8390,83904,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8390,83905,N'ApplicationAreasJson',N'applicationAreas',N'text',N'Application Areas',N'ApplicationAreas',N'MCB',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8400,84001,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8400,84002,N'Name',N'name',N'text',N'Name',N'Name',N'TXT',NULL,1,150,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8400,84003,N'IsoCode',N'isoCode',N'text',N'ISO Code',N'IsoCode',N'TXT',NULL,1,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8400,84004,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8410,84101,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8410,84102,N'Name',N'name',N'text',N'Name',N'Name',N'TXT',NULL,1,150,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8410,84103,N'Code',N'code',N'text',N'Code',N'Code',N'TXT',NULL,1,30,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8410,84104,N'CountryId',N'countryId',N'integer',N'Country',N'Country',N'DRP',NULL,1,NULL,NULL,NULL,NULL,NULL,N'Country',NULL,NULL,NULL),
 (8410,84105,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8420,84201,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8420,84202,N'Name',N'name',N'text',N'Name',N'Name',N'TXT',NULL,1,150,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8420,84203,N'Code',N'code',N'text',N'Code',N'Code',N'TXT',NULL,1,30,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8420,84204,N'StateId',N'stateId',N'integer',N'State',N'State',N'DRP',NULL,1,NULL,NULL,NULL,NULL,NULL,N'State',NULL,NULL,NULL),
 (8420,84205,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8430,84301,N'DocumentId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8430,84302,N'Title',N'title',N'text',N'Document title',N'DocumentTitle',N'TXT',NULL,1,200,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8430,84303,N'DocumentTypeChoiceId',N'documentTypeChoiceId',N'integer',N'Document type',N'DocumentType',N'CMB',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,5,N'id',N'manage.appChoices'),
 (8430,84304,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8430,84305,N'ModifiedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8430,84307,N'DeletedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8430,84308,N'RestoreUntilUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8440,84401,N'NoteId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8440,84402,N'Subject',N'subject',N'text',N'Subject',N'Subject',N'TXT',NULL,1,200,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8440,84403,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8440,84404,N'ModifiedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8440,84405,N'NoteHtml',N'noteHtml',N'text',N'Note body',N'NoteBody',N'RTE',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8450,84501,N'ApplicationLogId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84502,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84503,N'Module',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84504,N'EventKind',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84505,N'LogType',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84506,N'Message',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84507,N'StatusCode',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84508,N'RequestId',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84509,N'UserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84510,N'Source',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84511,N'DurationMs',NULL,N'float',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84512,N'Outcome',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84513,N'HttpMethod',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84514,N'Route',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84515,N'Severity',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8450,84516,N'Application',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8470,84701,N'UserId',N'id',N'integer',N'User ID',N'UserId',N'NUM',NULL,NULL,NULL,0,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84702,N'UserCode',N'userCode',N'text',N'Login ID',N'LoginId',N'TXT',NULL,NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84703,N'DisplayName',N'displayName',N'text',N'Display name',N'DisplayName',N'TXT',NULL,NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84704,N'Email',N'email',N'text',N'Email',N'Email',N'TXT',NULL,NULL,254,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84705,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84706,N'ActivatedUtc',N'activatedUtc',N'datetime',N'Activated',N'ActivatedUtc',N'DTM',N'instant',NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84707,N'CreatedUtc',N'createdUtc',N'datetime',N'Created',N'CreatedUtc',N'DTM',N'instant',NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84708,N'FailedLoginCount',N'failedLoginCount',N'integer',N'Failed login attempts',N'FailedLoginAttempts',N'NUM',NULL,NULL,NULL,0,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84709,N'LockedUntilUtc',N'lockedUntilUtc',N'datetime',N'Locked until',N'LockedUntilUtc',N'DTM',N'instant',NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8470,84710,N'PasswordChangedUtc',N'passwordChangedUtc',N'datetime',N'Password changed on',N'PasswordChangedUtc',N'DTM',N'instant',NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL),
 (8480,84801,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8480,84802,N'Name',N'name',N'text',N'Name',N'Name',N'TXT',NULL,1,150,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8480,84803,N'Code',N'code',N'text',N'Code',N'Code',N'TXT',NULL,1,30,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8480,84804,N'Description',N'description',N'text',N'Description',N'Description',N'TXT',NULL,NULL,500,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8480,84805,N'IsActive',N'isActive',N'boolean',N'Active',N'Active',N'CHK',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8480,84806,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84901,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84902,N'UserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84903,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84904,N'ExpiresUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84905,N'AbsoluteExpiresUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84906,N'RememberMe',NULL,N'boolean',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84907,N'RevokedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84908,N'Status',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84909,N'DeviceLabel',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84910,N'LastActivityUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8490,84911,N'IsCurrent',NULL,N'boolean',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85001,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85002,N'TargetUserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85003,N'ActorUserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85004,N'Action',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85005,N'Result',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85006,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85007,N'RelatedRoleId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85008,N'RelatedRoleCode',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85009,N'RelatedRoleName',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8500,85010,N'CorrelationId',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85101,N'UserRoleId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85102,N'UserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85103,N'RoleId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85104,N'UserCode',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85105,N'UserName',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85106,N'RoleCode',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85107,N'RoleName',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85108,N'UserActive',NULL,N'boolean',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85109,N'RoleActive',NULL,N'boolean',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85110,N'AssignedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8510,85111,N'AssignedByUserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8520,85201,N'UserRoleId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8520,85202,N'UserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8520,85203,N'RoleId',N'roleId',N'integer',N'Role',N'Role',N'LKP',NULL,1,NULL,NULL,NULL,NULL,NULL,N'Role',NULL,NULL,N'lookup.role'),
 (8520,85204,N'AssignedByUserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8520,85205,N'AssignedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8530,85301,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8540,85401,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85501,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85502,N'DocumentId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85503,N'EntityTypeId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85504,N'EntityId',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85505,N'VersionNo',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85506,N'OriginalName',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85507,N'MimeType',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85508,N'ByteLength',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85509,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85510,N'CreatedByUserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8550,85511,N'IsCurrent',NULL,N'boolean',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8560,85601,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8570,85701,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85801,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85802,N'EmployeeId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85803,N'EntityTypeId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85804,N'EntityId',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85805,N'Kind',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85806,N'FileAssetId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85807,N'VersionNo',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85808,N'OriginalName',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85809,N'MimeType',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85810,N'CreatedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85811,N'CreatedByUserId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8580,85812,N'IsCurrent',NULL,N'boolean',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8590,85901,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8600,86001,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8600,86011,N'CleanupClaimId',NULL,N'text',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8600,86012,N'CleanupClaimedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8600,86013,N'ContentPurgedUtc',NULL,N'datetime',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8600,86014,N'CleanupAttempts',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8610,86101,N'Id',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8610,86102,N'AppChoiceId',NULL,N'integer',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL),
 (8610,86103,N'LanguageCode',N'language',N'text',N'Language code',N'LanguageCode',N'CMB',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8610,86104,N'DisplayLabel',N'displayLabel',N'text',N'Translated label',N'TranslatedLabel',N'TXT',NULL,1,200,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL);
 DECLARE @extension TABLE([TableId] int NOT NULL, [ColumnId] int NOT NULL, [ValueAdapterKey] varchar(60) NULL, [Placeholder] nvarchar(200) NULL, [PlaceholderKey] nvarchar(128) NULL, [HelpText] nvarchar(500) NULL, [HelpTextKey] nvarchar(128) NULL, [Min] decimal(38,10) NULL, [Max] decimal(38,10) NULL, [Step] decimal(38,10) NULL, [IsDisabled] bit NULL, [Clearable] bit NULL, [Searchable] bit NULL, [Creatable] bit NULL, [OptionLoadingMode] varchar(10) NULL, [OptionSearchMode] varchar(10) NULL, [OptionColumnsJson] nvarchar(max) NULL, [OptionDependsOnJson] nvarchar(max) NULL, [OptionsJson] nvarchar(max) NULL, [FormatJson] nvarchar(max) NULL, [ControlSettingsJson] nvarchar(max) NULL, [ValidationSettingsJson] nvarchar(max) NULL,PRIMARY KEY(TableId,ColumnId));
 INSERT @extension([TableId],[ColumnId],[ValueAdapterKey],[Placeholder],[PlaceholderKey],[HelpText],[HelpTextKey],[Min],[Max],[Step],[IsDisabled],[Clearable],[Searchable],[Creatable],[OptionLoadingMode],[OptionSearchMode],[OptionColumnsJson],[OptionDependsOnJson],[OptionsJson],[FormatJson],[ControlSettingsJson],[ValidationSettingsJson]) VALUES
 (8320,83202,NULL,N'Select Employee',N'SelectEmployee',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'lazy',N'server',NULL,NULL,NULL,NULL,NULL,NULL),
 (8320,83203,NULL,N'Select Phone Type',N'SelectPhoneType',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'["Mobile","Residence","Business","Other"]',NULL,N'{"RetainCurrentOption":true}',NULL),
 (8330,83302,NULL,N'Select Owner',N'SelectOwner',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8330,83303,NULL,N'Select Address Type',N'SelectAddressType',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'["Mailing","Business","Home","Other"]',NULL,N'{"RetainCurrentOption":true}',NULL),
 (8330,83304,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Rows":4}',NULL),
 (8330,83402,NULL,N'Select Entity Type',N'SelectEntityType',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8350,83502,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8350,83503,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8350,83505,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical","Rows":3}',NULL),
 (8350,83506,NULL,N'Select a group',N'SelectAGroup',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8360,83602,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8360,83603,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8360,83605,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical","Rows":3}',NULL),
 (8370,83706,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null}'),
 (8370,83710,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83711,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null,"ExactNumber":{"kind":"bigint"}}'),
 (8370,83712,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"ExactNumber":{"kind":"decimal","scale":3}}'),
 (8370,83713,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"ExactNumber":{"kind":"decimal","scale":4}}'),
 (8370,83714,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'eager',N'local',NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83715,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"ExactNumber":{"kind":"decimal","scale":4,"percent":true}}'),
 (8370,83717,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null}'),
 (8370,83718,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null}'),
 (8370,83719,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null}'),
 (8370,83720,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'eager',N'local',NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null}'),
 (8370,83724,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,N'{"RetainCurrentOption":true}',N'{"EmptyValue":null}'),
 (8370,83725,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'[{"key":"code","header":"Code"},{"key":"label","header":"Name"},{"key":"cityName","header":"CityName"}]',NULL,NULL,NULL,NULL,NULL),
 (8370,83726,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83727,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83728,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"countryId":"countryId"}',NULL,NULL,N'{"ResetOnFilterChange":false}',NULL),
 (8370,83729,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"stateId":"stateId"}',NULL,NULL,N'{"ResetOnFilterChange":false}',NULL),
 (8370,83730,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83731,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83732,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8370,83733,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'[{"key":"code","header":"Code","searchable":true},{"key":"label","header":"Name"}]',NULL,NULL,NULL,NULL,NULL),
 (8370,83736,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null}'),
 (8370,83737,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"ComponentType":"Textbox"}',NULL),
 (8370,83738,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"ComponentType":"Textbox"}',NULL),
 (8370,83751,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0,NULL,NULL,NULL,NULL,NULL,N'[{"Value":"email","LabelKey":"Email","Label":"Email"},{"Value":"phone","LabelKey":"Phone","Label":"Phone"},{"Value":"sms","LabelKey":"Sms","Label":"SMS"}]',NULL,NULL,NULL),
 (8380,83804,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null}'),
 (8380,83807,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,N'[{"Value":"operations","LabelKey":"Operations","Label":"Operations"},{"Value":"support","LabelKey":"Support","Label":"Support"},{"Value":"management","LabelKey":"Management","Label":"Management"}]',NULL,NULL,N'{"EmptyValue":null}'),
 (8390,83905,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'[{"Value":"web","LabelKey":"Web","Label":"Web"},{"Value":"desktop","LabelKey":"Desktop","Label":"Desktop"},{"Value":"mobile","LabelKey":"Mobile","Label":"Mobile"},{"Value":"data","LabelKey":"Data","Label":"Data"},{"Value":"operations","LabelKey":"Operations","Label":"Operations"}]',NULL,NULL,NULL),
 (8410,84104,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'eager',N'local',NULL,NULL,NULL,NULL,NULL,NULL),
 (8420,84204,N'NullableNumericOption',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'eager',N'local',NULL,NULL,NULL,NULL,NULL,NULL),
 (8430,84302,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8430,84303,NULL,N'No document type',N'NoDocumentType',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8440,84402,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8440,84405,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL),
 (8470,84705,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL),
 (8480,84804,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"EmptyValue":null}'),
 (8520,85203,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'[{"key":"code","header":"Code"},{"key":"label","header":"Name"}]',NULL,NULL,NULL,N'{"LookupInputMode":"combobox"}',N'{"EmptyValue":null}'),
 (8610,86103,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'[{"Value":"en","Label":"English"},{"Value":"hi","Label":"हिंदी"}]',NULL,N'{"Layout":"vertical"}',NULL),
 (8610,86104,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,N'{"Layout":"vertical"}',NULL);
 IF EXISTS(SELECT 1 FROM @core s LEFT JOIN dbo.AppColumns c ON c.ColumnId=s.ColumnId WHERE c.ColumnId IS NULL OR c.TableId<>s.TableId OR c.ColumnName<>s.ColumnName OR c.DataType<>s.DataType)
  THROW 51056,'Fresh setup prerequisite missing or inconsistent: registered column metadata (seed 026).',1;
 -- Never overwrite metadata manually entered between DDL and initial seed.
 IF EXISTS(SELECT 1 FROM @core s JOIN dbo.AppColumns c ON c.ColumnId=s.ColumnId WHERE c.[ColumnHeader] IS NOT NULL OR c.[LabelKey] IS NOT NULL OR c.[ControlType] IS NOT NULL OR c.[ValueKind] IS NOT NULL OR c.[IsRequired] IS NOT NULL OR c.[Length] IS NOT NULL OR c.[Precision] IS NOT NULL OR c.[IsReadOnly] IS NOT NULL OR c.[IsHidden] IS NOT NULL OR c.[IncludedInForm] IS NOT NULL OR c.[SourceKey] IS NOT NULL OR c.[ChoiceGroupId] IS NOT NULL OR c.[ChoiceValueMode] IS NOT NULL OR c.[ActionKey] IS NOT NULL OR c.FieldName IS NOT NULL)
  OR EXISTS(SELECT 1 FROM @core s JOIN dbo.AppColumnProperties p ON p.TableId=s.TableId AND p.ColumnId=s.ColumnId)
  THROW 51056,'Existing UI metadata found before initial seed; reconcile manually instead of overwriting.',1;
 IF EXISTS(SELECT 1 FROM @core s WHERE s.ChoiceGroupId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.AppChoicesGroups g WHERE g.Id=s.ChoiceGroupId AND g.IsDeleted=0))
  THROW 51056,'Referenced AppChoices group missing.',1;
 UPDATE c SET c.[FieldName]=s.[FieldName],
  c.[ColumnHeader]=s.[ColumnHeader],
  c.[LabelKey]=s.[LabelKey],
  c.[ControlType]=s.[ControlType],
  c.[ValueKind]=s.[ValueKind],
  c.[IsRequired]=s.[IsRequired],
  c.[Length]=s.[Length],
  c.[Precision]=s.[Precision],
  c.[IsReadOnly]=s.[IsReadOnly],
  c.[IsHidden]=s.[IsHidden],
  c.[IncludedInForm]=s.[IncludedInForm],
  c.[SourceKey]=s.[SourceKey],
  c.[ChoiceGroupId]=s.[ChoiceGroupId],
  c.[ChoiceValueMode]=s.[ChoiceValueMode],
  c.[ActionKey]=s.[ActionKey]
 FROM dbo.AppColumns c JOIN @core s ON s.TableId=c.TableId AND s.ColumnId=c.ColumnId;
 INSERT dbo.AppColumnProperties([TableId],[ColumnId],[ValueAdapterKey],[Placeholder],[PlaceholderKey],[HelpText],[HelpTextKey],[Min],[Max],[Step],[IsDisabled],[Clearable],[Searchable],[Creatable],[OptionLoadingMode],[OptionSearchMode],[OptionColumnsJson],[OptionDependsOnJson],[OptionsJson],[FormatJson],[ControlSettingsJson],[ValidationSettingsJson]) SELECT [TableId],[ColumnId],[ValueAdapterKey],[Placeholder],[PlaceholderKey],[HelpText],[HelpTextKey],[Min],[Max],[Step],[IsDisabled],[Clearable],[Searchable],[Creatable],[OptionLoadingMode],[OptionSearchMode],[OptionColumnsJson],[OptionDependsOnJson],[OptionsJson],[FormatJson],[ControlSettingsJson],[ValidationSettingsJson] FROM @extension;
 EXEC sys.sp_addextendedproperty @name=N'AppColumnDefaultsV1Seeded',@value=N'V7 schema baseline',@level0type=N'SCHEMA',@level0name=N'dbo',@level1type=N'TABLE',@level1name=N'AppColumns';
 END;
 COMMIT;
END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK; THROW; END CATCH;
GO

-- Source: SeedData/028_ModuleStructureMetadata.sql
-- Scope  : Integration
-- Module : ModuleStructureMetadata
-- oc05 to oc06: navigation and toolbar metadata only; no business or log records changed.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.AppTabs SET TabType=N'Detail' WHERE TabId=2002 AND TabType=N'Section';
    DECLARE @Actions TABLE (TabId int, ActionId int, PreferredOrder int);
    INSERT @Actions VALUES (1402,10,2),(1502,10,2),(2002,105,0),
        (2101,1,0),(2101,111,1),(2101,14,2),(2101,15,3),(2101,101,4),(2101,102,5),(2101,104,6),
        (2102,9,0),(2102,105,1);
    INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
    SELECT a.TabId,N'',a.ActionId,
        COALESCE((SELECT MAX(t.ActionOrder)+1 FROM dbo.ToolbarActions t WHERE t.ChildTabId=a.TabId AND t.SectionId=N''),0)
        + ROW_NUMBER() OVER(PARTITION BY a.TabId ORDER BY a.PreferredOrder)-1
    FROM @Actions a
    WHERE EXISTS (SELECT 1 FROM dbo.AppTabs t WHERE t.TabId=a.TabId)
      AND NOT EXISTS (SELECT 1 FROM dbo.ToolbarActions t WHERE t.ChildTabId=a.TabId AND t.SectionId=N'' AND t.ActionId=a.ActionId);
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- Source: SeedData/029_PersonalNotificationMetadata.sql
-- Scope  : Base
-- Module : PersonalNotificationMetadata
-- Personal notification metadata, no recipient data or passwords.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.AppTables WHERE TableId=8620 AND (TableName<>N'NotificationRecipientGridRows' OR PrimaryKeyColumnId<>86201)) THROW 51060,'Notification table allocation conflict',1;
IF NOT EXISTS (SELECT 1 FROM dbo.AppTables WHERE TableId=8620)
 INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8620,N'NotificationRecipientGridRows',86201,N'My Notifications');
DECLARE @Columns TABLE (ColumnId int, ColumnName sysname, DataType nvarchar(32), Header nvarchar(150), Hidden bit, Searchable bit, ValueKind nvarchar(24), Width int);
INSERT @Columns VALUES
(86201,N'NotificationId',N'integer',N'ID',1,0,NULL,110),
(86202,N'Severity',N'text',N'Severity',0,1,NULL,125),
(86203,N'EventType',N'text',N'Event',0,1,NULL,210),
(86204,N'RelatedEntityName',N'text',N'Related record',0,1,NULL,190),
(86205,N'CreatedUtc',N'datetime',N'Received',0,0,N'instant',180),
(86206,N'State',N'text',N'Status',0,1,NULL,135),
(86207,N'ReadUtc',N'datetime',N'Read on',0,0,N'instant',180),
(86208,N'PostponedUntilUtc',N'datetime',N'Postponed until',1,0,N'instant',180),
(86209,N'StartsUtc',N'datetime',N'Starts on',1,0,N'instant',180),
(86210,N'ExpiresUtc',N'datetime',N'Expires on',1,0,N'instant',180);
IF EXISTS (SELECT 1 FROM dbo.AppColumns a JOIN @Columns c ON a.ColumnId=c.ColumnId WHERE a.TableId<>8620 OR a.ColumnName<>c.ColumnName OR a.DataType<>c.DataType) THROW 51060,'Notification column allocation conflict',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm)
 SELECT c.ColumnId,8620,c.ColumnName,c.DataType,1,0 FROM @Columns c WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=c.ColumnId);
DECLARE @Grids TABLE (GridId int PRIMARY KEY);
INSERT @Grids VALUES (1033),(1034),(1035),(1036);
IF EXISTS(SELECT 1 FROM dbo.AppGrids a JOIN @Grids g ON a.GridId=g.GridId WHERE a.TableId<>8620 OR a.RowIdColumnId<>86201 OR a.OpenTabId<>2302) THROW 51060,'Notification grid allocation conflict',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,8620,86201,2302,1,'Specialized','Notification' FROM @Grids g WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=g.GridId);
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId)
 SELECT GridId,GridId,8620,NULL,NULL FROM @Grids g WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=g.GridId);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth)
 SELECT g.GridId,c.ColumnId,c.Header,c.ColumnId-86201,c.Hidden,0,c.DataType,c.Searchable,c.ValueKind,c.Width FROM @Grids g CROSS JOIN @Columns c
 WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=g.GridId AND a.ColumnId=c.ColumnId);
IF NOT EXISTS(SELECT 1 FROM dbo.AppPages WHERE PageID=2300)
 INSERT dbo.AppPages(PageID,PageName,PageTitle,PageKey,PrimaryTableID,ShowInMenu,SortOrder,IsActive) VALUES(2300,N'My Notifications',N'My Notifications',N'myNotifications',8620,1,12,1);
DECLARE @Tabs TABLE(TabId int, TabName nvarchar(128), TabTitle nvarchar(200), TabType nvarchar(40), SortOrder int, GridId int NULL);
INSERT @Tabs VALUES
(2301,N'inbox',N'Inbox',N'List',1,1033),
(2302,N'detail',N'Detail',N'Detail',2,NULL),
(2303,N'needs-action',N'Needs Action',N'List',3,1034),
(2304,N'postponed',N'Postponed',N'List',4,1035),
(2305,N'history',N'History',N'List',5,1036),
(2307,N'preferences',N'Preferences',N'Detail',6,NULL);
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive)
 SELECT TabID,TabName,TabTitle,TabType,SortOrder,GridID,1,1 FROM @Tabs t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTabs a WHERE a.TabID=t.TabID);
IF NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID=900100)
 INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,PageID,PositionIndex) VALUES(900100,'Page',2300,12);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex)
 SELECT 910099+SortOrder,'Tab',900100,TabID,SortOrder FROM @Tabs t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings a WHERE a.LayoutID=910099+t.SortOrder);
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
 SELECT t.TabID,N'',a.ActionId,a.ActionOrder FROM @Tabs t CROSS JOIN (VALUES (111,0),(14,1),(15,2),(101,3),(102,4),(106,5),(104,6)) a(ActionId,ActionOrder)
 WHERE t.GridId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions x WHERE x.ChildTabId=t.TabID AND x.SectionId=N'' AND x.ActionId=a.ActionId);
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
 SELECT 2302,N'',105,0 WHERE NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions WHERE ChildTabId=2302 AND SectionId=N'' AND ActionId=105);
DECLARE @Sections TABLE(SectionId int, Name nvarchar(128), Title nvarchar(200), ParentLayoutId int, SortOrder int, LayoutId int);
INSERT @Sections VALUES
(230201,N'my-notification-information',N'Notification Information',910101,1,930100),
(230202,N'my-notification-action',N'Action Information',910101,2,930101),
(230203,N'my-notification-message',N'Message',910101,3,930102),
(230204,N'my-notification-history',N'Activity History',910101,4,930103),
(230701,N'my-notifications-browser-alerts',N'Browser Alerts',910105,1,930104),
(230702,N'my-notifications-quiet-hours',N'Quiet Hours',910105,2,930105);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible)
 SELECT SectionId,Name,Title,N'Form',SortOrder,1,1,1 FROM @Sections s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppSections a WHERE a.SectionID=s.SectionId);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex)
 SELECT LayoutId,'Section',ParentLayoutId,SectionId,SortOrder FROM @Sections s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings a WHERE a.LayoutID=s.LayoutId);
COMMIT;
GO

-- Source: SeedData/030_NotificationManagementMetadata.sql
-- Scope  : Base
-- Module : NotificationManagementMetadata
-- Notification management and sender-scoped grids. No data records.
SET XACT_ABORT ON;
IF EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8630 AND (TableName<>N'NotificationPublishedGridRows' OR PrimaryKeyColumnId<>86301)) THROW 51060,'Notification management table allocation conflict',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=8630)
 INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8630,N'NotificationPublishedGridRows',86301,N'Published Notifications');
DECLARE @Columns TABLE(ColumnId int,ColumnName sysname,DataType nvarchar(32),Header nvarchar(150),Hidden bit,Searchable bit,ValueKind nvarchar(24),Width int);
INSERT @Columns VALUES
(86211,N'Subject',N'text',N'Subject',0,1,NULL,240),
(86212,N'Category',N'text',N'Category',1,1,NULL,120),
(86213,N'LockMode',N'text',N'Lock mode',1,1,NULL,160),
(86301,N'NotificationId',N'integer',N'ID',1,0,NULL,110),
(86302,N'Subject',N'text',N'Subject',0,1,NULL,240),
(86303,N'Severity',N'text',N'Severity',0,1,NULL,115),
(86304,N'LockMode',N'text',N'Lock mode',0,1,NULL,170),
(86305,N'Category',N'text',N'Category',0,1,NULL,130),
(86306,N'SenderUserId',N'integer',N'Sender ID',1,0,NULL,100),
(86307,N'CreatedUtc',N'datetime',N'Created',0,0,N'instant',180),
(86308,N'StartsUtc',N'datetime',N'Starts',0,0,N'instant',180),
(86309,N'ExpiresUtc',N'datetime',N'Expires',1,0,N'instant',180),
(86310,N'Recipients',N'integer',N'Recipients',0,0,NULL,95),
(86311,N'ReadCount',N'integer',N'Read',0,0,NULL,90),
(86312,N'AcknowledgedCount',N'integer',N'Acknowledged',0,0,NULL,120),
(86313,N'ClosedCount',N'integer',N'Closed',1,0,NULL,95);
IF EXISTS(SELECT 1 FROM dbo.AppColumns a JOIN @Columns c ON a.ColumnId=c.ColumnId WHERE a.TableId<>CASE WHEN c.ColumnId<86301 THEN 8620 ELSE 8630 END OR a.ColumnName<>c.ColumnName OR a.DataType<>c.DataType) THROW 51060,'Notification column allocation conflict',1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm)
 SELECT c.ColumnId,CASE WHEN c.ColumnId<86301 THEN 8620 ELSE 8630 END,c.ColumnName,c.DataType,1,0 FROM @Columns c WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns a WHERE a.ColumnId=c.ColumnId);
DECLARE @Grids TABLE(GridId int PRIMARY KEY,TableId int,RowId int,OpenTabId int);
INSERT @Grids VALUES (1037,8630,86301,2402),(1038,8630,86301,2308);
IF EXISTS(SELECT 1 FROM dbo.AppGrids a JOIN @Grids g ON a.GridId=g.GridId WHERE a.TableId<>g.TableId OR a.RowIdColumnId<>g.RowId OR a.OpenTabId<>g.OpenTabId) THROW 51060,'Notification management grid allocation conflict',1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT GridId,TableId,RowId,OpenTabId,1,'Specialized','Notification' FROM @Grids g WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids a WHERE a.GridId=g.GridId);
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId)
 SELECT GridId,GridId,TableId,NULL,NULL FROM @Grids g WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources a WHERE a.SourceId=g.GridId);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth)
 SELECT g.GridId,c.ColumnId,c.Header,c.ColumnId-86301,c.Hidden,0,c.DataType,c.Searchable,c.ValueKind,c.Width FROM @Grids g CROSS JOIN @Columns c
 WHERE c.ColumnId>=86301 AND NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=g.GridId AND a.ColumnId=c.ColumnId);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth)
 SELECT g.GridId,c.ColumnId,c.Header,c.ColumnId-86201,c.Hidden,0,c.DataType,c.Searchable,c.ValueKind,c.Width FROM (VALUES(1033),(1034),(1035),(1036)) g(GridId) CROSS JOIN @Columns c
 WHERE c.ColumnId<86301 AND NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns a WHERE a.GridId=g.GridId AND a.ColumnId=c.ColumnId);
UPDATE dbo.AppGrids SET SchemaVersion=2 WHERE GridId IN (1033,1034,1035,1036) AND SchemaVersion<2;
IF NOT EXISTS(SELECT 1 FROM dbo.AppPages WHERE PageID=2400)
 INSERT dbo.AppPages(PageID,PageName,PageTitle,PageKey,PrimaryTableID,ShowInMenu,SortOrder,IsActive) VALUES(2400,N'Notification Management',N'Notification Management',N'notificationManagement',8630,1,13,1);
DECLARE @Tabs TABLE(TabId int,TabName nvarchar(128),TabTitle nvarchar(200),TabType nvarchar(40),SortOrder int,GridId int NULL,ParentLayout int,LayoutId int);
INSERT @Tabs VALUES
(2306,N'sent',N'Sent',N'List',7,1038,900100,910106),
(2308,N'sent-detail',N'Sent Detail',N'Detail',8,NULL,900100,910107),
(2401,N'list',N'List',N'List',1,1037,900101,910108),
(2402,N'detail',N'Detail',N'Detail',2,NULL,900101,910109),
(2403,N'recipients',N'Recipients',N'Detail',3,NULL,900101,910110),
(2405,N'delivery',N'Delivery',N'Detail',4,NULL,900101,910111),
(2407,N'compose',N'Compose',N'Detail',5,NULL,900101,910112);
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive)
 SELECT TabID,TabName,TabTitle,TabType,SortOrder,GridID,1,1 FROM @Tabs t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTabs a WHERE a.TabID=t.TabID);
IF NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID=900101)
 INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,PageID,PositionIndex) VALUES(900101,'Page',2400,13);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex)
 SELECT LayoutId,'Tab',ParentLayout,TabID,SortOrder FROM @Tabs t WHERE NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings a WHERE a.LayoutID=t.LayoutId);
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
 SELECT t.TabID,N'',a.ActionId,a.ActionOrder FROM @Tabs t CROSS JOIN (VALUES (111,0),(14,1),(15,2),(101,3),(102,4),(106,5),(104,6)) a(ActionId,ActionOrder)
 WHERE t.GridId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions x WHERE x.ChildTabId=t.TabID AND x.SectionId=N'' AND x.ActionId=a.ActionId);
DECLARE @Sections TABLE(SectionId int,Name nvarchar(128),Title nvarchar(200),ParentLayoutId int,SortOrder int,LayoutId int);
INSERT @Sections VALUES
(240201,N'notification-management-information',N'Notification Information',910109,1,930106),
(240202,N'notification-management-policy',N'Policy snapshot',910109,2,930107),
(240203,N'notification-management-message',N'Message',910109,3,930108),
(230801,N'sent-notification-information',N'Notification Information',910107,1,930109),
(230802,N'sent-notification-policy',N'Policy snapshot',910107,2,930110),
(230803,N'sent-notification-message',N'Message',910107,3,930111),
(240701,N'notification-compose-information',N'Notification Information',910112,1,930112),
(240702,N'notification-compose-recipients',N'Recipient Selection',910112,2,930113),
(240703,N'notification-compose-message',N'Message and confirmation',910112,3,930114),
(240301,N'notification-management-recipients',N'Recipient progress',910110,1,930115);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible)
 SELECT SectionId,Name,Title,N'Form',SortOrder,1,1,1 FROM @Sections s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppSections a WHERE a.SectionID=s.SectionId);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex)
 SELECT LayoutId,'Section',ParentLayoutId,SectionId,SortOrder FROM @Sections s WHERE NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings a WHERE a.LayoutID=s.LayoutId);
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
 SELECT t.TabID,N'',105,0 FROM (VALUES(2308),(2402)) t(TabID) WHERE NOT EXISTS(SELECT 1 FROM dbo.ToolbarActions a WHERE a.ChildTabId=t.TabID AND a.SectionId=N'' AND a.ActionId=105);
GO

-- Source: SeedData/031_NotificationAdminGrids.sql
-- Scope  : Base
-- Module : NotificationAdminGrids
SET XACT_ABORT ON;
BEGIN TRANSACTION;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8640,N'NotificationAdminRecipientRows',86401,N'Recipients');
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86401,8640,N'UserId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86402,8640,N'NotificationId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86403,8640,N'UserCode',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86404,8640,N'DisplayName',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86405,8640,N'State',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86406,8640,N'ReadUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86407,8640,N'ResolvedUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86408,8640,N'ClosedUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86409,8640,N'PostponedUntilUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86410,8640,N'PostponeCount',N'integer',1,0);
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
VALUES(1039,8640,86401,2403,1,'Specialized','Notification');
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) VALUES(1039,1039,8640,NULL,NULL);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86401,N'User ID',0,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86402,N'Notification ID',1,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86403,N'User Code',2,0,0,N'text',1,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86404,N'Display Name',3,0,0,N'text',1,NULL,220);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86405,N'State',4,0,0,N'text',1,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86406,N'Read',5,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86407,N'Acknowledged',6,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86408,N'Closed',7,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86409,N'Postponed until',8,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1039,86410,N'Postpones',9,0,0,N'integer',0,NULL,130);
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel) VALUES(8650,N'NotificationAdminActivityRows',86501,N'Activity');
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86501,8650,N'HistoryId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86502,8650,N'NotificationId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86503,8650,N'UserId',N'integer',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86504,8650,N'UserCode',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86505,8650,N'ActionName',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86506,8650,N'OccurredUtc',N'datetime',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86507,8650,N'Note',N'text',1,0);
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType,IsReadOnly,IncludedInForm) VALUES(86508,8650,N'ActorUserId',N'integer',1,0);
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
VALUES(1040,8650,86501,2404,1,'Specialized','Notification');
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId) VALUES(1040,1040,8650,NULL,NULL);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86501,N'History ID',0,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86502,N'Notification ID',1,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86503,N'User ID',2,1,0,N'integer',0,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86504,N'User Code',3,0,0,N'text',1,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86505,N'Action',4,0,0,N'text',1,NULL,130);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86506,N'Occurred',5,0,0,N'datetime',0,N'instant',180);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86507,N'Note',6,0,0,N'text',1,NULL,220);
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind,ColumnWidth) VALUES(1040,86508,N'Actor ID',7,0,0,N'integer',0,NULL,130);
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive) VALUES(2404,N'activity',N'Activity',N'Detail',6,NULL,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex) VALUES(910113,'Tab',900101,2404,6);
UPDATE dbo.AppSections SET SectionType=N'Grid',GridID=1039 WHERE SectionID=240301;
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,GridID,IsCollapsible,DefaultExpanded,IsVisible) VALUES(240401,N'notification-management-activity',N'Recipient Activity',N'Grid',1,1040,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930116,'Section',910113,240401,1);
COMMIT;
GO

-- Source: SeedData/032_NotificationWorkspacePolicies.sql
-- Scope  : Base
-- Module : NotificationWorkspacePolicies
INSERT dbo.AppNotificationWorkspacePolicies(PolicyVersion,Severity,LockMode,Priority,MaxPostpones,Allow15,Allow60,IsCurrent)
VALUES ('workspace-l1-v1','CriticalL1','ModuleWriteLock',1,3,1,1,1),
       ('workspace-l2-v1','CriticalL2','ApplicationWriteLock',2,1,1,0,1),
       ('workspace-l3-v1','CriticalL3','ApplicationFullLock',100,0,0,0,1);
GO

-- Source: SeedData/033_NotificationWorkspaceTabs.sql
-- Scope  : Base
-- Module : NotificationWorkspaceTabs
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive) VALUES(2406,N'policies',N'Policies',N'Detail',6,NULL,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex) VALUES(910114,'Tab',900101,2406,6);
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive) VALUES(2309,N'compose',N'Compose',N'Detail',9,NULL,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex) VALUES(910115,'Tab',900100,2309,9);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(240601,N'notification-management-policies',N'Notification Policies',N'Form',1,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930117,'Section',910114,240601,1);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(230901,N'my-notification-compose',N'New Notification',N'Form',1,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930118,'Section',910115,230901,1);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(230804,N'sent-notification-recipients',N'Recipient Progress',N'Form',4,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930119,'Section',910107,230804,4);
UPDATE dbo.AppTabs SET SortOrder=4 WHERE TabID=2404;
UPDATE dbo.AppLayoutMappings SET PositionIndex=4 WHERE TabID=2404;
UPDATE dbo.AppTabs SET SortOrder=5 WHERE TabID=2405;
UPDATE dbo.AppLayoutMappings SET PositionIndex=5 WHERE TabID=2405;
UPDATE dbo.AppTabs SET SortOrder=7 WHERE TabID=2407;
UPDATE dbo.AppLayoutMappings SET PositionIndex=7 WHERE TabID=2407;
GO

-- Source: SeedData/034_SentRecipientGrid.sql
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

-- Source: SeedData/035_NotificationDraftSection.sql
-- Scope  : Base
-- Module : NotificationDraftSection
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible)
VALUES(240704,N'notification-compose-drafts',N'Saved drafts',N'Grid',4,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex)
VALUES(930120,'Section',910112,240704,4);
GO

-- Source: Triggers/TR_AppSettings_PreferenceDefaultSignal.sql
-- Scope  : Base
-- Module : TR_AppSettings_PreferenceDefaultSignal
-- Final definition from source 42.
CREATE OR ALTER TRIGGER dbo.TR_AppSettings_PreferenceDefaultSignal ON dbo.AppSettings
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted i FULL JOIN deleted d ON d.SettingKey=i.SettingKey
        WHERE (COALESCE(i.SettingKey,d.SettingKey) LIKE 'format.%'
             OR COALESCE(i.SettingKey,d.SettingKey) LIKE 'grid.%'
             OR COALESCE(i.SettingKey,d.SettingKey) IN ('ui.language','notification.quietHours'))
         AND EXISTS (SELECT i.DefaultValueJson,i.ValueJson,i.IsUserOverridable
                     EXCEPT SELECT d.DefaultValueJson,d.ValueJson,d.IsUserOverridable))
        UPDATE dbo.AppPreferenceDefaultSignal SET Revision=NEWID() WHERE Id=1;
END;
GO

-- Source: Triggers/TR_DocumentOperation_Immutable.sql
-- Scope  : Base
-- Module : TR_DocumentOperation_Immutable
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_DocumentOperation_Immutable ON dbo.DocumentOperations INSTEAD OF UPDATE,DELETE AS
 THROW 51051,'Document action history is immutable.',1;
GO

-- Source: Triggers/TR_DocumentVersion_Immutable.sql
-- Scope  : Base
-- Module : TR_DocumentVersion_Immutable
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_DocumentVersion_Immutable ON dbo.DocumentFileVersions INSTEAD OF UPDATE,DELETE AS
 THROW 51051,'Retained file versions are immutable.',1;
GO

-- Source: Triggers/TR_Document_FileVersion.sql
-- Scope  : Base
-- Module : TR_Document_FileVersion
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_Document_FileVersion ON dbo.Documents AFTER INSERT,UPDATE AS
BEGIN
 SET NOCOUNT ON;
 INSERT dbo.DocumentFileVersions(DocumentId,FileAssetId,VersionNo,CreatedUtc,CreatedByUserId)
 SELECT i.DocumentId,i.FileAssetId,COALESCE((SELECT MAX(v.VersionNo) FROM dbo.DocumentFileVersions v WITH(UPDLOCK,HOLDLOCK) WHERE v.DocumentId=i.DocumentId),0)+1,
 SYSUTCDATETIME(),COALESCE(i.ModifiedByUserId,i.CreatedByUserId)
 FROM inserted i LEFT JOIN deleted d ON d.DocumentId=i.DocumentId WHERE d.DocumentId IS NULL OR d.FileAssetId<>i.FileAssetId;
END;
GO

-- Source: Triggers/TR_Employee_ProfileFileVersion.sql
-- Scope  : Project
-- Module : TR_Employee_ProfileFileVersion
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_Employee_ProfileFileVersion ON dbo.Employee AFTER INSERT,UPDATE AS
BEGIN
 SET NOCOUNT ON;
 INSERT dbo.ProfileFileVersions(EmployeeId,Kind,FileAssetId,VersionNo,CreatedUtc,CreatedByUserId)
 SELECT i.EmployeeId,f.Kind,f.Asset,COALESCE((SELECT MAX(v.VersionNo) FROM dbo.ProfileFileVersions v WITH(UPDLOCK,HOLDLOCK) WHERE v.EmployeeId=i.EmployeeId AND v.Kind=f.Kind),0)+1,
 SYSUTCDATETIME(),COALESCE(i.ModifiedByUserId,i.CreatedByUserId)
 FROM inserted i LEFT JOIN deleted d ON d.EmployeeId=i.EmployeeId
 CROSS APPLY(VALUES('photo',i.PhotoFileId,d.PhotoFileId),('resume',i.ResumeFileId,d.ResumeFileId)) f(Kind,Asset,OldAsset)
 WHERE f.Asset IS NOT NULL AND (d.EmployeeId IS NULL OR f.OldAsset IS NULL OR f.OldAsset<>f.Asset);
END;
GO

-- Source: Triggers/TR_ProfileVersion_Immutable.sql
-- Scope  : Project
-- Module : TR_ProfileVersion_Immutable
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_ProfileVersion_Immutable ON dbo.ProfileFileVersions INSTEAD OF UPDATE,DELETE AS
 THROW 51051,'Retained profile versions are immutable.',1;
GO

-- Source: Verification/AppColumnMetadata.sql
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

-- Source: Verification/FinalInventory.sql
-- Scope  : Integration
-- Module : FinalInventory
SET NOCOUNT ON;
-- Expected object inventory, derived from the original numbered scripts.
IF OBJECT_ID(N'dbo.Addresses', N'U') IS NULL THROW 51990, 'Missing table: Addresses', 1;
IF OBJECT_ID(N'dbo.AppChoiceTranslations', N'U') IS NULL THROW 51990, 'Missing table: AppChoiceTranslations', 1;
IF OBJECT_ID(N'dbo.AppChoices', N'U') IS NULL THROW 51990, 'Missing table: AppChoices', 1;
IF OBJECT_ID(N'dbo.USP_AppChoice_IsUsed', N'P') IS NULL THROW 51990, 'Missing procedure: USP_AppChoice_IsUsed', 1;
IF OBJECT_ID(N'dbo.AppChoicesGroups', N'U') IS NULL THROW 51990, 'Missing table: AppChoicesGroups', 1;
IF OBJECT_ID(N'dbo.AppColumnProperties', N'U') IS NULL THROW 51990, 'Missing table: AppColumnProperties', 1;
IF OBJECT_ID(N'dbo.AppColumns', N'U') IS NULL THROW 51990, 'Missing table: AppColumns', 1;
IF OBJECT_ID(N'dbo.AppGridColumns', N'U') IS NULL THROW 51990, 'Missing table: AppGridColumns', 1;
IF OBJECT_ID(N'dbo.AppGridSources', N'U') IS NULL THROW 51990, 'Missing table: AppGridSources', 1;
IF OBJECT_ID(N'dbo.AppGridUserPreferences', N'U') IS NULL THROW 51990, 'Missing table: AppGridUserPreferences', 1;
IF OBJECT_ID(N'dbo.AppGrids', N'U') IS NULL THROW 51990, 'Missing table: AppGrids', 1;
IF OBJECT_ID(N'dbo.AppLayoutMappings', N'U') IS NULL THROW 51990, 'Missing table: AppLayoutMappings', 1;
IF OBJECT_ID(N'dbo.AppNotificationHistory', N'U') IS NULL THROW 51990, 'Missing table: AppNotificationHistory', 1;
IF OBJECT_ID(N'dbo.AppNotificationOperations', N'U') IS NULL THROW 51990, 'Missing table: AppNotificationOperations', 1;
IF OBJECT_ID(N'dbo.AppNotificationOutbox', N'U') IS NULL THROW 51990, 'Missing table: AppNotificationOutbox', 1;
IF OBJECT_ID(N'dbo.AppNotificationPolicyVersions', N'U') IS NULL THROW 51990, 'Missing table: AppNotificationPolicyVersions', 1;
IF OBJECT_ID(N'dbo.AppNotificationPushSubscriptions', N'U') IS NULL THROW 51990, 'Missing table: AppNotificationPushSubscriptions', 1;
IF OBJECT_ID(N'dbo.AppNotificationRecipients', N'U') IS NULL THROW 51990, 'Missing table: AppNotificationRecipients', 1;
IF OBJECT_ID(N'dbo.AppNotificationSignals', N'U') IS NULL THROW 51990, 'Missing table: AppNotificationSignals', 1;
IF OBJECT_ID(N'dbo.AppNotifications', N'U') IS NULL THROW 51990, 'Missing table: AppNotifications', 1;
IF OBJECT_ID(N'dbo.AppPages', N'U') IS NULL THROW 51990, 'Missing table: AppPages', 1;
IF OBJECT_ID(N'dbo.AppPreferenceDefaultSignal', N'U') IS NULL THROW 51990, 'Missing table: AppPreferenceDefaultSignal', 1;
IF OBJECT_ID(N'dbo.AppSections', N'U') IS NULL THROW 51990, 'Missing table: AppSections', 1;
IF OBJECT_ID(N'dbo.AppSettings', N'U') IS NULL THROW 51990, 'Missing table: AppSettings', 1;
IF OBJECT_ID(N'dbo.AppTables', N'U') IS NULL THROW 51990, 'Missing table: AppTables', 1;
IF OBJECT_ID(N'dbo.AppTabs', N'U') IS NULL THROW 51990, 'Missing table: AppTabs', 1;
IF OBJECT_ID(N'dbo.AppUserPreferences', N'U') IS NULL THROW 51990, 'Missing table: AppUserPreferences', 1;
IF OBJECT_ID(N'dbo.ApplicationLogs', N'U') IS NULL THROW 51990, 'Missing table: ApplicationLogs', 1;
IF OBJECT_ID(N'dbo.City', N'U') IS NULL THROW 51990, 'Missing table: City', 1;
IF OBJECT_ID(N'dbo.Country', N'U') IS NULL THROW 51990, 'Missing table: Country', 1;
IF OBJECT_ID(N'dbo.Currency', N'U') IS NULL THROW 51990, 'Missing table: Currency', 1;
IF OBJECT_ID(N'dbo.Department', N'U') IS NULL THROW 51990, 'Missing table: Department', 1;
IF OBJECT_ID(N'dbo.DocumentFileVersions', N'U') IS NULL THROW 51990, 'Missing table: DocumentFileVersions', 1;
IF OBJECT_ID(N'dbo.DocumentOperations', N'U') IS NULL THROW 51990, 'Missing table: DocumentOperations', 1;
IF OBJECT_ID(N'dbo.Documents', N'U') IS NULL THROW 51990, 'Missing table: Documents', 1;
IF OBJECT_ID(N'dbo.Employee', N'U') IS NULL THROW 51990, 'Missing table: Employee', 1;
IF OBJECT_ID(N'dbo.EntityTypes', N'U') IS NULL THROW 51990, 'Missing table: EntityTypes', 1;
IF OBJECT_ID(N'dbo.FileAsset', N'U') IS NULL THROW 51990, 'Missing table: FileAsset', 1;
IF OBJECT_ID(N'dbo.Notes', N'U') IS NULL THROW 51990, 'Missing table: Notes', 1;
IF OBJECT_ID(N'dbo.Phones', N'U') IS NULL THROW 51990, 'Missing table: Phones', 1;
IF OBJECT_ID(N'dbo.ProfileFileVersions', N'U') IS NULL THROW 51990, 'Missing table: ProfileFileVersions', 1;
IF OBJECT_ID(N'dbo.Roles', N'U') IS NULL THROW 51990, 'Missing table: Roles', 1;
IF OBJECT_ID(N'dbo.Skill', N'U') IS NULL THROW 51990, 'Missing table: Skill', 1;
IF OBJECT_ID(N'dbo.State', N'U') IS NULL THROW 51990, 'Missing table: State', 1;
IF OBJECT_ID(N'dbo.TimeZoneCatalog', N'U') IS NULL THROW 51990, 'Missing table: TimeZoneCatalog', 1;
IF OBJECT_ID(N'dbo.ToolbarActions', N'U') IS NULL THROW 51990, 'Missing table: ToolbarActions', 1;
IF OBJECT_ID(N'dbo.UserAccountActivations', N'U') IS NULL THROW 51990, 'Missing table: UserAccountActivations', 1;
IF OBJECT_ID(N'dbo.UserAccountActivity', N'U') IS NULL THROW 51990, 'Missing table: UserAccountActivity', 1;
IF OBJECT_ID(N'dbo.UserLanguagePreferences', N'U') IS NULL THROW 51990, 'Missing table: UserLanguagePreferences', 1;
IF OBJECT_ID(N'dbo.UserPasswordResets', N'U') IS NULL THROW 51990, 'Missing table: UserPasswordResets', 1;
IF OBJECT_ID(N'dbo.UserRecoveryRequests', N'U') IS NULL THROW 51990, 'Missing table: UserRecoveryRequests', 1;
IF OBJECT_ID(N'dbo.UserRoles', N'U') IS NULL THROW 51990, 'Missing table: UserRoles', 1;
IF OBJECT_ID(N'dbo.UserSessions', N'U') IS NULL THROW 51990, 'Missing table: UserSessions', 1;
IF OBJECT_ID(N'dbo.UserSignInEvents', N'U') IS NULL THROW 51990, 'Missing table: UserSignInEvents', 1;
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL THROW 51990, 'Missing table: Users', 1;
IF OBJECT_ID(N'dbo.RelatedEntityOwners', N'V') IS NULL THROW 51990, 'Missing view: RelatedEntityOwners', 1;
IF OBJECT_ID(N'dbo.DocumentVersionRecords') IS NULL THROW 51990, 'Missing object: DocumentVersionRecords', 1;
IF OBJECT_ID(N'dbo.NotificationPushCandidates') IS NULL THROW 51990, 'Missing object: NotificationPushCandidates', 1;
IF OBJECT_ID(N'dbo.NotificationUserState') IS NULL THROW 51990, 'Missing object: NotificationUserState', 1;
IF OBJECT_ID(N'dbo.ProfileVersionRecords') IS NULL THROW 51990, 'Missing object: ProfileVersionRecords', 1;
IF OBJECT_ID(N'dbo.USP_AppDropdownOptions_Get') IS NULL THROW 51990, 'Missing object: USP_AppDropdownOptions_Get', 1;
IF OBJECT_ID(N'dbo.USP_ApplicationLogs_Purge') IS NULL THROW 51990, 'Missing object: USP_ApplicationLogs_Purge', 1;
IF NOT EXISTS (SELECT 1 FROM sys.parameters WHERE object_id=OBJECT_ID(N'dbo.USP_ApplicationLogs_Purge') AND name=N'@Application' AND max_length=256)
    THROW 51990, 'Application log purge requires application scope.', 1;
IF OBJECT_ID(N'dbo.TR_AppSettings_PreferenceDefaultSignal') IS NULL THROW 51990, 'Missing object: TR_AppSettings_PreferenceDefaultSignal', 1;
IF OBJECT_ID(N'dbo.TR_DocumentOperation_Immutable') IS NULL THROW 51990, 'Missing object: TR_DocumentOperation_Immutable', 1;
IF OBJECT_ID(N'dbo.TR_DocumentVersion_Immutable') IS NULL THROW 51990, 'Missing object: TR_DocumentVersion_Immutable', 1;
IF OBJECT_ID(N'dbo.TR_Document_FileVersion') IS NULL THROW 51990, 'Missing object: TR_Document_FileVersion', 1;
IF OBJECT_ID(N'dbo.TR_Employee_ProfileFileVersion') IS NULL THROW 51990, 'Missing object: TR_Employee_ProfileFileVersion', 1;
IF OBJECT_ID(N'dbo.TR_ProfileVersion_Immutable') IS NULL THROW 51990, 'Missing object: TR_ProfileVersion_Immutable', 1;
IF OBJECT_ID(N'dbo.UserRoleAssignments') IS NULL THROW 51990, 'Missing object: UserRoleAssignments', 1;
IF OBJECT_ID(N'dbo.UserSessionRecords') IS NULL THROW 51990, 'Missing object: UserSessionRecords', 1;
IF OBJECT_ID(N'dbo.fn_ApplicationLogViewerRows') IS NULL THROW 51990, 'Missing object: fn_ApplicationLogViewerRows', 1;
IF OBJECT_ID(N'dbo.fn_GridCsvCellSql') IS NULL THROW 51990, 'Missing object: fn_GridCsvCellSql', 1;
IF OBJECT_ID(N'dbo.fn_GridRuleConditionSql') IS NULL THROW 51990, 'Missing object: fn_GridRuleConditionSql', 1;
IF OBJECT_ID(N'dbo.fn_GridSqlType') IS NULL THROW 51990, 'Missing object: fn_GridSqlType', 1;
IF OBJECT_ID(N'dbo.USP_AppChoiceGroupGrid_Execute') IS NULL THROW 51990, 'Missing object: USP_AppChoiceGroupGrid_Execute', 1;
IF OBJECT_ID(N'dbo.USP_AppColumnMetadata_Get') IS NULL THROW 51990, 'Missing object: USP_AppColumnMetadata_Get', 1;
IF OBJECT_ID(N'dbo.USP_ApplicationLogsGrid_Execute') IS NULL THROW 51990, 'Missing object: USP_ApplicationLogsGrid_Execute', 1;
IF OBJECT_ID(N'dbo.USP_AttachmentGrid_Execute') IS NULL THROW 51990, 'Missing object: USP_AttachmentGrid_Execute', 1;
IF OBJECT_ID(N'dbo.USP_EmployeePhonesGrid_Execute') IS NULL THROW 51990, 'Missing object: USP_EmployeePhonesGrid_Execute', 1;
IF OBJECT_ID(N'dbo.USP_Grid_ExecuteCore') IS NULL THROW 51990, 'Missing object: USP_Grid_ExecuteCore', 1;
IF OBJECT_ID(N'dbo.USP_LiveApplicationGrid_Execute') IS NULL THROW 51990, 'Missing object: USP_LiveApplicationGrid_Execute', 1;
IF OBJECT_ID(N'dbo.USP_OwnerAddressesGrid_Execute') IS NULL THROW 51990, 'Missing object: USP_OwnerAddressesGrid_Execute', 1;
IF OBJECT_ID(N'dbo.USP_OwnerDocumentsGrid_Execute') IS NULL THROW 51990, 'Missing object: USP_OwnerDocumentsGrid_Execute', 1;
IF OBJECT_ID(N'dbo.USP_OwnerNotesGrid_Execute') IS NULL THROW 51990, 'Missing object: USP_OwnerNotesGrid_Execute', 1;
IF OBJECT_ID(N'dbo.vw_AppColumnMetadata') IS NULL THROW 51990, 'Missing object: vw_AppColumnMetadata', 1;
IF COL_LENGTH(N'dbo.Addresses', N'addressId') IS NULL THROW 51990, 'Missing column: Addresses.addressId', 1;
IF COL_LENGTH(N'dbo.Addresses', N'entityTypeId') IS NULL THROW 51990, 'Missing column: Addresses.entityTypeId', 1;
IF COL_LENGTH(N'dbo.Addresses', N'entityId') IS NULL THROW 51990, 'Missing column: Addresses.entityId', 1;
IF COL_LENGTH(N'dbo.Addresses', N'addressType') IS NULL THROW 51990, 'Missing column: Addresses.addressType', 1;
IF COL_LENGTH(N'dbo.Addresses', N'completeAddress') IS NULL THROW 51990, 'Missing column: Addresses.completeAddress', 1;
IF COL_LENGTH(N'dbo.Addresses', N'map') IS NULL THROW 51990, 'Missing column: Addresses.map', 1;
IF COL_LENGTH(N'dbo.Addresses', N'isDeleted') IS NULL THROW 51990, 'Missing column: Addresses.isDeleted', 1;
IF COL_LENGTH(N'dbo.AppChoiceTranslations', N'Id') IS NULL THROW 51990, 'Missing column: AppChoiceTranslations.Id', 1;
IF COL_LENGTH(N'dbo.AppChoiceTranslations', N'AppChoiceId') IS NULL THROW 51990, 'Missing column: AppChoiceTranslations.AppChoiceId', 1;
IF COL_LENGTH(N'dbo.AppChoiceTranslations', N'LanguageCode') IS NULL THROW 51990, 'Missing column: AppChoiceTranslations.LanguageCode', 1;
IF COL_LENGTH(N'dbo.AppChoiceTranslations', N'DisplayLabel') IS NULL THROW 51990, 'Missing column: AppChoiceTranslations.DisplayLabel', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'Id') IS NULL THROW 51990, 'Missing column: AppChoices.Id', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'GroupId') IS NULL THROW 51990, 'Missing column: AppChoices.GroupId', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'ChoiceCode') IS NULL THROW 51990, 'Missing column: AppChoices.ChoiceCode', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'ChoiceName') IS NULL THROW 51990, 'Missing column: AppChoices.ChoiceName', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'Notes') IS NULL THROW 51990, 'Missing column: AppChoices.Notes', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'IsActive') IS NULL THROW 51990, 'Missing column: AppChoices.IsActive', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'IsDeleted') IS NULL THROW 51990, 'Missing column: AppChoices.IsDeleted', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'CreatedDate') IS NULL THROW 51990, 'Missing column: AppChoices.CreatedDate', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'ModifiedDT') IS NULL THROW 51990, 'Missing column: AppChoices.ModifiedDT', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'CreatedBy') IS NULL THROW 51990, 'Missing column: AppChoices.CreatedBy', 1;
IF COL_LENGTH(N'dbo.AppChoices', N'ModifiedBy') IS NULL THROW 51990, 'Missing column: AppChoices.ModifiedBy', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'Id') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.Id', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'GroupKey') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.GroupKey', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'GroupName') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.GroupName', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'Notes') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.Notes', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'IsActive') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.IsActive', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'IsDeleted') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.IsDeleted', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'CreatedDate') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.CreatedDate', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'ModifiedDT') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.ModifiedDT', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'CreatedBy') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.CreatedBy', 1;
IF COL_LENGTH(N'dbo.AppChoicesGroups', N'ModifiedBy') IS NULL THROW 51990, 'Missing column: AppChoicesGroups.ModifiedBy', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'TableId') IS NULL THROW 51990, 'Missing column: AppColumnProperties.TableId', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'ColumnId') IS NULL THROW 51990, 'Missing column: AppColumnProperties.ColumnId', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'ValueAdapterKey') IS NULL THROW 51990, 'Missing column: AppColumnProperties.ValueAdapterKey', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'Placeholder') IS NULL THROW 51990, 'Missing column: AppColumnProperties.Placeholder', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'PlaceholderKey') IS NULL THROW 51990, 'Missing column: AppColumnProperties.PlaceholderKey', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'HelpText') IS NULL THROW 51990, 'Missing column: AppColumnProperties.HelpText', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'HelpTextKey') IS NULL THROW 51990, 'Missing column: AppColumnProperties.HelpTextKey', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'Min') IS NULL THROW 51990, 'Missing column: AppColumnProperties.Min', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'Max') IS NULL THROW 51990, 'Missing column: AppColumnProperties.Max', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'Step') IS NULL THROW 51990, 'Missing column: AppColumnProperties.Step', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'IsDisabled') IS NULL THROW 51990, 'Missing column: AppColumnProperties.IsDisabled', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'Clearable') IS NULL THROW 51990, 'Missing column: AppColumnProperties.Clearable', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'Searchable') IS NULL THROW 51990, 'Missing column: AppColumnProperties.Searchable', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'Creatable') IS NULL THROW 51990, 'Missing column: AppColumnProperties.Creatable', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'OptionLoadingMode') IS NULL THROW 51990, 'Missing column: AppColumnProperties.OptionLoadingMode', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'OptionSearchMode') IS NULL THROW 51990, 'Missing column: AppColumnProperties.OptionSearchMode', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'OptionColumnsJson') IS NULL THROW 51990, 'Missing column: AppColumnProperties.OptionColumnsJson', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'OptionDependsOnJson') IS NULL THROW 51990, 'Missing column: AppColumnProperties.OptionDependsOnJson', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'OptionsJson') IS NULL THROW 51990, 'Missing column: AppColumnProperties.OptionsJson', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'FormatJson') IS NULL THROW 51990, 'Missing column: AppColumnProperties.FormatJson', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'ControlSettingsJson') IS NULL THROW 51990, 'Missing column: AppColumnProperties.ControlSettingsJson', 1;
IF COL_LENGTH(N'dbo.AppColumnProperties', N'ValidationSettingsJson') IS NULL THROW 51990, 'Missing column: AppColumnProperties.ValidationSettingsJson', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'ColumnId') IS NULL THROW 51990, 'Missing column: AppColumns.ColumnId', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'TableId') IS NULL THROW 51990, 'Missing column: AppColumns.TableId', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'ColumnName') IS NULL THROW 51990, 'Missing column: AppColumns.ColumnName', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'DataType') IS NULL THROW 51990, 'Missing column: AppColumns.DataType', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'FieldName') IS NULL THROW 51990, 'Missing column: AppColumns.FieldName', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'ColumnHeader') IS NULL THROW 51990, 'Missing column: AppColumns.ColumnHeader', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'LabelKey') IS NULL THROW 51990, 'Missing column: AppColumns.LabelKey', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'ControlType') IS NULL THROW 51990, 'Missing column: AppColumns.ControlType', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'ValueKind') IS NULL THROW 51990, 'Missing column: AppColumns.ValueKind', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'IsRequired') IS NULL THROW 51990, 'Missing column: AppColumns.IsRequired', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'Length') IS NULL THROW 51990, 'Missing column: AppColumns.Length', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'Precision') IS NULL THROW 51990, 'Missing column: AppColumns.Precision', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'IsReadOnly') IS NULL THROW 51990, 'Missing column: AppColumns.IsReadOnly', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'IsHidden') IS NULL THROW 51990, 'Missing column: AppColumns.IsHidden', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'IncludedInForm') IS NULL THROW 51990, 'Missing column: AppColumns.IncludedInForm', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'SourceKey') IS NULL THROW 51990, 'Missing column: AppColumns.SourceKey', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'ChoiceGroupId') IS NULL THROW 51990, 'Missing column: AppColumns.ChoiceGroupId', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'ChoiceValueMode') IS NULL THROW 51990, 'Missing column: AppColumns.ChoiceValueMode', 1;
IF COL_LENGTH(N'dbo.AppColumns', N'ActionKey') IS NULL THROW 51990, 'Missing column: AppColumns.ActionKey', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'GridId') IS NULL THROW 51990, 'Missing column: AppGridColumns.GridId', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'ColumnId') IS NULL THROW 51990, 'Missing column: AppGridColumns.ColumnId', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'ColumnHeader') IS NULL THROW 51990, 'Missing column: AppGridColumns.ColumnHeader', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'ColumnOrder') IS NULL THROW 51990, 'Missing column: AppGridColumns.ColumnOrder', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'IsHidden') IS NULL THROW 51990, 'Missing column: AppGridColumns.IsHidden', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'IsLink') IS NULL THROW 51990, 'Missing column: AppGridColumns.IsLink', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'DisplayType') IS NULL THROW 51990, 'Missing column: AppGridColumns.DisplayType', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'RendererKey') IS NULL THROW 51990, 'Missing column: AppGridColumns.RendererKey', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'ColumnWidth') IS NULL THROW 51990, 'Missing column: AppGridColumns.ColumnWidth', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'MinWidth') IS NULL THROW 51990, 'Missing column: AppGridColumns.MinWidth', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'Align') IS NULL THROW 51990, 'Missing column: AppGridColumns.Align', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'HeaderAlignment') IS NULL THROW 51990, 'Missing column: AppGridColumns.HeaderAlignment', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'Searchable') IS NULL THROW 51990, 'Missing column: AppGridColumns.Searchable', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'OptionsJson') IS NULL THROW 51990, 'Missing column: AppGridColumns.OptionsJson', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'Pinned') IS NULL THROW 51990, 'Missing column: AppGridColumns.Pinned', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'ValueKind') IS NULL THROW 51990, 'Missing column: AppGridColumns.ValueKind', 1;
IF COL_LENGTH(N'dbo.AppGridColumns', N'FormatJson') IS NULL THROW 51990, 'Missing column: AppGridColumns.FormatJson', 1;
IF COL_LENGTH(N'dbo.AppGridSources', N'SourceId') IS NULL THROW 51990, 'Missing column: AppGridSources.SourceId', 1;
IF COL_LENGTH(N'dbo.AppGridSources', N'GridId') IS NULL THROW 51990, 'Missing column: AppGridSources.GridId', 1;
IF COL_LENGTH(N'dbo.AppGridSources', N'TableId') IS NULL THROW 51990, 'Missing column: AppGridSources.TableId', 1;
IF COL_LENGTH(N'dbo.AppGridSources', N'ParentSourceId') IS NULL THROW 51990, 'Missing column: AppGridSources.ParentSourceId', 1;
IF COL_LENGTH(N'dbo.AppGridSources', N'RelationId') IS NULL THROW 51990, 'Missing column: AppGridSources.RelationId', 1;
IF COL_LENGTH(N'dbo.AppGridUserPreferences', N'GridId') IS NULL THROW 51990, 'Missing column: AppGridUserPreferences.GridId', 1;
IF COL_LENGTH(N'dbo.AppGridUserPreferences', N'UserId') IS NULL THROW 51990, 'Missing column: AppGridUserPreferences.UserId', 1;
IF COL_LENGTH(N'dbo.AppGridUserPreferences', N'PreferenceJson') IS NULL THROW 51990, 'Missing column: AppGridUserPreferences.PreferenceJson', 1;
IF COL_LENGTH(N'dbo.AppGridUserPreferences', N'SchemaVersionAtSave') IS NULL THROW 51990, 'Missing column: AppGridUserPreferences.SchemaVersionAtSave', 1;
IF COL_LENGTH(N'dbo.AppGridUserPreferences', N'UpdatedUtc') IS NULL THROW 51990, 'Missing column: AppGridUserPreferences.UpdatedUtc', 1;
IF COL_LENGTH(N'dbo.AppGridUserPreferences', N'RowVersion') IS NULL THROW 51990, 'Missing column: AppGridUserPreferences.RowVersion', 1;
IF COL_LENGTH(N'dbo.AppGrids', N'GridId') IS NULL THROW 51990, 'Missing column: AppGrids.GridId', 1;
IF COL_LENGTH(N'dbo.AppGrids', N'TableId') IS NULL THROW 51990, 'Missing column: AppGrids.TableId', 1;
IF COL_LENGTH(N'dbo.AppGrids', N'RowIdColumnId') IS NULL THROW 51990, 'Missing column: AppGrids.RowIdColumnId', 1;
IF COL_LENGTH(N'dbo.AppGrids', N'OpenTabId') IS NULL THROW 51990, 'Missing column: AppGrids.OpenTabId', 1;
IF COL_LENGTH(N'dbo.AppGrids', N'SchemaVersion') IS NULL THROW 51990, 'Missing column: AppGrids.SchemaVersion', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'LayoutID') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.LayoutID', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'LayoutType') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.LayoutType', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'ParentLayoutID') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.ParentLayoutID', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'PageID') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.PageID', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'TabID') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.TabID', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'SectionID') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.SectionID', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'ColumnID') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.ColumnID', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'PositionIndex') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.PositionIndex', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'RowNo') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.RowNo', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'ColumnNo') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.ColumnNo', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'RowSpan') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.RowSpan', 1;
IF COL_LENGTH(N'dbo.AppLayoutMappings', N'ColSpan') IS NULL THROW 51990, 'Missing column: AppLayoutMappings.ColSpan', 1;
IF COL_LENGTH(N'dbo.AppNotificationHistory', N'NotificationId') IS NULL THROW 51990, 'Missing column: AppNotificationHistory.NotificationId', 1;
IF COL_LENGTH(N'dbo.AppNotificationHistory', N'UserId') IS NULL THROW 51990, 'Missing column: AppNotificationHistory.UserId', 1;
IF COL_LENGTH(N'dbo.AppNotificationHistory', N'ActionName') IS NULL THROW 51990, 'Missing column: AppNotificationHistory.ActionName', 1;
IF COL_LENGTH(N'dbo.AppNotificationHistory', N'OccurredUtc') IS NULL THROW 51990, 'Missing column: AppNotificationHistory.OccurredUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationHistory', N'HistoryId') IS NULL THROW 51990, 'Missing column: AppNotificationHistory.HistoryId', 1;
IF COL_LENGTH(N'dbo.AppNotificationHistory', N'OperationId') IS NULL THROW 51990, 'Missing column: AppNotificationHistory.OperationId', 1;
IF COL_LENGTH(N'dbo.AppNotificationHistory', N'PostponeMinutes') IS NULL THROW 51990, 'Missing column: AppNotificationHistory.PostponeMinutes', 1;
IF COL_LENGTH(N'dbo.AppNotificationHistory', N'Note') IS NULL THROW 51990, 'Missing column: AppNotificationHistory.Note', 1;
IF COL_LENGTH(N'dbo.AppNotificationOperations', N'OperationId') IS NULL THROW 51990, 'Missing column: AppNotificationOperations.OperationId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOperations', N'ActionName') IS NULL THROW 51990, 'Missing column: AppNotificationOperations.ActionName', 1;
IF COL_LENGTH(N'dbo.AppNotificationOperations', N'OperatorName') IS NULL THROW 51990, 'Missing column: AppNotificationOperations.OperatorName', 1;
IF COL_LENGTH(N'dbo.AppNotificationOperations', N'ReferenceId') IS NULL THROW 51990, 'Missing column: AppNotificationOperations.ReferenceId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOperations', N'OccurredUtc') IS NULL THROW 51990, 'Missing column: AppNotificationOperations.OccurredUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'WorkId') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.WorkId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'EventId') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.EventId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'EventType') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.EventType', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'UserId') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.UserId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'OccurredUtc') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.OccurredUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'DueUtc') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.DueUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'Status') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.Status', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'Attempts') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.Attempts', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'LeaseId') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.LeaseId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'LeaseUntilUtc') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.LeaseUntilUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'CompletedUtc') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.CompletedUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'EnqueuedUtc') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.EnqueuedUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'NotificationId') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.NotificationId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'SubscriptionId') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.SubscriptionId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'RetiredNotificationId') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.RetiredNotificationId', 1;
IF COL_LENGTH(N'dbo.AppNotificationOutbox', N'RetiredSubscriptionId') IS NULL THROW 51990, 'Missing column: AppNotificationOutbox.RetiredSubscriptionId', 1;
IF COL_LENGTH(N'dbo.AppNotificationPolicyVersions', N'PolicyVersion') IS NULL THROW 51990, 'Missing column: AppNotificationPolicyVersions.PolicyVersion', 1;
IF COL_LENGTH(N'dbo.AppNotificationPolicyVersions', N'Fingerprint') IS NULL THROW 51990, 'Missing column: AppNotificationPolicyVersions.Fingerprint', 1;
IF COL_LENGTH(N'dbo.AppNotificationPolicyVersions', N'RegisteredUtc') IS NULL THROW 51990, 'Missing column: AppNotificationPolicyVersions.RegisteredUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationPushSubscriptions', N'SubscriptionId') IS NULL THROW 51990, 'Missing column: AppNotificationPushSubscriptions.SubscriptionId', 1;
IF COL_LENGTH(N'dbo.AppNotificationPushSubscriptions', N'EndpointHash') IS NULL THROW 51990, 'Missing column: AppNotificationPushSubscriptions.EndpointHash', 1;
IF COL_LENGTH(N'dbo.AppNotificationPushSubscriptions', N'UserId') IS NULL THROW 51990, 'Missing column: AppNotificationPushSubscriptions.UserId', 1;
IF COL_LENGTH(N'dbo.AppNotificationPushSubscriptions', N'SessionId') IS NULL THROW 51990, 'Missing column: AppNotificationPushSubscriptions.SessionId', 1;
IF COL_LENGTH(N'dbo.AppNotificationPushSubscriptions', N'ProtectedSubscription') IS NULL THROW 51990, 'Missing column: AppNotificationPushSubscriptions.ProtectedSubscription', 1;
IF COL_LENGTH(N'dbo.AppNotificationPushSubscriptions', N'KeyFingerprint') IS NULL THROW 51990, 'Missing column: AppNotificationPushSubscriptions.KeyFingerprint', 1;
IF COL_LENGTH(N'dbo.AppNotificationPushSubscriptions', N'UpdatedUtc') IS NULL THROW 51990, 'Missing column: AppNotificationPushSubscriptions.UpdatedUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationPushSubscriptions', N'DisabledUtc') IS NULL THROW 51990, 'Missing column: AppNotificationPushSubscriptions.DisabledUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'NotificationId') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.NotificationId', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'UserId') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.UserId', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'ReadUtc') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.ReadUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'RowVersion') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.RowVersion', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'SeenUtc') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.SeenUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'ClickedUtc') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.ClickedUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'ActivatedUtc') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.ActivatedUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'PostponedUntilUtc') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.PostponedUntilUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'PostponeCount') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.PostponeCount', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'ResolvedUtc') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.ResolvedUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'ClosedUtc') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.ClosedUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationRecipients', N'ExpiredUtc') IS NULL THROW 51990, 'Missing column: AppNotificationRecipients.ExpiredUtc', 1;
IF COL_LENGTH(N'dbo.AppNotificationSignals', N'UserId') IS NULL THROW 51990, 'Missing column: AppNotificationSignals.UserId', 1;
IF COL_LENGTH(N'dbo.AppNotificationSignals', N'InboxRevision') IS NULL THROW 51990, 'Missing column: AppNotificationSignals.InboxRevision', 1;
IF COL_LENGTH(N'dbo.AppNotificationSignals', N'PreferencesRevision') IS NULL THROW 51990, 'Missing column: AppNotificationSignals.PreferencesRevision', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'NotificationId') IS NULL THROW 51990, 'Missing column: AppNotifications.NotificationId', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'EventId') IS NULL THROW 51990, 'Missing column: AppNotifications.EventId', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'EventType') IS NULL THROW 51990, 'Missing column: AppNotifications.EventType', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'RelatedEntityTypeId') IS NULL THROW 51990, 'Missing column: AppNotifications.RelatedEntityTypeId', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'RelatedEntityId') IS NULL THROW 51990, 'Missing column: AppNotifications.RelatedEntityId', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'RelatedEntityName') IS NULL THROW 51990, 'Missing column: AppNotifications.RelatedEntityName', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: AppNotifications.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'MessageKey') IS NULL THROW 51990, 'Missing column: AppNotifications.MessageKey', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'Severity') IS NULL THROW 51990, 'Missing column: AppNotifications.Severity', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'PanelKey') IS NULL THROW 51990, 'Missing column: AppNotifications.PanelKey', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'IsMandatory') IS NULL THROW 51990, 'Missing column: AppNotifications.IsMandatory', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'StartsUtc') IS NULL THROW 51990, 'Missing column: AppNotifications.StartsUtc', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'ExpiresUtc') IS NULL THROW 51990, 'Missing column: AppNotifications.ExpiresUtc', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'CreatedByOperator') IS NULL THROW 51990, 'Missing column: AppNotifications.CreatedByOperator', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'PublishCommandHash') IS NULL THROW 51990, 'Missing column: AppNotifications.PublishCommandHash', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'PolicyVersion') IS NULL THROW 51990, 'Missing column: AppNotifications.PolicyVersion', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'GatePriority') IS NULL THROW 51990, 'Missing column: AppNotifications.GatePriority', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'MaxPostpones') IS NULL THROW 51990, 'Missing column: AppNotifications.MaxPostpones', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'Allow15') IS NULL THROW 51990, 'Missing column: AppNotifications.Allow15', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'Allow60') IS NULL THROW 51990, 'Missing column: AppNotifications.Allow60', 1;
IF COL_LENGTH(N'dbo.AppNotifications', N'MessageVersion') IS NULL THROW 51990, 'Missing column: AppNotifications.MessageVersion', 1;
IF COL_LENGTH(N'dbo.AppPages', N'PageID') IS NULL THROW 51990, 'Missing column: AppPages.PageID', 1;
IF COL_LENGTH(N'dbo.AppPages', N'PageName') IS NULL THROW 51990, 'Missing column: AppPages.PageName', 1;
IF COL_LENGTH(N'dbo.AppPages', N'PageTitle') IS NULL THROW 51990, 'Missing column: AppPages.PageTitle', 1;
IF COL_LENGTH(N'dbo.AppPages', N'PageKey') IS NULL THROW 51990, 'Missing column: AppPages.PageKey', 1;
IF COL_LENGTH(N'dbo.AppPages', N'PrimaryTableID') IS NULL THROW 51990, 'Missing column: AppPages.PrimaryTableID', 1;
IF COL_LENGTH(N'dbo.AppPages', N'ShowInMenu') IS NULL THROW 51990, 'Missing column: AppPages.ShowInMenu', 1;
IF COL_LENGTH(N'dbo.AppPages', N'SortOrder') IS NULL THROW 51990, 'Missing column: AppPages.SortOrder', 1;
IF COL_LENGTH(N'dbo.AppPages', N'IsActive') IS NULL THROW 51990, 'Missing column: AppPages.IsActive', 1;
IF COL_LENGTH(N'dbo.AppPreferenceDefaultSignal', N'Id') IS NULL THROW 51990, 'Missing column: AppPreferenceDefaultSignal.Id', 1;
IF COL_LENGTH(N'dbo.AppPreferenceDefaultSignal', N'Revision') IS NULL THROW 51990, 'Missing column: AppPreferenceDefaultSignal.Revision', 1;
IF COL_LENGTH(N'dbo.AppSections', N'SectionID') IS NULL THROW 51990, 'Missing column: AppSections.SectionID', 1;
IF COL_LENGTH(N'dbo.AppSections', N'SectionName') IS NULL THROW 51990, 'Missing column: AppSections.SectionName', 1;
IF COL_LENGTH(N'dbo.AppSections', N'SectionTitle') IS NULL THROW 51990, 'Missing column: AppSections.SectionTitle', 1;
IF COL_LENGTH(N'dbo.AppSections', N'SectionType') IS NULL THROW 51990, 'Missing column: AppSections.SectionType', 1;
IF COL_LENGTH(N'dbo.AppSections', N'FormID') IS NULL THROW 51990, 'Missing column: AppSections.FormID', 1;
IF COL_LENGTH(N'dbo.AppSections', N'GridID') IS NULL THROW 51990, 'Missing column: AppSections.GridID', 1;
IF COL_LENGTH(N'dbo.AppSections', N'SortOrder') IS NULL THROW 51990, 'Missing column: AppSections.SortOrder', 1;
IF COL_LENGTH(N'dbo.AppSections', N'IsCollapsible') IS NULL THROW 51990, 'Missing column: AppSections.IsCollapsible', 1;
IF COL_LENGTH(N'dbo.AppSections', N'DefaultExpanded') IS NULL THROW 51990, 'Missing column: AppSections.DefaultExpanded', 1;
IF COL_LENGTH(N'dbo.AppSections', N'IsVisible') IS NULL THROW 51990, 'Missing column: AppSections.IsVisible', 1;
IF COL_LENGTH(N'dbo.AppSettings', N'SettingKey') IS NULL THROW 51990, 'Missing column: AppSettings.SettingKey', 1;
IF COL_LENGTH(N'dbo.AppSettings', N'Category') IS NULL THROW 51990, 'Missing column: AppSettings.Category', 1;
IF COL_LENGTH(N'dbo.AppSettings', N'ValueType') IS NULL THROW 51990, 'Missing column: AppSettings.ValueType', 1;
IF COL_LENGTH(N'dbo.AppSettings', N'DefaultValueJson') IS NULL THROW 51990, 'Missing column: AppSettings.DefaultValueJson', 1;
IF COL_LENGTH(N'dbo.AppSettings', N'ValueJson') IS NULL THROW 51990, 'Missing column: AppSettings.ValueJson', 1;
IF COL_LENGTH(N'dbo.AppSettings', N'IsUserOverridable') IS NULL THROW 51990, 'Missing column: AppSettings.IsUserOverridable', 1;
IF COL_LENGTH(N'dbo.AppSettings', N'UpdatedUtc') IS NULL THROW 51990, 'Missing column: AppSettings.UpdatedUtc', 1;
IF COL_LENGTH(N'dbo.AppSettings', N'RowVersion') IS NULL THROW 51990, 'Missing column: AppSettings.RowVersion', 1;
IF COL_LENGTH(N'dbo.AppTables', N'TableId') IS NULL THROW 51990, 'Missing column: AppTables.TableId', 1;
IF COL_LENGTH(N'dbo.AppTables', N'TableName') IS NULL THROW 51990, 'Missing column: AppTables.TableName', 1;
IF COL_LENGTH(N'dbo.AppTables', N'PrimaryKeyColumnId') IS NULL THROW 51990, 'Missing column: AppTables.PrimaryKeyColumnId', 1;
IF COL_LENGTH(N'dbo.AppTables', N'TableLabel') IS NULL THROW 51990, 'Missing column: AppTables.TableLabel', 1;
IF COL_LENGTH(N'dbo.AppTables', N'SoftDeleteColumnName') IS NULL THROW 51990, 'Missing column: AppTables.SoftDeleteColumnName', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'TabID') IS NULL THROW 51990, 'Missing column: AppTabs.TabID', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'TabName') IS NULL THROW 51990, 'Missing column: AppTabs.TabName', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'TabTitle') IS NULL THROW 51990, 'Missing column: AppTabs.TabTitle', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'TabType') IS NULL THROW 51990, 'Missing column: AppTabs.TabType', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'SortOrder') IS NULL THROW 51990, 'Missing column: AppTabs.SortOrder', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'FormID') IS NULL THROW 51990, 'Missing column: AppTabs.FormID', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'GridID') IS NULL THROW 51990, 'Missing column: AppTabs.GridID', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'IsVisible') IS NULL THROW 51990, 'Missing column: AppTabs.IsVisible', 1;
IF COL_LENGTH(N'dbo.AppTabs', N'IsActive') IS NULL THROW 51990, 'Missing column: AppTabs.IsActive', 1;
IF COL_LENGTH(N'dbo.AppUserPreferences', N'UserId') IS NULL THROW 51990, 'Missing column: AppUserPreferences.UserId', 1;
IF COL_LENGTH(N'dbo.AppUserPreferences', N'SettingKey') IS NULL THROW 51990, 'Missing column: AppUserPreferences.SettingKey', 1;
IF COL_LENGTH(N'dbo.AppUserPreferences', N'ValueJson') IS NULL THROW 51990, 'Missing column: AppUserPreferences.ValueJson', 1;
IF COL_LENGTH(N'dbo.AppUserPreferences', N'UpdatedUtc') IS NULL THROW 51990, 'Missing column: AppUserPreferences.UpdatedUtc', 1;
IF COL_LENGTH(N'dbo.AppUserPreferences', N'RowVersion') IS NULL THROW 51990, 'Missing column: AppUserPreferences.RowVersion', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'ApplicationLogId') IS NULL THROW 51990, 'Missing column: ApplicationLogs.ApplicationLogId', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'EventId') IS NULL THROW 51990, 'Missing column: ApplicationLogs.EventId', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: ApplicationLogs.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'Application') IS NULL THROW 51990, 'Missing column: ApplicationLogs.Application', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'EventKind') IS NULL THROW 51990, 'Missing column: ApplicationLogs.EventKind', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'LogType') IS NULL THROW 51990, 'Missing column: ApplicationLogs.LogType', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'Severity') IS NULL THROW 51990, 'Missing column: ApplicationLogs.Severity', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'Source') IS NULL THROW 51990, 'Missing column: ApplicationLogs.Source', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'RequestId') IS NULL THROW 51990, 'Missing column: ApplicationLogs.RequestId', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'UserId') IS NULL THROW 51990, 'Missing column: ApplicationLogs.UserId', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'Module') IS NULL THROW 51990, 'Missing column: ApplicationLogs.Module', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'Message') IS NULL THROW 51990, 'Missing column: ApplicationLogs.Message', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'Exception') IS NULL THROW 51990, 'Missing column: ApplicationLogs.Exception', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'OtherInfo') IS NULL THROW 51990, 'Missing column: ApplicationLogs.OtherInfo', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'DurationMs') IS NULL THROW 51990, 'Missing column: ApplicationLogs.DurationMs', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'Outcome') IS NULL THROW 51990, 'Missing column: ApplicationLogs.Outcome', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'HttpMethod') IS NULL THROW 51990, 'Missing column: ApplicationLogs.HttpMethod', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'Route') IS NULL THROW 51990, 'Missing column: ApplicationLogs.Route', 1;
IF COL_LENGTH(N'dbo.ApplicationLogs', N'StatusCode') IS NULL THROW 51990, 'Missing column: ApplicationLogs.StatusCode', 1;
IF COL_LENGTH(N'dbo.City', N'Id') IS NULL THROW 51990, 'Missing column: City.Id', 1;
IF COL_LENGTH(N'dbo.City', N'StateId') IS NULL THROW 51990, 'Missing column: City.StateId', 1;
IF COL_LENGTH(N'dbo.City', N'Code') IS NULL THROW 51990, 'Missing column: City.Code', 1;
IF COL_LENGTH(N'dbo.City', N'Name') IS NULL THROW 51990, 'Missing column: City.Name', 1;
IF COL_LENGTH(N'dbo.City', N'IsActive') IS NULL THROW 51990, 'Missing column: City.IsActive', 1;
IF COL_LENGTH(N'dbo.Country', N'Id') IS NULL THROW 51990, 'Missing column: Country.Id', 1;
IF COL_LENGTH(N'dbo.Country', N'IsoCode') IS NULL THROW 51990, 'Missing column: Country.IsoCode', 1;
IF COL_LENGTH(N'dbo.Country', N'Name') IS NULL THROW 51990, 'Missing column: Country.Name', 1;
IF COL_LENGTH(N'dbo.Country', N'IsActive') IS NULL THROW 51990, 'Missing column: Country.IsActive', 1;
IF COL_LENGTH(N'dbo.Currency', N'Id') IS NULL THROW 51990, 'Missing column: Currency.Id', 1;
IF COL_LENGTH(N'dbo.Currency', N'IsoCode') IS NULL THROW 51990, 'Missing column: Currency.IsoCode', 1;
IF COL_LENGTH(N'dbo.Currency', N'DisplayName') IS NULL THROW 51990, 'Missing column: Currency.DisplayName', 1;
IF COL_LENGTH(N'dbo.Currency', N'Symbol') IS NULL THROW 51990, 'Missing column: Currency.Symbol', 1;
IF COL_LENGTH(N'dbo.Currency', N'DecimalPlaces') IS NULL THROW 51990, 'Missing column: Currency.DecimalPlaces', 1;
IF COL_LENGTH(N'dbo.Currency', N'IsActive') IS NULL THROW 51990, 'Missing column: Currency.IsActive', 1;
IF COL_LENGTH(N'dbo.Department', N'Id') IS NULL THROW 51990, 'Missing column: Department.Id', 1;
IF COL_LENGTH(N'dbo.Department', N'Code') IS NULL THROW 51990, 'Missing column: Department.Code', 1;
IF COL_LENGTH(N'dbo.Department', N'Name') IS NULL THROW 51990, 'Missing column: Department.Name', 1;
IF COL_LENGTH(N'dbo.Department', N'CityName') IS NULL THROW 51990, 'Missing column: Department.CityName', 1;
IF COL_LENGTH(N'dbo.Department', N'IsActive') IS NULL THROW 51990, 'Missing column: Department.IsActive', 1;
IF COL_LENGTH(N'dbo.Department', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: Department.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.Department', N'RowVersion') IS NULL THROW 51990, 'Missing column: Department.RowVersion', 1;
IF COL_LENGTH(N'dbo.Department', N'Category') IS NULL THROW 51990, 'Missing column: Department.Category', 1;
IF COL_LENGTH(N'dbo.DocumentFileVersions', N'Id') IS NULL THROW 51990, 'Missing column: DocumentFileVersions.Id', 1;
IF COL_LENGTH(N'dbo.DocumentFileVersions', N'DocumentId') IS NULL THROW 51990, 'Missing column: DocumentFileVersions.DocumentId', 1;
IF COL_LENGTH(N'dbo.DocumentFileVersions', N'FileAssetId') IS NULL THROW 51990, 'Missing column: DocumentFileVersions.FileAssetId', 1;
IF COL_LENGTH(N'dbo.DocumentFileVersions', N'VersionNo') IS NULL THROW 51990, 'Missing column: DocumentFileVersions.VersionNo', 1;
IF COL_LENGTH(N'dbo.DocumentFileVersions', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: DocumentFileVersions.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.DocumentFileVersions', N'CreatedByUserId') IS NULL THROW 51990, 'Missing column: DocumentFileVersions.CreatedByUserId', 1;
IF COL_LENGTH(N'dbo.DocumentFileVersions', N'IsBackfilled') IS NULL THROW 51990, 'Missing column: DocumentFileVersions.IsBackfilled', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'Id') IS NULL THROW 51990, 'Missing column: DocumentOperations.Id', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'UserId') IS NULL THROW 51990, 'Missing column: DocumentOperations.UserId', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'OperationId') IS NULL THROW 51990, 'Missing column: DocumentOperations.OperationId', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'DocumentId') IS NULL THROW 51990, 'Missing column: DocumentOperations.DocumentId', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'Action') IS NULL THROW 51990, 'Missing column: DocumentOperations.Action', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'VersionId') IS NULL THROW 51990, 'Missing column: DocumentOperations.VersionId', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'ContentHash') IS NULL THROW 51990, 'Missing column: DocumentOperations.ContentHash', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'EntityTypeId') IS NULL THROW 51990, 'Missing column: DocumentOperations.EntityTypeId', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'EntityId') IS NULL THROW 51990, 'Missing column: DocumentOperations.EntityId', 1;
IF COL_LENGTH(N'dbo.DocumentOperations', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: DocumentOperations.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.Documents', N'DocumentId') IS NULL THROW 51990, 'Missing column: Documents.DocumentId', 1;
IF COL_LENGTH(N'dbo.Documents', N'EntityTypeId') IS NULL THROW 51990, 'Missing column: Documents.EntityTypeId', 1;
IF COL_LENGTH(N'dbo.Documents', N'EntityId') IS NULL THROW 51990, 'Missing column: Documents.EntityId', 1;
IF COL_LENGTH(N'dbo.Documents', N'FileAssetId') IS NULL THROW 51990, 'Missing column: Documents.FileAssetId', 1;
IF COL_LENGTH(N'dbo.Documents', N'Title') IS NULL THROW 51990, 'Missing column: Documents.Title', 1;
IF COL_LENGTH(N'dbo.Documents', N'DocumentTypeChoiceId') IS NULL THROW 51990, 'Missing column: Documents.DocumentTypeChoiceId', 1;
IF COL_LENGTH(N'dbo.Documents', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: Documents.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.Documents', N'CreatedByUserId') IS NULL THROW 51990, 'Missing column: Documents.CreatedByUserId', 1;
IF COL_LENGTH(N'dbo.Documents', N'ModifiedUtc') IS NULL THROW 51990, 'Missing column: Documents.ModifiedUtc', 1;
IF COL_LENGTH(N'dbo.Documents', N'ModifiedByUserId') IS NULL THROW 51990, 'Missing column: Documents.ModifiedByUserId', 1;
IF COL_LENGTH(N'dbo.Documents', N'IsDeleted') IS NULL THROW 51990, 'Missing column: Documents.IsDeleted', 1;
IF COL_LENGTH(N'dbo.Documents', N'RowVersion') IS NULL THROW 51990, 'Missing column: Documents.RowVersion', 1;
IF COL_LENGTH(N'dbo.Documents', N'DeletedUtc') IS NULL THROW 51990, 'Missing column: Documents.DeletedUtc', 1;
IF COL_LENGTH(N'dbo.Documents', N'DeletedByUserId') IS NULL THROW 51990, 'Missing column: Documents.DeletedByUserId', 1;
IF COL_LENGTH(N'dbo.Documents', N'RestoreUntilUtc') IS NULL THROW 51990, 'Missing column: Documents.RestoreUntilUtc', 1;
IF COL_LENGTH(N'dbo.Employee', N'EmployeeId') IS NULL THROW 51990, 'Missing column: Employee.EmployeeId', 1;
IF COL_LENGTH(N'dbo.Employee', N'EmployeeCode') IS NULL THROW 51990, 'Missing column: Employee.EmployeeCode', 1;
IF COL_LENGTH(N'dbo.Employee', N'FullName') IS NULL THROW 51990, 'Missing column: Employee.FullName', 1;
IF COL_LENGTH(N'dbo.Employee', N'Description') IS NULL THROW 51990, 'Missing column: Employee.Description', 1;
IF COL_LENGTH(N'dbo.Employee', N'NotesHtml') IS NULL THROW 51990, 'Missing column: Employee.NotesHtml', 1;
IF COL_LENGTH(N'dbo.Employee', N'Email') IS NULL THROW 51990, 'Missing column: Employee.Email', 1;
IF COL_LENGTH(N'dbo.Employee', N'Phone') IS NULL THROW 51990, 'Missing column: Employee.Phone', 1;
IF COL_LENGTH(N'dbo.Employee', N'Website') IS NULL THROW 51990, 'Missing column: Employee.Website', 1;
IF COL_LENGTH(N'dbo.Employee', N'IsActive') IS NULL THROW 51990, 'Missing column: Employee.IsActive', 1;
IF COL_LENGTH(N'dbo.Employee', N'ConsentStatus') IS NULL THROW 51990, 'Missing column: Employee.ConsentStatus', 1;
IF COL_LENGTH(N'dbo.Employee', N'Age') IS NULL THROW 51990, 'Missing column: Employee.Age', 1;
IF COL_LENGTH(N'dbo.Employee', N'LargeReferenceNo') IS NULL THROW 51990, 'Missing column: Employee.LargeReferenceNo', 1;
IF COL_LENGTH(N'dbo.Employee', N'Quantity') IS NULL THROW 51990, 'Missing column: Employee.Quantity', 1;
IF COL_LENGTH(N'dbo.Employee', N'SalaryAmount') IS NULL THROW 51990, 'Missing column: Employee.SalaryAmount', 1;
IF COL_LENGTH(N'dbo.Employee', N'SalaryCurrencyId') IS NULL THROW 51990, 'Missing column: Employee.SalaryCurrencyId', 1;
IF COL_LENGTH(N'dbo.Employee', N'GrowthPercent') IS NULL THROW 51990, 'Missing column: Employee.GrowthPercent', 1;
IF COL_LENGTH(N'dbo.Employee', N'ApproximateMeasurement') IS NULL THROW 51990, 'Missing column: Employee.ApproximateMeasurement', 1;
IF COL_LENGTH(N'dbo.Employee', N'BirthDate') IS NULL THROW 51990, 'Missing column: Employee.BirthDate', 1;
IF COL_LENGTH(N'dbo.Employee', N'WorkStartTime') IS NULL THROW 51990, 'Missing column: Employee.WorkStartTime', 1;
IF COL_LENGTH(N'dbo.Employee', N'MeetingLocalAt') IS NULL THROW 51990, 'Missing column: Employee.MeetingLocalAt', 1;
IF COL_LENGTH(N'dbo.Employee', N'MeetingTimeZoneId') IS NULL THROW 51990, 'Missing column: Employee.MeetingTimeZoneId', 1;
IF COL_LENGTH(N'dbo.Employee', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: Employee.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.Employee', N'RecordedAt') IS NULL THROW 51990, 'Missing column: Employee.RecordedAt', 1;
IF COL_LENGTH(N'dbo.Employee', N'ExternalGuid') IS NULL THROW 51990, 'Missing column: Employee.ExternalGuid', 1;
IF COL_LENGTH(N'dbo.Employee', N'ExtraDataJson') IS NULL THROW 51990, 'Missing column: Employee.ExtraDataJson', 1;
IF COL_LENGTH(N'dbo.Employee', N'RowVersion') IS NULL THROW 51990, 'Missing column: Employee.RowVersion', 1;
IF COL_LENGTH(N'dbo.Employee', N'GenderChoiceId') IS NULL THROW 51990, 'Missing column: Employee.GenderChoiceId', 1;
IF COL_LENGTH(N'dbo.Employee', N'StatusChoiceId') IS NULL THROW 51990, 'Missing column: Employee.StatusChoiceId', 1;
IF COL_LENGTH(N'dbo.Employee', N'EmploymentTypeChoiceId') IS NULL THROW 51990, 'Missing column: Employee.EmploymentTypeChoiceId', 1;
IF COL_LENGTH(N'dbo.Employee', N'SourceChoiceId') IS NULL THROW 51990, 'Missing column: Employee.SourceChoiceId', 1;
IF COL_LENGTH(N'dbo.Employee', N'CustomLabel') IS NULL THROW 51990, 'Missing column: Employee.CustomLabel', 1;
IF COL_LENGTH(N'dbo.Employee', N'DepartmentId') IS NULL THROW 51990, 'Missing column: Employee.DepartmentId', 1;
IF COL_LENGTH(N'dbo.Employee', N'ManagerEmployeeId') IS NULL THROW 51990, 'Missing column: Employee.ManagerEmployeeId', 1;
IF COL_LENGTH(N'dbo.Employee', N'CountryId') IS NULL THROW 51990, 'Missing column: Employee.CountryId', 1;
IF COL_LENGTH(N'dbo.Employee', N'StateId') IS NULL THROW 51990, 'Missing column: Employee.StateId', 1;
IF COL_LENGTH(N'dbo.Employee', N'CityId') IS NULL THROW 51990, 'Missing column: Employee.CityId', 1;
IF COL_LENGTH(N'dbo.Employee', N'PhotoFileId') IS NULL THROW 51990, 'Missing column: Employee.PhotoFileId', 1;
IF COL_LENGTH(N'dbo.Employee', N'ResumeFileId') IS NULL THROW 51990, 'Missing column: Employee.ResumeFileId', 1;
IF COL_LENGTH(N'dbo.Employee', N'CreatedByUserId') IS NULL THROW 51990, 'Missing column: Employee.CreatedByUserId', 1;
IF COL_LENGTH(N'dbo.Employee', N'ModifiedByUserId') IS NULL THROW 51990, 'Missing column: Employee.ModifiedByUserId', 1;
IF COL_LENGTH(N'dbo.Employee', N'ModifiedUtc') IS NULL THROW 51990, 'Missing column: Employee.ModifiedUtc', 1;
IF COL_LENGTH(N'dbo.Employee', N'RemoteWorkAllowed') IS NULL THROW 51990, 'Missing column: Employee.RemoteWorkAllowed', 1;
IF COL_LENGTH(N'dbo.Employee', N'PreferredContactMethodsJson') IS NULL THROW 51990, 'Missing column: Employee.PreferredContactMethodsJson', 1;
IF COL_LENGTH(N'dbo.EntityTypes', N'entityTypeId') IS NULL THROW 51990, 'Missing column: EntityTypes.entityTypeId', 1;
IF COL_LENGTH(N'dbo.EntityTypes', N'entityTypeCode') IS NULL THROW 51990, 'Missing column: EntityTypes.entityTypeCode', 1;
IF COL_LENGTH(N'dbo.EntityTypes', N'entityTypeName') IS NULL THROW 51990, 'Missing column: EntityTypes.entityTypeName', 1;
IF COL_LENGTH(N'dbo.EntityTypes', N'isActive') IS NULL THROW 51990, 'Missing column: EntityTypes.isActive', 1;
IF COL_LENGTH(N'dbo.EntityTypes', N'createdAtUtc') IS NULL THROW 51990, 'Missing column: EntityTypes.createdAtUtc', 1;
IF COL_LENGTH(N'dbo.EntityTypes', N'updatedAtUtc') IS NULL THROW 51990, 'Missing column: EntityTypes.updatedAtUtc', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'Id') IS NULL THROW 51990, 'Missing column: FileAsset.Id', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'StorageKey') IS NULL THROW 51990, 'Missing column: FileAsset.StorageKey', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'OriginalName') IS NULL THROW 51990, 'Missing column: FileAsset.OriginalName', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'MimeType') IS NULL THROW 51990, 'Missing column: FileAsset.MimeType', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'ByteLength') IS NULL THROW 51990, 'Missing column: FileAsset.ByteLength', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'Sha256') IS NULL THROW 51990, 'Missing column: FileAsset.Sha256', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'UploadedByUserId') IS NULL THROW 51990, 'Missing column: FileAsset.UploadedByUserId', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: FileAsset.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'IsDeleted') IS NULL THROW 51990, 'Missing column: FileAsset.IsDeleted', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'AssetPurpose') IS NULL THROW 51990, 'Missing column: FileAsset.AssetPurpose', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'CleanupClaimId') IS NULL THROW 51990, 'Missing column: FileAsset.CleanupClaimId', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'CleanupClaimedUtc') IS NULL THROW 51990, 'Missing column: FileAsset.CleanupClaimedUtc', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'ContentPurgedUtc') IS NULL THROW 51990, 'Missing column: FileAsset.ContentPurgedUtc', 1;
IF COL_LENGTH(N'dbo.FileAsset', N'CleanupAttempts') IS NULL THROW 51990, 'Missing column: FileAsset.CleanupAttempts', 1;
IF COL_LENGTH(N'dbo.Notes', N'NoteId') IS NULL THROW 51990, 'Missing column: Notes.NoteId', 1;
IF COL_LENGTH(N'dbo.Notes', N'EntityTypeId') IS NULL THROW 51990, 'Missing column: Notes.EntityTypeId', 1;
IF COL_LENGTH(N'dbo.Notes', N'EntityId') IS NULL THROW 51990, 'Missing column: Notes.EntityId', 1;
IF COL_LENGTH(N'dbo.Notes', N'Subject') IS NULL THROW 51990, 'Missing column: Notes.Subject', 1;
IF COL_LENGTH(N'dbo.Notes', N'NoteHtml') IS NULL THROW 51990, 'Missing column: Notes.NoteHtml', 1;
IF COL_LENGTH(N'dbo.Notes', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: Notes.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.Notes', N'CreatedByUserId') IS NULL THROW 51990, 'Missing column: Notes.CreatedByUserId', 1;
IF COL_LENGTH(N'dbo.Notes', N'ModifiedUtc') IS NULL THROW 51990, 'Missing column: Notes.ModifiedUtc', 1;
IF COL_LENGTH(N'dbo.Notes', N'ModifiedByUserId') IS NULL THROW 51990, 'Missing column: Notes.ModifiedByUserId', 1;
IF COL_LENGTH(N'dbo.Notes', N'IsDeleted') IS NULL THROW 51990, 'Missing column: Notes.IsDeleted', 1;
IF COL_LENGTH(N'dbo.Notes', N'RowVersion') IS NULL THROW 51990, 'Missing column: Notes.RowVersion', 1;
IF COL_LENGTH(N'dbo.Phones', N'phoneId') IS NULL THROW 51990, 'Missing column: Phones.phoneId', 1;
IF COL_LENGTH(N'dbo.Phones', N'employeeId') IS NULL THROW 51990, 'Missing column: Phones.employeeId', 1;
IF COL_LENGTH(N'dbo.Phones', N'phoneType') IS NULL THROW 51990, 'Missing column: Phones.phoneType', 1;
IF COL_LENGTH(N'dbo.Phones', N'dial') IS NULL THROW 51990, 'Missing column: Phones.dial', 1;
IF COL_LENGTH(N'dbo.Phones', N'fullPhone') IS NULL THROW 51990, 'Missing column: Phones.fullPhone', 1;
IF COL_LENGTH(N'dbo.Phones', N'remarks') IS NULL THROW 51990, 'Missing column: Phones.remarks', 1;
IF COL_LENGTH(N'dbo.Phones', N'isDeleted') IS NULL THROW 51990, 'Missing column: Phones.isDeleted', 1;
IF COL_LENGTH(N'dbo.ProfileFileVersions', N'Id') IS NULL THROW 51990, 'Missing column: ProfileFileVersions.Id', 1;
IF COL_LENGTH(N'dbo.ProfileFileVersions', N'EmployeeId') IS NULL THROW 51990, 'Missing column: ProfileFileVersions.EmployeeId', 1;
IF COL_LENGTH(N'dbo.ProfileFileVersions', N'Kind') IS NULL THROW 51990, 'Missing column: ProfileFileVersions.Kind', 1;
IF COL_LENGTH(N'dbo.ProfileFileVersions', N'FileAssetId') IS NULL THROW 51990, 'Missing column: ProfileFileVersions.FileAssetId', 1;
IF COL_LENGTH(N'dbo.ProfileFileVersions', N'VersionNo') IS NULL THROW 51990, 'Missing column: ProfileFileVersions.VersionNo', 1;
IF COL_LENGTH(N'dbo.ProfileFileVersions', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: ProfileFileVersions.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.ProfileFileVersions', N'CreatedByUserId') IS NULL THROW 51990, 'Missing column: ProfileFileVersions.CreatedByUserId', 1;
IF COL_LENGTH(N'dbo.ProfileFileVersions', N'IsBackfilled') IS NULL THROW 51990, 'Missing column: ProfileFileVersions.IsBackfilled', 1;
IF COL_LENGTH(N'dbo.Roles', N'Id') IS NULL THROW 51990, 'Missing column: Roles.Id', 1;
IF COL_LENGTH(N'dbo.Roles', N'Code') IS NULL THROW 51990, 'Missing column: Roles.Code', 1;
IF COL_LENGTH(N'dbo.Roles', N'Name') IS NULL THROW 51990, 'Missing column: Roles.Name', 1;
IF COL_LENGTH(N'dbo.Roles', N'IsActive') IS NULL THROW 51990, 'Missing column: Roles.IsActive', 1;
IF COL_LENGTH(N'dbo.Roles', N'Description') IS NULL THROW 51990, 'Missing column: Roles.Description', 1;
IF COL_LENGTH(N'dbo.Roles', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: Roles.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.Roles', N'RowVersion') IS NULL THROW 51990, 'Missing column: Roles.RowVersion', 1;
IF COL_LENGTH(N'dbo.Skill', N'Id') IS NULL THROW 51990, 'Missing column: Skill.Id', 1;
IF COL_LENGTH(N'dbo.Skill', N'Code') IS NULL THROW 51990, 'Missing column: Skill.Code', 1;
IF COL_LENGTH(N'dbo.Skill', N'Name') IS NULL THROW 51990, 'Missing column: Skill.Name', 1;
IF COL_LENGTH(N'dbo.Skill', N'IsActive') IS NULL THROW 51990, 'Missing column: Skill.IsActive', 1;
IF COL_LENGTH(N'dbo.Skill', N'ApplicationAreasJson') IS NULL THROW 51990, 'Missing column: Skill.ApplicationAreasJson', 1;
IF COL_LENGTH(N'dbo.State', N'Id') IS NULL THROW 51990, 'Missing column: State.Id', 1;
IF COL_LENGTH(N'dbo.State', N'CountryId') IS NULL THROW 51990, 'Missing column: State.CountryId', 1;
IF COL_LENGTH(N'dbo.State', N'Code') IS NULL THROW 51990, 'Missing column: State.Code', 1;
IF COL_LENGTH(N'dbo.State', N'Name') IS NULL THROW 51990, 'Missing column: State.Name', 1;
IF COL_LENGTH(N'dbo.State', N'IsActive') IS NULL THROW 51990, 'Missing column: State.IsActive', 1;
IF COL_LENGTH(N'dbo.TimeZoneCatalog', N'Id') IS NULL THROW 51990, 'Missing column: TimeZoneCatalog.Id', 1;
IF COL_LENGTH(N'dbo.TimeZoneCatalog', N'IanaId') IS NULL THROW 51990, 'Missing column: TimeZoneCatalog.IanaId', 1;
IF COL_LENGTH(N'dbo.TimeZoneCatalog', N'DisplayName') IS NULL THROW 51990, 'Missing column: TimeZoneCatalog.DisplayName', 1;
IF COL_LENGTH(N'dbo.TimeZoneCatalog', N'IsActive') IS NULL THROW 51990, 'Missing column: TimeZoneCatalog.IsActive', 1;
IF COL_LENGTH(N'dbo.ToolbarActions', N'ToolbarActionId') IS NULL THROW 51990, 'Missing column: ToolbarActions.ToolbarActionId', 1;
IF COL_LENGTH(N'dbo.ToolbarActions', N'ChildTabId') IS NULL THROW 51990, 'Missing column: ToolbarActions.ChildTabId', 1;
IF COL_LENGTH(N'dbo.ToolbarActions', N'SectionId') IS NULL THROW 51990, 'Missing column: ToolbarActions.SectionId', 1;
IF COL_LENGTH(N'dbo.ToolbarActions', N'ActionId') IS NULL THROW 51990, 'Missing column: ToolbarActions.ActionId', 1;
IF COL_LENGTH(N'dbo.ToolbarActions', N'ActionOrder') IS NULL THROW 51990, 'Missing column: ToolbarActions.ActionOrder', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'ActivationId') IS NULL THROW 51990, 'Missing column: UserAccountActivations.ActivationId', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'UserId') IS NULL THROW 51990, 'Missing column: UserAccountActivations.UserId', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'RecipientEmail') IS NULL THROW 51990, 'Missing column: UserAccountActivations.RecipientEmail', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'TokenHash') IS NULL THROW 51990, 'Missing column: UserAccountActivations.TokenHash', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: UserAccountActivations.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'ExpiresUtc') IS NULL THROW 51990, 'Missing column: UserAccountActivations.ExpiresUtc', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'ConsumedUtc') IS NULL THROW 51990, 'Missing column: UserAccountActivations.ConsumedUtc', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'RevokedUtc') IS NULL THROW 51990, 'Missing column: UserAccountActivations.RevokedUtc', 1;
IF COL_LENGTH(N'dbo.UserAccountActivations', N'DeliveryStatus') IS NULL THROW 51990, 'Missing column: UserAccountActivations.DeliveryStatus', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'Id') IS NULL THROW 51990, 'Missing column: UserAccountActivity.Id', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'TargetUserId') IS NULL THROW 51990, 'Missing column: UserAccountActivity.TargetUserId', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'ActorUserId') IS NULL THROW 51990, 'Missing column: UserAccountActivity.ActorUserId', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'Action') IS NULL THROW 51990, 'Missing column: UserAccountActivity.Action', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'Result') IS NULL THROW 51990, 'Missing column: UserAccountActivity.Result', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: UserAccountActivity.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'RelatedRoleId') IS NULL THROW 51990, 'Missing column: UserAccountActivity.RelatedRoleId', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'RelatedRoleCode') IS NULL THROW 51990, 'Missing column: UserAccountActivity.RelatedRoleCode', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'RelatedRoleName') IS NULL THROW 51990, 'Missing column: UserAccountActivity.RelatedRoleName', 1;
IF COL_LENGTH(N'dbo.UserAccountActivity', N'CorrelationId') IS NULL THROW 51990, 'Missing column: UserAccountActivity.CorrelationId', 1;
IF COL_LENGTH(N'dbo.UserLanguagePreferences', N'UserId') IS NULL THROW 51990, 'Missing column: UserLanguagePreferences.UserId', 1;
IF COL_LENGTH(N'dbo.UserLanguagePreferences', N'LanguageCode') IS NULL THROW 51990, 'Missing column: UserLanguagePreferences.LanguageCode', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'Id') IS NULL THROW 51990, 'Missing column: UserPasswordResets.Id', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'UserId') IS NULL THROW 51990, 'Missing column: UserPasswordResets.UserId', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'RecipientEmail') IS NULL THROW 51990, 'Missing column: UserPasswordResets.RecipientEmail', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'TokenHash') IS NULL THROW 51990, 'Missing column: UserPasswordResets.TokenHash', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: UserPasswordResets.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'ExpiresUtc') IS NULL THROW 51990, 'Missing column: UserPasswordResets.ExpiresUtc', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'ConsumedUtc') IS NULL THROW 51990, 'Missing column: UserPasswordResets.ConsumedUtc', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'RevokedUtc') IS NULL THROW 51990, 'Missing column: UserPasswordResets.RevokedUtc', 1;
IF COL_LENGTH(N'dbo.UserPasswordResets', N'DeliveryStatus') IS NULL THROW 51990, 'Missing column: UserPasswordResets.DeliveryStatus', 1;
IF COL_LENGTH(N'dbo.UserRecoveryRequests', N'Id') IS NULL THROW 51990, 'Missing column: UserRecoveryRequests.Id', 1;
IF COL_LENGTH(N'dbo.UserRecoveryRequests', N'UserId') IS NULL THROW 51990, 'Missing column: UserRecoveryRequests.UserId', 1;
IF COL_LENGTH(N'dbo.UserRecoveryRequests', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: UserRecoveryRequests.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.UserRecoveryRequests', N'LeaseUntilUtc') IS NULL THROW 51990, 'Missing column: UserRecoveryRequests.LeaseUntilUtc', 1;
IF COL_LENGTH(N'dbo.UserRecoveryRequests', N'Attempts') IS NULL THROW 51990, 'Missing column: UserRecoveryRequests.Attempts', 1;
IF COL_LENGTH(N'dbo.UserRecoveryRequests', N'CompletedUtc') IS NULL THROW 51990, 'Missing column: UserRecoveryRequests.CompletedUtc', 1;
IF COL_LENGTH(N'dbo.UserRecoveryRequests', N'Delivered') IS NULL THROW 51990, 'Missing column: UserRecoveryRequests.Delivered', 1;
IF COL_LENGTH(N'dbo.UserRoles', N'UserRoleId') IS NULL THROW 51990, 'Missing column: UserRoles.UserRoleId', 1;
IF COL_LENGTH(N'dbo.UserRoles', N'UserId') IS NULL THROW 51990, 'Missing column: UserRoles.UserId', 1;
IF COL_LENGTH(N'dbo.UserRoles', N'RoleId') IS NULL THROW 51990, 'Missing column: UserRoles.RoleId', 1;
IF COL_LENGTH(N'dbo.UserRoles', N'AssignedByUserId') IS NULL THROW 51990, 'Missing column: UserRoles.AssignedByUserId', 1;
IF COL_LENGTH(N'dbo.UserRoles', N'AssignedUtc') IS NULL THROW 51990, 'Missing column: UserRoles.AssignedUtc', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'SessionId') IS NULL THROW 51990, 'Missing column: UserSessions.SessionId', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'UserId') IS NULL THROW 51990, 'Missing column: UserSessions.UserId', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: UserSessions.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'ExpiresUtc') IS NULL THROW 51990, 'Missing column: UserSessions.ExpiresUtc', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'RevokedUtc') IS NULL THROW 51990, 'Missing column: UserSessions.RevokedUtc', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'RememberMe') IS NULL THROW 51990, 'Missing column: UserSessions.RememberMe', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'AbsoluteExpiresUtc') IS NULL THROW 51990, 'Missing column: UserSessions.AbsoluteExpiresUtc', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'RecordId') IS NULL THROW 51990, 'Missing column: UserSessions.RecordId', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'DeviceLabel') IS NULL THROW 51990, 'Missing column: UserSessions.DeviceLabel', 1;
IF COL_LENGTH(N'dbo.UserSessions', N'LastActivityUtc') IS NULL THROW 51990, 'Missing column: UserSessions.LastActivityUtc', 1;
IF COL_LENGTH(N'dbo.UserSignInEvents', N'Id') IS NULL THROW 51990, 'Missing column: UserSignInEvents.Id', 1;
IF COL_LENGTH(N'dbo.UserSignInEvents', N'UserId') IS NULL THROW 51990, 'Missing column: UserSignInEvents.UserId', 1;
IF COL_LENGTH(N'dbo.UserSignInEvents', N'Outcome') IS NULL THROW 51990, 'Missing column: UserSignInEvents.Outcome', 1;
IF COL_LENGTH(N'dbo.UserSignInEvents', N'CorrelationId') IS NULL THROW 51990, 'Missing column: UserSignInEvents.CorrelationId', 1;
IF COL_LENGTH(N'dbo.UserSignInEvents', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: UserSignInEvents.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.Users', N'UserId') IS NULL THROW 51990, 'Missing column: Users.UserId', 1;
IF COL_LENGTH(N'dbo.Users', N'UserCode') IS NULL THROW 51990, 'Missing column: Users.UserCode', 1;
IF COL_LENGTH(N'dbo.Users', N'DisplayName') IS NULL THROW 51990, 'Missing column: Users.DisplayName', 1;
IF COL_LENGTH(N'dbo.Users', N'IsActive') IS NULL THROW 51990, 'Missing column: Users.IsActive', 1;
IF COL_LENGTH(N'dbo.Users', N'CreatedUtc') IS NULL THROW 51990, 'Missing column: Users.CreatedUtc', 1;
IF COL_LENGTH(N'dbo.Users', N'EmployeeId') IS NOT NULL THROW 51990, 'Users must not depend on Employee', 1;
IF COL_LENGTH(N'dbo.Users', N'Email') IS NULL OR COL_LENGTH(N'dbo.Users', N'IsSignInAllowed') IS NULL OR COL_LENGTH(N'dbo.Users', N'IsSystemAccount') IS NULL OR COL_LENGTH(N'dbo.Employee', N'UserId') IS NULL THROW 51990, 'Missing independent account columns', 1;
IF COL_LENGTH(N'dbo.Users', N'PasswordHash') IS NULL THROW 51990, 'Missing column: Users.PasswordHash', 1;
IF COL_LENGTH(N'dbo.Users', N'ActivatedUtc') IS NULL THROW 51990, 'Missing column: Users.ActivatedUtc', 1;
IF COL_LENGTH(N'dbo.Users', N'FailedLoginCount') IS NULL THROW 51990, 'Missing column: Users.FailedLoginCount', 1;
IF COL_LENGTH(N'dbo.Users', N'LockedUntilUtc') IS NULL THROW 51990, 'Missing column: Users.LockedUntilUtc', 1;
IF COL_LENGTH(N'dbo.Users', N'PasswordChangedUtc') IS NULL THROW 51990, 'Missing column: Users.PasswordChangedUtc', 1;
IF COL_LENGTH(N'dbo.Users', N'SecurityVersion') IS NULL THROW 51990, 'Missing column: Users.SecurityVersion', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Addresses') AND name = N'IX_Addresses_Owner' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Addresses_Owner', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppChoices') AND name = N'UX_AppChoices_GroupCode' AND is_disabled = 0) THROW 51990, 'Missing index: UX_AppChoices_GroupCode', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppChoices') AND name = N'UX_AppChoices_GroupName' AND is_disabled = 0) THROW 51990, 'Missing index: UX_AppChoices_GroupName', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppChoices') AND name = N'IX_AppChoices_Group_Active' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppChoices_Group_Active', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppChoicesGroups') AND name = N'UX_AppChoicesGroups_GroupKey' AND is_disabled = 0) THROW 51990, 'Missing index: UX_AppChoicesGroups_GroupKey', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppLayoutMappings') AND name = N'IX_AppLayoutMappings_Parent_Order' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppLayoutMappings_Parent_Order', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationHistory') AND name = N'UX_AppNotificationHistory_Operation' AND is_disabled = 0) THROW 51990, 'Missing index: UX_AppNotificationHistory_Operation', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationHistory') AND name = N'IX_AppNotificationHistory_Recipient' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppNotificationHistory_Recipient', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationOperations') AND name = N'IX_AppNotificationOperations_Reference' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppNotificationOperations_Reference', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationOperations') AND name = N'IX_AppNotificationOperations_Occurred' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppNotificationOperations_Occurred', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationOutbox') AND name = N'IX_AppNotificationOutbox_Due' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppNotificationOutbox_Due', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationOutbox') AND name = N'UX_AppNotificationOutbox_Subscription' AND is_disabled = 0) THROW 51990, 'Missing index: UX_AppNotificationOutbox_Subscription', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationPushSubscriptions') AND name = N'IX_AppNotificationPushSubscriptions_User' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppNotificationPushSubscriptions_User', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationRecipients') AND name = N'IX_AppNotificationRecipients_User' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppNotificationRecipients_User', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationRecipients') AND name = N'IX_AppNotificationRecipients_Unread' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppNotificationRecipients_Unread', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AppNotificationRecipients') AND name = N'IX_AppNotificationRecipients_Schedule' AND is_disabled = 0) THROW 51990, 'Missing index: IX_AppNotificationRecipients_Schedule', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.ApplicationLogs') AND name = N'IX_ApplicationLogs_CreatedUtc' AND is_disabled = 0) THROW 51990, 'Missing index: IX_ApplicationLogs_CreatedUtc', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.ApplicationLogs') AND name = N'IX_ApplicationLogs_RequestId' AND is_disabled = 0) THROW 51990, 'Missing index: IX_ApplicationLogs_RequestId', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Documents') AND name = N'IX_Documents_Owner_List' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Documents_Owner_List', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Employee') AND name = N'IX_Employee_FullName' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Employee_FullName', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Employee') AND name = N'IX_Employee_ManagerEmployeeId' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Employee_ManagerEmployeeId', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Employee') AND name = N'IX_Employee_DepartmentId' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Employee_DepartmentId', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Employee') AND name = N'IX_Employee_StateId' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Employee_StateId', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Employee') AND name = N'IX_Employee_CityId' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Employee_CityId', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.FileAsset') AND name = N'IX_FileAsset_Cleanup' AND is_disabled = 0) THROW 51990, 'Missing index: IX_FileAsset_Cleanup', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Notes') AND name = N'IX_Notes_Owner_List' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Notes_Owner_List', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Phones') AND name = N'IX_Phones_Employee' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Phones_Employee', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.UserAccountActivations') AND name = N'IX_UserAccountActivations_UserId' AND is_disabled = 0) THROW 51990, 'Missing index: IX_UserAccountActivations_UserId', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.UserAccountActivity') AND name = N'IX_UserAccountActivity_Target' AND is_disabled = 0) THROW 51990, 'Missing index: IX_UserAccountActivity_Target', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.UserRecoveryRequests') AND name = N'IX_Recovery_Queue' AND is_disabled = 0) THROW 51990, 'Missing index: IX_Recovery_Queue', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.UserRoles') AND name = N'IX_UserRoles_Role' AND is_disabled = 0) THROW 51990, 'Missing index: IX_UserRoles_Role', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.UserSessions') AND name = N'IX_UserSessions_UserId' AND is_disabled = 0) THROW 51990, 'Missing index: IX_UserSessions_UserId', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.UserSignInEvents') AND name = N'IX_SignIn_Retention' AND is_disabled = 0) THROW 51990, 'Missing index: IX_SignIn_Retention', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.UserSignInEvents') AND name = N'IX_SignIn_Correlation' AND is_disabled = 0) THROW 51990, 'Missing index: IX_SignIn_Correlation', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Employee') AND name = N'UX_Employee_UserId' AND is_disabled = 0) THROW 51990, 'Missing index: UX_Employee_UserId', 1;
IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE is_disabled=1 OR is_not_trusted=1) THROW 51990, 'Foreign keys disabled or untrusted.', 1;
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE is_disabled=1 OR is_not_trusted=1) THROW 51990, 'Check constraints disabled or untrusted.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.AppTabs WHERE TabId=2001 AND TabType=N'List') THROW 51990, 'Log tab metadata incorrect.', 1;
IF (SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN (1026,1027) AND SchemaVersion=2)<>2 THROW 51990, 'User grid schema versions incorrect.', 1;
IF OBJECT_ID(N'dbo.PhoneIdSequence', N'SO') IS NULL OR OBJECT_ID(N'dbo.AddressIdSequence', N'SO') IS NULL
    THROW 51990, 'Missing required sequence.', 1;
IF OBJECT_ID(N'dbo.fn_IsSingleJsonValue', N'FN') IS NULL
    THROW 51990, 'Missing JSON validation helper.', 1;
PRINT 'PASS: final database object inventory and critical metadata.';
GO

IF EXISTS (SELECT 1 FROM dbo.AppGrids WHERE GridId=1023) THROW 51990, 'Retired diagnostic grid is still registered', 1;
GO

IF OBJECT_ID(N'dbo.AppNotificationDrafts', N'U') IS NULL THROW 51990, 'Missing notification drafts', 1;
IF OBJECT_ID(N'dbo.AppNotificationWorkspacePolicies', N'U') IS NULL THROW 51990, 'Missing notification workspace policies', 1;
IF OBJECT_ID(N'dbo.NotificationAdminRecipientRows', N'V') IS NULL THROW 51990, 'Missing recipient projection', 1;
IF OBJECT_ID(N'dbo.NotificationAdminActivityRows', N'V') IS NULL THROW 51990, 'Missing activity projection', 1;
IF (SELECT COUNT(*) FROM dbo.AppNotificationWorkspacePolicies WHERE IsCurrent=1)<>3 THROW 51990, 'Missing current critical policies', 1;
GO

IF COL_LENGTH('dbo.AppNotifications','LockModule') IS NULL THROW 51990, 'Missing notification module scope', 1;
IF COL_LENGTH('dbo.AppNotificationOutbox','ReminderHistoryId') IS NULL THROW 51990, 'Missing notification reminder delivery scope', 1;
IF NOT EXISTS(SELECT 1 FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id=ic.object_id AND i.index_id=ic.index_id
    WHERE i.object_id=OBJECT_ID('dbo.AppNotificationDrafts') AND i.is_primary_key=1 AND COL_NAME(ic.object_id,ic.column_id)='Revision' AND ic.key_ordinal=2)
    THROW 51990, 'Missing multiple-draft revision key', 1;
GO

IF COL_LENGTH(N'dbo.ToolbarActions', N'IsVisible') IS NULL THROW 51990, 'Missing column: ToolbarActions.IsVisible', 1;
GO

-- Source: Verification/GridRegistration.sql
-- Scope  : Integration
-- Module : GridRegistration
-- Fresh-install registration contract. No data mutation or test fixture in production setup.
IF OBJECT_ID(N'dbo.USP_Grid_Execute',N'P') IS NULL
    THROW 51990,'Missing common Grid dispatcher',1;
DECLARE @Expected TABLE (GridId int PRIMARY KEY, TableId int, ExecutionMode varchar(16), ExecutionRouteKey varchar(40));
INSERT @Expected VALUES
    (1003,8320,'Specialized','LiveSpecialized'),
    (1004,8330,'Specialized','LiveSpecialized'),
    (1005,8320,'Specialized','EmployeePhones'),
    (1006,8330,'Specialized','OwnerAddresses'),
    (1007,8350,'Specialized','AppChoiceGroup'),
    (1008,8350,'Specialized','LiveSpecialized'),
    (1009,8360,'Specialized','LiveSpecialized'),
    (1010,8370,'Standard',NULL),
    (1011,8380,'Standard',NULL),
    (1012,8390,'Standard',NULL),
    (1013,8400,'Standard',NULL),
    (1014,8410,'Standard',NULL),
    (1015,8420,'Standard',NULL),
    (1016,8370,'Specialized','LiveSpecialized'),
    (1017,8410,'Specialized','LiveSpecialized'),
    (1018,8420,'Specialized','LiveSpecialized'),
    (1019,8430,'Specialized','OwnerDocuments'),
    (1020,8440,'Specialized','OwnerNotes'),
    (1021,8450,'Specialized','ApplicationLogs'),
    (1022,8450,'Specialized','ApplicationLogs'),
    (1024,8470,'Specialized','LiveSpecialized'),
    (1025,8480,'Specialized','LiveSpecialized'),
    (1026,8490,'Specialized','LiveSpecialized'),
    (1027,8500,'Specialized','LiveSpecialized'),
    (1028,8510,'Specialized','LiveSpecialized'),
    (1029,8510,'Specialized','LiveSpecialized'),
    (1030,8550,'Specialized','Attachment'),
    (1031,8430,'Specialized','Attachment'),
    (1032,8580,'Specialized','Attachment'),
    (1033,8620,'Specialized','Notification'),
    (1034,8620,'Specialized','Notification'),
    (1035,8620,'Specialized','Notification'),
    (1036,8620,'Specialized','Notification'),
    (1037,8630,'Specialized','Notification'),
    (1038,8630,'Specialized','Notification'),
    (1039,8640,'Specialized','Notification'),
    (1040,8650,'Specialized','Notification'),
    (1041,8640,'Specialized','Notification');
IF EXISTS (SELECT GridId,TableId,ExecutionMode,ExecutionRouteKey FROM @Expected
    EXCEPT SELECT GridId,TableId,ExecutionMode,ExecutionRouteKey FROM dbo.AppGrids)
    THROW 51990,'Existing Grid registration contract mismatch',1;
IF EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId IN(1001,1002,1023))
    THROW 51990,'Reserved or retired GridId registered',1;
IF EXISTS(SELECT 1 FROM dbo.AppGrids g JOIN dbo.AppTables t ON t.TableId=g.TableId
    WHERE g.ExecutionMode='Standard' AND (t.IsStandardGridSource=0 OR t.PrimaryKeyColumnId<>g.RowIdColumnId))
    THROW 51990,'Unapproved Standard Grid registration',1;
-- Execute metadata-only validation for the six converted roots; no user or business rows required.
DECLARE @id int=1010,@request nvarchar(max),@response nvarchar(max);
WHILE @id<=1015
BEGIN
    SET @request=N'{"GridId":'+CONVERT(nvarchar(10),@id)+N'}';
    EXEC dbo.USP_Grid_Execute @Operation=N'Chooser',@RequestJson=@request,@ResponseJson=@response OUTPUT;
    IF ISNULL(TRY_CONVERT(int,JSON_VALUE(@response,'$.GridId')),0)<>@id
        THROW 51990,'Standard chooser verification failed',1;
    SET @id+=1;
END;
PRINT 'Grid registration and Standard chooser checks passed.';
GO

-- Source: Verification/JsonValues.sql
-- Scope  : Integration
-- Module : JsonValues
-- Verify the SQL Server 2019 JSON value contract.
DECLARE @Cases TABLE (Value NVARCHAR(MAX), Expected BIT);
INSERT @Cases VALUES
    (N'"text"', 1), (N'true', 1), (N'false', 1), (N'null', 1),
    (N'123', 1), (N'-1.2e3', 1), (N'[]', 1), (N'{}', 1),
    (N'"a,b"', 1), (N'  true  ', 1), (N'1,2', 0),
    (N'', 0), (N' ', 0), (N'not json', 0), (N'1,', 0), (NULL, 0);
IF EXISTS (SELECT 1 FROM @Cases WHERE dbo.fn_IsSingleJsonValue(Value) <> Expected)
    THROW 51990, 'SQL Server 2019 JSON value validation failed.', 1;
PRINT 'PASS: single JSON value validation.';
GO

-- Source: Verification/NavigationManifest.sql
-- Scope  : Integration
-- Module : NavigationManifest
-- Final navigation metadata snapshot from the actual applicationMetadata.json.
SET NOCOUNT ON;

IF (SELECT COUNT(*) FROM dbo.AppPages) <> 15
    THROW 51991, 'Final AppPages row count differs from the application manifest.', 1;

IF EXISTS
(
    SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive
    FROM (VALUES
        (1000, N'Employee', N'Employees', N'employees', 8370, 1, 1, 1),
        (1300, N'Addresses', N'Addresses', N'addresses', 8330, 1, 2, 1),
        (1200, N'Phone Numbers', N'Phone Numbers', N'phoneNumbers', 8320, 1, 3, 1),
        (1100, N'Department', N'Departments', N'departments', 8380, 1, 4, 1),
        (1600, N'Skill', N'Skills', N'skills', 8390, 1, 5, 1),
        (1700, N'Country', N'Countries', N'countries', 8400, 1, 6, 1),
        (1800, N'State', N'States', N'states', 8410, 1, 7, 1),
        (1900, N'City', N'Cities', N'cities', 8420, 1, 8, 1),
        (1400, N'App Choices', N'App Choices', N'appChoices', 8350, 0, NULL, 1),
        (1500, N'App Choice Groups', N'App Choice Groups', N'appChoicesGroups', 8360, 0, NULL, 1),
        (2000, N'Application Logs', N'Application Logs', N'applicationLogs', 8450, 1, 9, 1),
        (2100, N'User', N'Users', N'users', 8470, 1, 10, 1),
        (2200, N'Role', N'Roles', N'roles', 8480, 1, 11, 1)
    ) AS Expected(PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive)
    EXCEPT
    SELECT PageID, PageName, PageTitle, PageKey, PrimaryTableID, ShowInMenu, SortOrder, IsActive FROM dbo.AppPages
)
    THROW 51991, 'Final AppPages values differ from the application manifest.', 1;

IF (SELECT COUNT(*) FROM dbo.AppTabs) <> 49
    THROW 51991, 'Final AppTabs row count differs from the application manifest.', 1;

IF EXISTS
(
    SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive
    FROM (VALUES
        (1001, N'list', N'List', N'List', 1, NULL, 1010, 1, 1),
        (1002, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1003, N'documents', N'Documents', N'Section', 3, NULL, NULL, 1, 1),
        (1004, N'notes', N'Notes', N'Section', 4, NULL, NULL, 1, 1),
        (1101, N'list', N'List', N'List', 1, NULL, 1011, 1, 1),
        (1102, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1201, N'list', N'List', N'List', 1, NULL, 1003, 1, 1),
        (1202, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1301, N'list', N'List', N'List', 1, NULL, 1004, 1, 1),
        (1302, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1401, N'list', N'List', N'List', 1, NULL, 1008, 1, 1),
        (1402, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1501, N'list', N'List', N'List', 1, NULL, 1009, 1, 1),
        (1502, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1601, N'list', N'List', N'List', 1, NULL, 1012, 1, 1),
        (1602, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1701, N'list', N'List', N'List', 1, NULL, 1013, 1, 1),
        (1702, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1801, N'list', N'List', N'List', 1, NULL, 1014, 1, 1),
        (1802, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (1901, N'list', N'List', N'List', 1, NULL, 1015, 1, 1),
        (1902, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (2001, N'list', N'List', N'List', 1, NULL, 1021, 1, 1),
        (2002, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (2101, N'list', N'List', N'List', 1, NULL, 1024, 1, 1),
        (2102, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (2201, N'list', N'List', N'List', 1, NULL, 1025, 1, 1),
        (2202, N'detail', N'Detail', N'Detail', 2, NULL, NULL, 1, 1),
        (2103, N'security', N'Security', N'Section', 3, NULL, NULL, 1, 1),
        (2104, N'sessions', N'Sessions', N'Section', 4, NULL, NULL, 1, 1),
        (2105, N'activity', N'Activity', N'Section', 5, NULL, NULL, 1, 1),
        (2106, N'roles', N'Roles', N'Section', 6, NULL, NULL, 1, 1),
        (2203, N'users', N'Users', N'Section', 3, NULL, NULL, 1, 1)
    ) AS Expected(TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive)
    EXCEPT
    SELECT TabID, TabName, TabTitle, TabType, SortOrder, FormID, GridID, IsVisible, IsActive FROM dbo.AppTabs
)
    THROW 51991, 'Final AppTabs values differ from the application manifest.', 1;

IF (SELECT COUNT(*) FROM dbo.AppSections) <> 59
    THROW 51991, 'Final AppSections row count differs from the application manifest.', 1;

IF EXISTS
(
    SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible
    FROM (VALUES
        (100201, N'employee-details', N'Employee Details', N'Form', NULL, NULL, 1, 1, 1, 1),
        (100202, N'employee-employment', N'Employment', N'Form', NULL, NULL, 2, 1, 1, 1),
        (100203, N'employee-geography', N'Geography', N'Form', NULL, NULL, 3, 1, 1, 1),
        (100204, N'employee-phone-numbers', N'Phone Numbers', N'Grid', NULL, 1005, 4, 1, 1, 1),
        (100205, N'postal-addresses', N'Postal Addresses', N'Grid', NULL, 1006, 5, 1, 1, 1),
        (100206, N'employee-numerics', N'Numeric Values', N'Form', NULL, NULL, 6, 1, 1, 1),
        (100207, N'employee-files', N'Files', N'Form', NULL, NULL, 7, 1, 1, 1),
        (100208, N'employee-notes', N'Employee Notes', N'Form', NULL, NULL, 8, 1, 0, 1),
        (100209, N'employee-audit', N'Audit and Extra Data', N'Form', NULL, NULL, 9, 1, 0, 1),
        (100301, N'employee-documents', N'Documents', N'Grid', NULL, 1019, 1, 1, 1, 1),
        (100401, N'employee-notes-list', N'Notes', N'Grid', NULL, 1020, 1, 1, 1, 1),
        (110201, N'department-detail', N'Department', N'Form', NULL, NULL, 1, 1, 1, 1),
        (120201, N'phone-detail', N'Phone Detail', N'Form', NULL, NULL, 1, 1, 1, 1),
        (130201, N'address-detail', N'Address Detail', N'Form', NULL, NULL, 1, 1, 1, 1),
        (140201, N'app-choice-detail', N'App Choice Detail', N'Form', NULL, NULL, 1, 0, 1, 1),
        (150201, N'app-choice-group-detail', N'App Choice Group Detail', N'Form', NULL, NULL, 1, 0, 1, 1),
        (150202, N'group-choices', N'Group Choices', N'Grid', NULL, 1007, 2, 1, 1, 1),
        (160201, N'skill-detail', N'Skill', N'Form', NULL, NULL, 1, 1, 1, 1),
        (170201, N'country-detail', N'Country', N'Form', NULL, NULL, 1, 1, 1, 1),
        (180201, N'state-detail', N'State', N'Form', NULL, NULL, 1, 1, 1, 1),
        (190201, N'city-detail', N'City', N'Form', NULL, NULL, 1, 1, 1, 1),
        (200201, N'application-log-information', N'Log Information', N'Form', NULL, NULL, 1, 1, 1, 1),
        (200202, N'application-log-api-request', N'Related API Request', N'Form', NULL, NULL, 2, 1, 1, 1),
        (200203, N'application-log-exception', N'Saved Exception & Context', N'Form', NULL, NULL, 3, 1, 1, 1),
        (200204, N'application-log-timeline', N'Request Timeline', N'Grid', NULL, 1022, 4, 1, 1, 1),
        (210201, N'user-detail', N'User', N'Form', NULL, NULL, 1, 1, 1, 1),
        (220201, N'role-detail', N'Role', N'Form', NULL, NULL, 1, 1, 1, 1),
        (210301, N'user-account-access', N'Account Access', N'Form', NULL, NULL, 1, 1, 1, 1),
        (210302, N'user-activation', N'Activation', N'Form', NULL, NULL, 2, 1, 1, 1),
        (210303, N'user-password', N'Password', N'Form', NULL, NULL, 3, 1, 1, 1),
        (210304, N'user-sign-in-protection', N'Sign-in Protection', N'Form', NULL, NULL, 4, 1, 1, 1),
        (210401, N'user-sessions', N'Sessions', N'Grid', NULL, 1026, 1, 1, 1, 1),
        (210501, N'user-activity', N'Activity', N'Grid', NULL, 1027, 1, 1, 1, 1),
        (210601, N'user-roles', N'Assigned Roles', N'Grid', NULL, 1028, 1, 1, 1, 1),
        (220301, N'role-users', N'Assigned Users', N'Grid', NULL, 1029, 1, 1, 1, 1),
        (100302, N'document-version-history', N'Document versions', N'Grid', NULL, 1030, 2, 1, 0, 1),
        (100303, N'deleted-documents', N'Deleted documents', N'Grid', NULL, 1031, 3, 1, 0, 1),
        (100210, N'employee-file-versions', N'Profile file versions', N'Grid', NULL, 1032, 8, 1, 0, 1)
    ) AS Expected(SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible)
    EXCEPT
    SELECT SectionID, SectionName, SectionTitle, SectionType, FormID, GridID, SortOrder, IsCollapsible, DefaultExpanded, IsVisible FROM dbo.AppSections
)
    THROW 51991, 'Final AppSections values differ from the application manifest.', 1;

IF (SELECT COUNT(*) FROM dbo.AppLayoutMappings) <> 125
    THROW 51991, 'Final layout mapping count differs from the application manifest.', 1;

IF EXISTS
(
    SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan
    FROM (VALUES
        (900001, N'Page', NULL, 1000, NULL, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (900002, N'Page', NULL, 1300, NULL, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (900003, N'Page', NULL, 1200, NULL, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (900004, N'Page', NULL, 1100, NULL, NULL, NULL, 4, NULL, NULL, NULL, NULL),
        (900005, N'Page', NULL, 1600, NULL, NULL, NULL, 5, NULL, NULL, NULL, NULL),
        (900006, N'Page', NULL, 1700, NULL, NULL, NULL, 6, NULL, NULL, NULL, NULL),
        (900007, N'Page', NULL, 1800, NULL, NULL, NULL, 7, NULL, NULL, NULL, NULL),
        (900008, N'Page', NULL, 1900, NULL, NULL, NULL, 8, NULL, NULL, NULL, NULL),
        (900009, N'Page', NULL, 1400, NULL, NULL, NULL, 9, NULL, NULL, NULL, NULL),
        (900010, N'Page', NULL, 1500, NULL, NULL, NULL, 10, NULL, NULL, NULL, NULL),
        (900011, N'Page', NULL, 2000, NULL, NULL, NULL, 11, NULL, NULL, NULL, NULL),
        (900012, N'Page', NULL, 2100, NULL, NULL, NULL, 12, NULL, NULL, NULL, NULL),
        (900013, N'Page', NULL, 2200, NULL, NULL, NULL, 13, NULL, NULL, NULL, NULL),
        (910001, N'Tab', 900001, NULL, 1001, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910002, N'Tab', 900001, NULL, 1002, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910021, N'Tab', 900001, NULL, 1003, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (910022, N'Tab', 900001, NULL, 1004, NULL, NULL, 4, NULL, NULL, NULL, NULL),
        (910003, N'Tab', 900004, NULL, 1101, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910004, N'Tab', 900004, NULL, 1102, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910005, N'Tab', 900003, NULL, 1201, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910006, N'Tab', 900003, NULL, 1202, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910007, N'Tab', 900002, NULL, 1301, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910008, N'Tab', 900002, NULL, 1302, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910009, N'Tab', 900009, NULL, 1401, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910010, N'Tab', 900009, NULL, 1402, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910011, N'Tab', 900010, NULL, 1501, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910012, N'Tab', 900010, NULL, 1502, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910013, N'Tab', 900005, NULL, 1601, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910014, N'Tab', 900005, NULL, 1602, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910015, N'Tab', 900006, NULL, 1701, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910016, N'Tab', 900006, NULL, 1702, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910017, N'Tab', 900007, NULL, 1801, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910018, N'Tab', 900007, NULL, 1802, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910019, N'Tab', 900008, NULL, 1901, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910020, N'Tab', 900008, NULL, 1902, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910023, N'Tab', 900011, NULL, 2001, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910024, N'Tab', 900011, NULL, 2002, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910025, N'Tab', 900012, NULL, 2101, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910026, N'Tab', 900012, NULL, 2102, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910027, N'Tab', 900013, NULL, 2201, NULL, NULL, 1, NULL, NULL, NULL, NULL),
        (910028, N'Tab', 900013, NULL, 2202, NULL, NULL, 2, NULL, NULL, NULL, NULL),
        (910029, N'Tab', 900012, NULL, 2103, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (910030, N'Tab', 900012, NULL, 2104, NULL, NULL, 4, NULL, NULL, NULL, NULL),
        (910031, N'Tab', 900012, NULL, 2105, NULL, NULL, 5, NULL, NULL, NULL, NULL),
        (910032, N'Tab', 900012, NULL, 2106, NULL, NULL, 6, NULL, NULL, NULL, NULL),
        (910033, N'Tab', 900013, NULL, 2203, NULL, NULL, 3, NULL, NULL, NULL, NULL),
        (920001, N'Row', 910002, NULL, NULL, NULL, NULL, 1, 1, 1, 1, 6),
        (920002, N'Row', 910002, NULL, NULL, NULL, NULL, 2, 1, 7, 1, 6),
        (930001, N'Section', 920001, NULL, NULL, 100201, NULL, 1, NULL, NULL, NULL, NULL),
        (930002, N'Section', 920001, NULL, NULL, 100202, NULL, 2, NULL, NULL, NULL, NULL),
        (930003, N'Section', 920002, NULL, NULL, 100203, NULL, 1, NULL, NULL, NULL, NULL),
        (930004, N'Section', 920002, NULL, NULL, 100204, NULL, 2, NULL, NULL, NULL, NULL),
        (930005, N'Section', 920002, NULL, NULL, 100205, NULL, 3, NULL, NULL, NULL, NULL),
        (930006, N'Section', 920002, NULL, NULL, 100206, NULL, 4, NULL, NULL, NULL, NULL),
        (930007, N'Section', 920002, NULL, NULL, 100207, NULL, 5, NULL, NULL, NULL, NULL),
        (930008, N'Section', 920002, NULL, NULL, 100208, NULL, 6, NULL, NULL, NULL, NULL),
        (930009, N'Section', 920002, NULL, NULL, 100209, NULL, 7, NULL, NULL, NULL, NULL),
        (930020, N'Section', 910021, NULL, NULL, 100301, NULL, 1, NULL, NULL, NULL, NULL),
        (930021, N'Section', 910022, NULL, NULL, 100401, NULL, 1, NULL, NULL, NULL, NULL),
        (930010, N'Section', 910004, NULL, NULL, 110201, NULL, 1, NULL, NULL, NULL, NULL),
        (930011, N'Section', 910006, NULL, NULL, 120201, NULL, 1, NULL, NULL, NULL, NULL),
        (930012, N'Section', 910008, NULL, NULL, 130201, NULL, 1, NULL, NULL, NULL, NULL),
        (930013, N'Section', 910010, NULL, NULL, 140201, NULL, 1, NULL, NULL, NULL, NULL),
        (930014, N'Section', 910012, NULL, NULL, 150201, NULL, 1, NULL, NULL, NULL, NULL),
        (930015, N'Section', 910012, NULL, NULL, 150202, NULL, 2, NULL, NULL, NULL, NULL),
        (930016, N'Section', 910014, NULL, NULL, 160201, NULL, 1, NULL, NULL, NULL, NULL),
        (930017, N'Section', 910016, NULL, NULL, 170201, NULL, 1, NULL, NULL, NULL, NULL),
        (930018, N'Section', 910018, NULL, NULL, 180201, NULL, 1, NULL, NULL, NULL, NULL),
        (930019, N'Section', 910020, NULL, NULL, 190201, NULL, 1, NULL, NULL, NULL, NULL),
        (930024, N'Section', 910024, NULL, NULL, 200201, NULL, 1, NULL, NULL, NULL, NULL),
        (930025, N'Section', 910024, NULL, NULL, 200202, NULL, 2, NULL, NULL, NULL, NULL),
        (930026, N'Section', 910024, NULL, NULL, 200203, NULL, 3, NULL, NULL, NULL, NULL),
        (930027, N'Section', 910024, NULL, NULL, 200204, NULL, 4, NULL, NULL, NULL, NULL),
        (930029, N'Section', 910026, NULL, NULL, 210201, NULL, 1, NULL, NULL, NULL, NULL),
        (930030, N'Section', 910028, NULL, NULL, 220201, NULL, 1, NULL, NULL, NULL, NULL),
        (930031, N'Section', 910029, NULL, NULL, 210301, NULL, 1, NULL, NULL, NULL, NULL),
        (930032, N'Section', 910029, NULL, NULL, 210302, NULL, 2, NULL, NULL, NULL, NULL),
        (930033, N'Section', 910029, NULL, NULL, 210303, NULL, 3, NULL, NULL, NULL, NULL),
        (930034, N'Section', 910029, NULL, NULL, 210304, NULL, 4, NULL, NULL, NULL, NULL),
        (930035, N'Section', 910030, NULL, NULL, 210401, NULL, 1, NULL, NULL, NULL, NULL),
        (930036, N'Section', 910031, NULL, NULL, 210501, NULL, 1, NULL, NULL, NULL, NULL),
        (930037, N'Section', 910032, NULL, NULL, 210601, NULL, 1, NULL, NULL, NULL, NULL),
        (930038, N'Section', 910033, NULL, NULL, 220301, NULL, 1, NULL, NULL, NULL, NULL),
        (930039, N'Section', 910021, NULL, NULL, 100302, NULL, 2, NULL, NULL, NULL, NULL),
        (930040, N'Section', 910021, NULL, NULL, 100303, NULL, 3, NULL, NULL, NULL, NULL),
        (930041, N'Section', 920002, NULL, NULL, 100210, NULL, 8, NULL, NULL, NULL, NULL)
    ) AS Expected(LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan)
    EXCEPT
    SELECT LayoutID, LayoutType, ParentLayoutID, PageID, TabID, SectionID, ColumnID, PositionIndex, RowNo, ColumnNo, RowSpan, ColSpan FROM dbo.AppLayoutMappings
)
    THROW 51991, 'Final layout mappings differ from the application manifest.', 1;

PRINT 'PASS: final application navigation manifest.';
GO

IF NOT EXISTS (SELECT 1 FROM dbo.AppPages WHERE PageID=2300 AND PageKey=N'myNotifications' AND PrimaryTableID=8620) THROW 51991,'Missing personal notification page',1;
IF (SELECT COUNT(*) FROM dbo.AppTabs WHERE TabID IN (2301,2302,2303,2304,2305,2307))<>6 THROW 51991,'Missing personal notification tabs',1;
IF (SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN(1033,1034,1035,1036) AND TableId=8620 AND RowIdColumnId=86201)<>4 THROW 51991,'Missing personal notification grids',1;
GO

IF NOT EXISTS(SELECT 1 FROM dbo.AppPages WHERE PageID=2400 AND PageKey=N'notificationManagement' AND PrimaryTableID=8630) THROW 51991,'Missing notification management page',1;
IF (SELECT COUNT(*) FROM dbo.AppTabs WHERE TabID IN(2306,2308,2401,2402,2403,2405,2407))<>7 THROW 51991,'Missing notification management tabs',1;
IF (SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN(1037,1038) AND TableId=8630 AND RowIdColumnId=86301)<>2 THROW 51991,'Missing published notification grids',1;
GO

IF (SELECT COUNT(*) FROM dbo.AppTabs WHERE TabID IN (2309,2404,2406))<>3 THROW 51991,'Missing notification completion tabs',1;
IF (SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN (1039,1040))<>2 THROW 51991,'Missing admin notification grids',1;
GO

IF NOT EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId=1041 AND TableId=8640 AND RowIdColumnId=86401) THROW 51991,'Missing sender recipient grid',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppSections WHERE SectionID=230804 AND SectionType=N'Grid' AND GridID=1041) THROW 51991,'Missing sender recipient section',1;
GO

IF NOT EXISTS(SELECT 1 FROM dbo.AppSections WHERE SectionID=240704 AND SectionType=N'Grid' AND SectionName=N'notification-compose-drafts') THROW 51991,'Missing notification draft section',1;
IF NOT EXISTS(SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID=930120 AND SectionID=240704 AND ParentLayoutID=910112) THROW 51991,'Missing draft section layout',1;
GO

-- Source: Verification/RelatedOwnerFreshSetup.sql
-- Scope  : Integration
-- Module : RelatedOwnerFreshSetup
-- Fresh-setup shape checks only. No test rows or business fixtures.
IF NOT EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners WHERE EntityTypeCode=N'EMP' AND EntityTypeId=102 AND AddressDirectory=1)
    THROW 51990, 'Employee owner registration missing', 1;
IF EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners WHERE EntityId IS NOT NULL)
    THROW 51990, 'Fresh setup must not create business owners', 1;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_key_columns f
    JOIN sys.columns c ON c.object_id=f.parent_object_id AND c.column_id=f.parent_column_id
    WHERE f.parent_object_id=OBJECT_ID(N'dbo.Phones') AND f.referenced_object_id=OBJECT_ID(N'dbo.Employee') AND c.name=N'employeeId')
    THROW 51990, 'Employee–Phone direct FK missing', 1;
IF COL_LENGTH(N'dbo.Phones',N'entityTypeId') IS NOT NULL OR COL_LENGTH(N'dbo.Phones',N'entityId') IS NOT NULL
    THROW 51990, 'Phone must retain its direct relationship', 1;
GO

-- Source: Verification/RoleFoundationFreshSetup.sql
-- Scope  : Integration
-- Module : RoleFoundationFreshSetup
-- Run as part of clean installation, before SQL administrator bootstrap.
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Code COLLATE Latin1_General_100_BIN2=N'ADMIN' AND IsActive=1)
    THROW 51950, 'Missing active ADMIN system role.', 1;
IF EXISTS (SELECT 1 FROM dbo.Users) OR EXISTS (SELECT 1 FROM dbo.Employee)
    THROW 51951, 'Fresh production setup must not create employee or user records before bootstrap.', 1;
PRINT 'PASS: ADMIN role exists; no production demo employee/user records.';
GO
