-- SmartOffice GBC-V1: Code Generator additions OVER the existing AR03 BaseProject DB.
-- Stop API; back up database; select the intended application DB in SSMS. Never rerun Combined_Setup over existing data.
-- Default: read/review only (metadata changes rolled back). On a fresh AR03 DB, set @InstallPrerequisites=1 to install approved schema extensions first.
-- Those prerequisite schema changes commit independently. Then review @Apply=0 output; set @Apply=1 to commit reviewed metadata on rerun.
-- 60 legacy seed defaults are optional and fresh-DB only; not executed here, see database/60_BSYNC_Legacy_Layout_Defaults.sql.
-- Source-reviewed; SQL Server execution on this new combined patch is still required on a disposable clone.
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @InstallPrerequisites bit=0;
DECLARE @Apply bit=0;
IF DB_ID()<=4 OR @@TRANCOUNT<>0 THROW 51063,'Select the application DB and close existing transactions.',1;
IF OBJECT_ID(N'dbo.AppColumns',N'U') IS NULL OR OBJECT_ID(N'dbo.AppLayoutMappings',N'U') IS NULL OR OBJECT_ID(N'dbo.AppColumnProperties',N'U') IS NULL
    THROW 51063,'AR03 base schema is required first; do not run over a blank or unrelated database.',1;
DECLARE @IdentityDefinition nvarchar(max)=(SELECT definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.AppLayoutMappings') AND name=N'CK_AppLayoutMappings_Identity' AND is_disabled=0 AND is_not_trusted=0);
IF @IdentityDefinition IS NULL THROW 51063,'Expected trusted AR03 layout identity constraint missing.',1;
IF @IdentityDefinition NOT LIKE N'%''CustomControl''%' AND @IdentityDefinition LIKE N'%''Popup''%' THROW 51063,'Unrecognized partial layout schema; review manually.',1;
IF OBJECT_ID(N'dbo.AppLayoutProperties',N'U') IS NULL OR @IdentityDefinition NOT LIKE N'%''CustomControl''%'
BEGIN
    IF @InstallPrerequisites=0 THROW 51063,'Designer migration 58 required. Set @InstallPrerequisites=1 after backup.',1;
    EXEC sys.sp_executesql N'/* ============================================================================
   Designer layout extensions (Phase 07)
   Prerequisite: the existing application hierarchy migrations (through 57).
   Adds per-placement configuration and explicit unbound custom-control support.
   Existing Page, Tab, Row, Section and bound Control identities remain valid.
   ============================================================================ */
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    /* 01. Serialize migration with existing application metadata writers. */
    DECLARE @LockResult INT;

    EXEC @LockResult = sys.sp_getapplock
        @Resource = N''PTSOfficeEmployee.ApplicationMetadata'',
        @LockMode = N''Exclusive'',
        @LockOwner = N''Transaction'',
        @LockTimeout = 10000;

    IF @LockResult < 0
    BEGIN
        THROW 51000, ''Could not acquire the application metadata lock.'', 1;
    END;

    IF OBJECT_ID(N''dbo.AppLayoutMappings'', N''U'') IS NULL
        OR OBJECT_ID(N''dbo.AppColumns'', N''U'') IS NULL
    BEGIN
        THROW 51001, ''Apply the application hierarchy migrations before the Designer extensions.'', 1;
    END;

    /* 02. Store Designer-only settings by placement, not by column identity. */
    IF OBJECT_ID(N''dbo.AppLayoutProperties'', N''U'') IS NULL
    BEGIN
        CREATE TABLE dbo.AppLayoutProperties
        (
            LayoutID INT NOT NULL,
            LayoutSettingsJson NVARCHAR(MAX) NOT NULL,

            CONSTRAINT PK_AppLayoutProperties
                PRIMARY KEY (LayoutID),

            CONSTRAINT FK_AppLayoutProperties_AppLayoutMappings
                FOREIGN KEY (LayoutID)
                REFERENCES dbo.AppLayoutMappings (LayoutID),

            CONSTRAINT CK_AppLayoutProperties_Json
                CHECK
                (
                    ISJSON(LayoutSettingsJson) = 1
                    AND LEFT(LTRIM(LayoutSettingsJson), 1) = N''{''
                )
        );
    END;

    /* 03. Extend the existing identity check, without weakening bound controls. */
    IF NOT EXISTS
    (
        SELECT 1
        FROM sys.check_constraints
        WHERE parent_object_id = OBJECT_ID(N''dbo.AppLayoutMappings'')
            AND name = N''CK_AppLayoutMappings_Identity''
    )
    BEGIN
        THROW 51002, ''The expected AppLayoutMappings identity constraint is missing.'', 1;
    END;

    ALTER TABLE dbo.AppLayoutMappings
        DROP CONSTRAINT CK_AppLayoutMappings_Identity;

    ALTER TABLE dbo.AppLayoutMappings WITH CHECK
        ADD CONSTRAINT CK_AppLayoutMappings_Identity CHECK
        (
            (
                LayoutType = ''Page''
                AND PageID IS NOT NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NULL
            )
            OR
            (
                LayoutType = ''Tab''
                AND PageID IS NULL
                AND TabID IS NOT NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = ''Row''
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = ''Section''
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NOT NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = ''Control''
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NOT NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = ''CustomControl''
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
        );

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
    BEGIN
        ROLLBACK TRANSACTION;
    END;

    THROW;
END CATCH;';
END;
SET @IdentityDefinition=(SELECT definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.AppLayoutMappings') AND name=N'CK_AppLayoutMappings_Identity');
IF @IdentityDefinition NOT LIKE N'%''Popup''%' OR @IdentityDefinition NOT LIKE N'%''Component''%' OR @IdentityDefinition NOT LIKE N'%''Drawer''%'
BEGIN
    IF @InstallPrerequisites=0 THROW 51063,'Designer migration 59 required. Set @InstallPrerequisites=1 after backup.',1;
    EXEC sys.sp_executesql N'/* ============================================================================
   Generic Designer root extension (GUD-02)
   Prerequisite: existing hierarchy and migration 58.
   Extends root identities without introducing tables or columns.
   Existing Page, Tab, Row, Section and bound Control identities remain valid.
   ============================================================================ */
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    /* 01. Serialize migration with existing application metadata writers. */
    DECLARE @LockResult INT;

    EXEC @LockResult = sys.sp_getapplock
        @Resource = N''PTSOfficeEmployee.ApplicationMetadata'',
        @LockMode = N''Exclusive'',
        @LockOwner = N''Transaction'',
        @LockTimeout = 10000;

    IF @LockResult < 0
    BEGIN
        THROW 51000, ''Could not acquire the application metadata lock.'', 1;
    END;

    IF OBJECT_ID(N''dbo.AppLayoutMappings'', N''U'') IS NULL
        OR OBJECT_ID(N''dbo.AppColumns'', N''U'') IS NULL
    BEGIN
        THROW 51001, ''Apply the application hierarchy migrations before the Designer extensions.'', 1;
    END;

    IF OBJECT_ID(N''dbo.AppLayoutProperties'', N''U'') IS NULL
        THROW 51003, ''Apply migration 58 first.'', 1;

    /* 03. Extend the existing identity check, without weakening bound controls. */
    IF NOT EXISTS
    (
        SELECT 1
        FROM sys.check_constraints
        WHERE parent_object_id = OBJECT_ID(N''dbo.AppLayoutMappings'')
            AND name = N''CK_AppLayoutMappings_Identity''
    )
    BEGIN
        THROW 51002, ''The expected AppLayoutMappings identity constraint is missing.'', 1;
    END;

    IF EXISTS (SELECT PageID FROM dbo.AppLayoutMappings WHERE PageID IS NOT NULL GROUP BY PageID HAVING COUNT(*) > 1)
        THROW 51004, ''Duplicate design roots must be resolved before migration.'', 1;

    ALTER TABLE dbo.AppLayoutMappings
        DROP CONSTRAINT CK_AppLayoutMappings_Identity;

    ALTER TABLE dbo.AppLayoutMappings WITH CHECK
        ADD CONSTRAINT CK_AppLayoutMappings_Identity CHECK
        (
            (
                LayoutType IN (''Page'', ''Popup'', ''Component'', ''Drawer'')
                AND PageID IS NOT NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NULL
            )
            OR
            (
                LayoutType = ''Tab''
                AND PageID IS NULL
                AND TabID IS NOT NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = ''Row''
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = ''Section''
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NOT NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = ''Control''
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NOT NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = ''CustomControl''
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
        );

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
    BEGIN
        ROLLBACK TRANSACTION;
    END;

    THROW;
END CATCH;';
END;
IF EXISTS(SELECT 1 FROM (VALUES(N'SqlDataType'),(N'SqlIsNullable'),(N'SqlIsIdentity'),(N'SqlDefaultExpression'),(N'SqlIsComputed'),(N'SqlComputedExpression'),(N'SqlIsRowVersion'),(N'SqlScale')) p(Name) WHERE COL_LENGTH(N'dbo.AppColumns',p.Name) IS NULL)
BEGIN
    IF @InstallPrerequisites=0 THROW 51063,'Migration 61 required. Set @InstallPrerequisites=1 after backup.',1;
    EXEC sys.sp_executesql N'/* CG-Rebuild-V1: user-approved application metadata extension.
   Run manually against the common isolated development database before starting updated API.
   Only dbo.AppColumns schema is changed; existing rows retain NULL (unknown).
   COL_LENGTH checks this application-owned metadata table for idempotence only.
   No business-table catalog discovery, SQL generation or automatic migration. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_ID() <= 4 THROW 51061, ''Select a user database.'', 1;
IF @@TRANCOUNT <> 0 THROW 51061, ''Use a dedicated connection.'', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @LockResult61 int;
    EXEC @LockResult61 = sys.sp_getapplock
        @Resource = N''PTSOfficeEmployee.ApplicationMetadata'',
        @LockMode = N''Exclusive'', @LockOwner = N''Transaction'', @LockTimeout = 10000;
    IF @LockResult61 < 0 THROW 51061, ''Cannot acquire metadata lock.'', 1;
    IF COL_LENGTH(N''dbo.AppColumns'', N''SqlDataType'') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlDataType] nvarchar(32) NULL;
    IF COL_LENGTH(N''dbo.AppColumns'', N''SqlIsNullable'') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlIsNullable] bit NULL;
    IF COL_LENGTH(N''dbo.AppColumns'', N''SqlIsIdentity'') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlIsIdentity] bit NULL;
    IF COL_LENGTH(N''dbo.AppColumns'', N''SqlDefaultExpression'') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlDefaultExpression] nvarchar(2000) NULL;
    IF COL_LENGTH(N''dbo.AppColumns'', N''SqlIsComputed'') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlIsComputed] bit NULL;
    IF COL_LENGTH(N''dbo.AppColumns'', N''SqlComputedExpression'') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlComputedExpression] nvarchar(2000) NULL;
    IF COL_LENGTH(N''dbo.AppColumns'', N''SqlIsRowVersion'') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlIsRowVersion] bit NULL;
    IF COL_LENGTH(N''dbo.AppColumns'', N''SqlScale'') IS NULL
        ALTER TABLE dbo.AppColumns ADD [SqlScale] int NULL;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;';
END;
-- Run the reviewed metadata-only transaction after prerequisites have been installed.
EXEC sys.sp_executesql N'-- GBC-V1 reviewed metadata correction over AR03. Operator migration only; generator never reads sys catalogs.
-- Stop API, back up DB, select the actual Code Generator database. Run 61 first if SQL properties are absent.
-- Run with @Apply=0 to review before/after; set @Apply=1 only after review and rerun. No business-table writes.
-- Does not allocate missing RowVersion/UserId/audit identities, change layouts or clear native acceptance gates.
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_ID() <= 4 OR @@TRANCOUNT <> 0 THROW 51063, ''Select the application database and close existing transactions first.'', 1;
IF COL_LENGTH(N''dbo.AppColumns'',N''SqlDataType'') IS NULL OR COL_LENGTH(N''dbo.AppColumns'',N''SqlScale'') IS NULL OR OBJECT_ID(N''dbo.AppColumnProperties'',N''U'') IS NULL
    THROW 51063, ''Apply the existing Code Generator metadata prerequisites including 61 first.'', 1;
DECLARE @Expected TABLE(TableID int, ColumnID int, TableName sysname, ColumnName sysname, OldLogical nvarchar(32), LogicalType nvarchar(32), SqlType sysname, Nullable bit, IdentityFlag bit, ScaleValue int NULL, PrecisionValue int NULL, LengthBytes int NULL, DefaultExpression nvarchar(2000) NULL, FillLength int NULL, ReadOnlyProjection bit, PRIMARY KEY(TableID,ColumnID));
INSERT @Expected VALUES
(8330,83301,N''Addresses'',N''addressId'',N''integer'',N''integer'',N''int'',0,0,NULL,NULL,NULL,N''NEXT VALUE FOR dbo.AddressIdSequence'',NULL,0),
(8330,83302,N''Addresses'',N''entityId'',N''text'',N''text'',N''nvarchar'',0,0,NULL,NULL,128,NULL,NULL,0),
(8330,83303,N''Addresses'',N''addressType'',N''text'',N''text'',N''nvarchar'',0,0,NULL,NULL,120,NULL,NULL,0),
(8330,83304,N''Addresses'',N''completeAddress'',N''text'',N''text'',N''nvarchar'',0,0,NULL,NULL,4000,NULL,NULL,0),
(8330,83305,N''Addresses'',N''map'',N''boolean'',N''boolean'',N''bit'',0,0,NULL,NULL,NULL,NULL,NULL,0),
(8330,83402,N''Addresses'',N''entityTypeId'',N''integer'',N''integer'',N''int'',0,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83701,N''Employee'',N''EmployeeId'',N''integer'',N''integer'',N''int'',0,1,NULL,NULL,NULL,NULL,NULL,0),
(8370,83702,N''Employee'',N''FullName'',N''text'',N''text'',N''nvarchar'',0,0,NULL,NULL,300,NULL,NULL,0),
(8370,83703,N''Employee'',N''EmployeeCode'',N''text'',N''text'',N''nvarchar'',0,0,NULL,NULL,60,NULL,NULL,0),
(8370,83704,N''Employee'',N''Description'',N''text'',N''text'',N''nvarchar'',0,0,NULL,NULL,-1,NULL,NULL,0),
(8370,83705,N''Employee'',N''Email'',N''text'',N''text'',N''nvarchar'',0,0,NULL,NULL,508,NULL,NULL,0),
(8370,83706,N''Employee'',N''Phone'',N''text'',N''text'',N''nvarchar'',1,0,NULL,NULL,60,NULL,NULL,0),
(8370,83707,N''Employee'',N''Website'',N''text'',N''text'',N''nvarchar'',1,0,NULL,NULL,1000,NULL,NULL,0),
(8370,83708,N''Employee'',N''IsActive'',N''boolean'',N''boolean'',N''bit'',0,0,NULL,NULL,NULL,N''1'',NULL,0),
(8370,83709,N''Employee'',N''ConsentStatus'',N''boolean'',N''boolean'',N''bit'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83710,N''Employee'',N''Age'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83711,N''Employee'',N''LargeReferenceNo'',N''text'',N''integer'',N''bigint'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83712,N''Employee'',N''Quantity'',N''decimal'',N''decimal'',N''decimal'',0,0,3,18,NULL,NULL,NULL,0),
(8370,83713,N''Employee'',N''SalaryAmount'',N''decimal'',N''decimal'',N''decimal'',0,0,4,19,NULL,NULL,NULL,0),
(8370,83714,N''Employee'',N''SalaryCurrencyId'',N''integer'',N''integer'',N''int'',0,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83715,N''Employee'',N''GrowthPercent'',N''decimal'',N''decimal'',N''decimal'',0,0,4,9,NULL,NULL,NULL,0),
(8370,83716,N''Employee'',N''ApproximateMeasurement'',N''float'',N''float'',N''float'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83717,N''Employee'',N''BirthDate'',N''date'',N''date'',N''date'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83718,N''Employee'',N''WorkStartTime'',N''text'',N''time'',N''time'',1,0,0,NULL,NULL,NULL,NULL,0),
(8370,83719,N''Employee'',N''MeetingLocalAt'',N''text'',N''datetime'',N''datetime2'',1,0,3,NULL,NULL,NULL,NULL,0),
(8370,83720,N''Employee'',N''MeetingTimeZoneId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83721,N''Employee'',N''CreatedUtc'',N''datetime'',N''datetime'',N''datetime2'',0,0,3,NULL,NULL,N''SYSUTCDATETIME()'',NULL,0),
(8370,83722,N''Employee'',N''RecordedAt'',N''text'',N''datetime'',N''datetimeoffset'',1,0,3,NULL,NULL,NULL,NULL,1),
(8370,83723,N''Employee'',N''ExternalGuid'',N''text'',N''text'',N''uniqueidentifier'',1,0,NULL,NULL,NULL,NULL,NULL,1),
(8370,83724,N''Employee'',N''CustomLabel'',N''text'',N''text'',N''nvarchar'',1,0,NULL,NULL,200,NULL,NULL,0),
(8370,83725,N''Employee'',N''DepartmentId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83726,N''Employee'',N''ManagerEmployeeId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83727,N''Employee'',N''CountryId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83728,N''Employee'',N''StateId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83729,N''Employee'',N''CityId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83730,N''Employee'',N''GenderChoiceId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83731,N''Employee'',N''StatusChoiceId'',N''integer'',N''integer'',N''int'',0,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83732,N''Employee'',N''EmploymentTypeChoiceId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83733,N''Employee'',N''SourceChoiceId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83734,N''Employee'',N''ModifiedUtc'',N''datetime'',N''datetime'',N''datetime2'',1,0,3,NULL,NULL,NULL,NULL,0),
(8370,83735,N''Employee'',N''NotesHtml'',N''text'',N''text'',N''nvarchar'',1,0,NULL,NULL,-1,NULL,NULL,0),
(8370,83736,N''Employee'',N''ExtraDataJson'',N''text'',N''text'',N''nvarchar'',1,0,NULL,NULL,-1,NULL,NULL,0),
(8370,83737,N''Employee'',N''PhotoFileId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83738,N''Employee'',N''ResumeFileId'',N''integer'',N''integer'',N''int'',1,0,NULL,NULL,NULL,NULL,NULL,0),
(8370,83750,N''Employee'',N''RemoteWorkAllowed'',N''boolean'',N''boolean'',N''bit'',0,0,NULL,NULL,NULL,N''(0)'',NULL,0),
(8370,83751,N''Employee'',N''PreferredContactMethodsJson'',N''text'',N''text'',N''nvarchar'',0,0,NULL,NULL,200,N''(N''''[]'''')'',100,0),
(8380,83801,N''Department'',N''Id'',N''integer'',N''integer'',N''int'',0,1,NULL,NULL,NULL,NULL,NULL,0),
(8400,84001,N''Country'',N''Id'',N''integer'',N''integer'',N''int'',0,1,NULL,NULL,NULL,NULL,NULL,0),
(8410,84101,N''State'',N''Id'',N''integer'',N''integer'',N''int'',0,1,NULL,NULL,NULL,NULL,NULL,0),
(8410,84104,N''State'',N''CountryId'',N''integer'',N''integer'',N''int'',0,0,NULL,NULL,NULL,NULL,NULL,0),
(8420,84201,N''City'',N''Id'',N''integer'',N''integer'',N''int'',0,1,NULL,NULL,NULL,NULL,NULL,0),
(8420,84204,N''City'',N''StateId'',N''integer'',N''integer'',N''int'',0,0,NULL,NULL,NULL,NULL,NULL,0);
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @LockResult int;
    EXEC @LockResult=sys.sp_getapplock @Resource=N''PTSOfficeEmployee.ApplicationMetadata'', @LockMode=''Exclusive'', @LockOwner=''Transaction'', @LockTimeout=10000;
    IF @LockResult<0 THROW 51063, ''Cannot acquire metadata lock.'',1;
    IF EXISTS(SELECT 1 FROM @Expected e LEFT JOIN dbo.AppTables t ON t.TableID=e.TableID AND t.TableName=e.TableName
        LEFT JOIN dbo.AppColumns c ON c.TableID=e.TableID AND c.ColumnID=e.ColumnID AND c.ColumnName=e.ColumnName
        WHERE t.TableID IS NULL OR c.ColumnID IS NULL OR c.DataType NOT IN (e.OldLogical,e.LogicalType))
        THROW 51063,''Registered identities or logical types differ; review current metadata. No changes applied.'',1;
    IF EXISTS(SELECT 1 FROM @Expected e LEFT JOIN sys.tables t ON t.name=e.TableName AND SCHEMA_NAME(t.schema_id)=N''dbo''
        LEFT JOIN sys.columns c ON c.object_id=t.object_id AND c.name=e.ColumnName
        LEFT JOIN sys.types ty ON ty.user_type_id=c.user_type_id
        LEFT JOIN sys.default_constraints dc ON dc.object_id=c.default_object_id
        WHERE c.column_id IS NULL OR ty.name<>e.SqlType OR c.is_nullable<>e.Nullable OR c.is_identity<>e.IdentityFlag OR c.is_computed<>0
          OR (e.ScaleValue IS NOT NULL AND c.scale<>e.ScaleValue) OR (e.PrecisionValue IS NOT NULL AND c.precision<>e.PrecisionValue)
          OR (e.LengthBytes IS NOT NULL AND c.max_length<>e.LengthBytes)
          OR ISNULL(LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(dc.definition,N''('',N''''),N'')'',N''''),N'' '',N''''),N''[dbo]'',N''dbo''),N''[AddressIdSequence]'',N''AddressIdSequence'')),N'''')<>ISNULL(LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(e.DefaultExpression,N''('',N''''),N'')'',N''''),N'' '',N''''),N''[dbo]'',N''dbo''),N''[AddressIdSequence]'',N''AddressIdSequence'')),N''''))
        THROW 51063,''Physical SQL schema differs from reviewed AR03 column facts. No changes applied.'',1;
    IF EXISTS(SELECT 1 FROM @Expected e JOIN dbo.AppColumns c ON c.TableID=e.TableID AND c.ColumnID=e.ColumnID
        WHERE (NULLIF(LTRIM(RTRIM(c.SqlDataType)),N'''') IS NOT NULL AND c.SqlDataType<>e.SqlType)
          OR (c.SqlIsNullable IS NOT NULL AND c.SqlIsNullable<>e.Nullable) OR (c.SqlIsIdentity IS NOT NULL AND c.SqlIsIdentity<>e.IdentityFlag)
          OR (c.SqlIsComputed IS NOT NULL AND c.SqlIsComputed<>0) OR (c.SqlIsRowVersion IS NOT NULL AND c.SqlIsRowVersion<>0) OR c.SqlComputedExpression IS NOT NULL
          OR (c.SqlScale IS NOT NULL AND (e.ScaleValue IS NULL OR c.SqlScale<>e.ScaleValue))
          OR (e.PrecisionValue IS NOT NULL AND c.[Precision] IS NOT NULL AND c.[Precision]<>e.PrecisionValue)
          OR (e.FillLength IS NOT NULL AND c.[Length] IS NOT NULL AND c.[Length]<>e.FillLength)
          OR (c.SqlDefaultExpression IS NOT NULL AND ISNULL(LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(c.SqlDefaultExpression,N''('',N''''),N'')'',N''''),N'' '',N''''),N''[dbo]'',N''dbo''),N''[AddressIdSequence]'',N''AddressIdSequence'')),N'''')<>ISNULL(LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(e.DefaultExpression,N''('',N''''),N'')'',N''''),N'' '',N''''),N''[dbo]'',N''dbo''),N''[AddressIdSequence]'',N''AddressIdSequence'')),N''''))
          OR (e.ReadOnlyProjection=1 AND ISNULL(c.IncludedInForm,1)<>0 AND ISNULL(c.IsReadOnly,0)<>1))
        THROW 51063,''Existing explicit metadata conflicts with reviewed facts. No custom settings overwritten.'',1;
    IF EXISTS(SELECT 1 FROM (VALUES(8370,83701),(8330,83301),(8380,83801),(8400,84001),(8410,84101),(8420,84201)) p(TableID,ColumnID)
        WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables t WHERE t.TableID=p.TableID AND t.PrimaryKeyColumnId=p.ColumnID))
        THROW 51063,''Primary-key registration differs from reviewed AR03 contract.'',1;
    IF NOT EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridID=1006 AND TableID=8330 AND RowIdColumnId=83301 AND ExecutionMode=''Specialized'' AND ExecutionRouteKey=''OwnerAddresses'')
        OR (SELECT COUNT(*) FROM dbo.EntityTypes WHERE entityTypeCode=''EMP'' AND isActive=1)<>1
        THROW 51063,''Existing Addresses owner grid or active EMP contract differs.'',1;
    -- ExactNumber descriptors already exist in the reference seed; do not replace custom validation.
    IF EXISTS(SELECT 1 FROM (VALUES(83711,N''NUM'',N''bigint'',NULL,0),(83712,N''DEC'',N''decimal'',3,0),(83713,N''CUR'',N''decimal'',4,0),(83715,N''PCT'',N''decimal'',4,1)) x(ColumnID,ControlType,Kind,ScaleValue,PercentFlag)
       JOIN dbo.AppColumns c ON c.TableID=8370 AND c.ColumnID=x.ColumnID
       LEFT JOIN dbo.AppColumnProperties p ON p.TableID=c.TableID AND p.ColumnID=c.ColumnID
       WHERE ISNULL(c.ControlType,N'''')<>x.ControlType OR ISNULL(JSON_VALUE(p.ValidationSettingsJson,''$.ExactNumber.kind''),N'''')<>x.Kind
         OR (x.ScaleValue IS NOT NULL AND ISNULL(TRY_CONVERT(int,JSON_VALUE(p.ValidationSettingsJson,''$.ExactNumber.scale'')),-1)<>x.ScaleValue)
         OR ISNULL(JSON_VALUE(p.ValidationSettingsJson,''$.ExactNumber.percent''),N''false'')<>CASE WHEN x.PercentFlag=1 THEN N''true'' ELSE N''false'' END)
        THROW 51063,''Exact-number control or descriptor differs from reviewed metadata; review before changing logical types.'',1;
    SELECT N''Before'' AS Stage,c.* FROM dbo.AppColumns c JOIN @Expected e ON e.TableID=c.TableID AND e.ColumnID=c.ColumnID ORDER BY c.TableID,c.ColumnID;
    UPDATE c SET DataType=e.LogicalType, SqlDataType=e.SqlType, SqlIsNullable=e.Nullable, SqlIsIdentity=e.IdentityFlag,
       SqlIsComputed=0,SqlIsRowVersion=0,SqlScale=COALESCE(c.SqlScale,e.ScaleValue),
       SqlDefaultExpression=COALESCE(c.SqlDefaultExpression,e.DefaultExpression),
       [Precision]=COALESCE(c.[Precision],e.PrecisionValue),[Length]=COALESCE(c.[Length],e.FillLength)
    FROM dbo.AppColumns c JOIN @Expected e ON e.TableID=c.TableID AND e.ColumnID=c.ColumnID
    WHERE c.DataType<>e.LogicalType OR NULLIF(LTRIM(RTRIM(c.SqlDataType)),N'''') IS NULL OR c.SqlIsNullable IS NULL OR c.SqlIsIdentity IS NULL
       OR c.SqlIsComputed IS NULL OR c.SqlIsRowVersion IS NULL OR (c.SqlScale IS NULL AND e.ScaleValue IS NOT NULL)
       OR (c.SqlDefaultExpression IS NULL AND e.DefaultExpression IS NOT NULL) OR (c.[Precision] IS NULL AND e.PrecisionValue IS NOT NULL) OR (c.[Length] IS NULL AND e.FillLength IS NOT NULL);
    DECLARE @Updated int=@@ROWCOUNT;
    -- Reference form uses true/false/null radio options. Only fill an absent option declaration.
    IF EXISTS(SELECT 1 FROM dbo.AppColumns WHERE TableID=8370 AND ColumnID=83709 AND (ISNULL(ControlType,N'''')<>N''RAD'' OR ISNULL(IsRequired,0)=1 OR SourceKey IS NOT NULL OR ChoiceGroupId IS NOT NULL))
        THROW 51063,''ConsentStatus no longer matches the reviewed nullable radio contract.'',1;
    DECLARE @ConsentOptions nvarchar(max)=N''[{"Value":"true","LabelKey":"Yes","Label":"Yes"},{"Value":"false","LabelKey":"No","Label":"No"},{"Value":"null","LabelKey":"Unspecified","Label":"Unspecified"}]'';
    IF NOT EXISTS(SELECT 1 FROM dbo.AppColumnProperties WHERE TableID=8370 AND ColumnID=83709)
       INSERT dbo.AppColumnProperties(TableID,ColumnID,OptionsJson) VALUES(8370,83709,@ConsentOptions);
    ELSE UPDATE dbo.AppColumnProperties SET OptionsJson=@ConsentOptions WHERE TableID=8370 AND ColumnID=83709 AND OptionsJson IS NULL;
    DECLARE @OptionsUpdated int=@@ROWCOUNT;
    SELECT N''After (proposed)'' AS Stage,c.* FROM dbo.AppColumns c JOIN @Expected e ON e.TableID=c.TableID AND e.ColumnID=c.ColumnID ORDER BY c.TableID,c.ColumnID;
    SELECT c.ColumnID,c.ColumnName,c.SourceKey,c.ChoiceGroupId,p.ValidationSettingsJson AS ExistingWritePolicy
      FROM dbo.AppColumns c LEFT JOIN dbo.AppColumnProperties p ON p.TableID=c.TableID AND p.ColumnID=c.ColumnID
      WHERE c.TableID=8370 AND (c.SourceKey IS NOT NULL OR c.ChoiceGroupId IS NOT NULL) ORDER BY c.ColumnID;
    -- Intentionally report rather than change historical layouts or allocate metadata identities.
    SELECT p.PageID,p.PageKey,p.PrimaryTableID,root.LayoutID AS RootLayoutID,
       CASE WHEN EXISTS(SELECT 1 FROM dbo.AppLayoutMappings l JOIN dbo.AppTabs t ON t.TabID=l.TabID WHERE l.ParentLayoutID=root.LayoutID AND l.LayoutType=''Tab'' AND t.TabType=''Tab'' AND t.IsActive=1) THEN N''Parent tab present'' ELSE N''Review legacy hierarchy in Designer'' END AS LayoutReview
       FROM dbo.AppPages p JOIN dbo.AppLayoutMappings root ON root.PageID=p.PageID AND root.ParentLayoutID IS NULL AND root.LayoutType=''Page'' WHERE p.PrimaryTableID=8370;
    IF @Apply=1 COMMIT TRANSACTION; ELSE ROLLBACK TRANSACTION;
    SELECT DB_NAME() AS DatabaseName,@Apply AS Applied,@Updated AS ChangedColumnRows,@OptionsUpdated AS ChangedRadioOptionRows;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;', N'@Apply bit', @Apply=@Apply;
GO
