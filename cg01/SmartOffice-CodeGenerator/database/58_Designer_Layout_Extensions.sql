/* ============================================================================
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
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = N'Exclusive',
        @LockOwner = N'Transaction',
        @LockTimeout = 10000;

    IF @LockResult < 0
    BEGIN
        THROW 51000, 'Could not acquire the application metadata lock.', 1;
    END;

    IF OBJECT_ID(N'dbo.AppLayoutMappings', N'U') IS NULL
        OR OBJECT_ID(N'dbo.AppColumns', N'U') IS NULL
    BEGIN
        THROW 51001, 'Apply the application hierarchy migrations before the Designer extensions.', 1;
    END;

    /* 02. Store Designer-only settings by placement, not by column identity. */
    IF OBJECT_ID(N'dbo.AppLayoutProperties', N'U') IS NULL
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
                    AND LEFT(LTRIM(LayoutSettingsJson), 1) = N'{'
                )
        );
    END;

    /* 03. Extend the existing identity check, without weakening bound controls. */
    IF NOT EXISTS
    (
        SELECT 1
        FROM sys.check_constraints
        WHERE parent_object_id = OBJECT_ID(N'dbo.AppLayoutMappings')
            AND name = N'CK_AppLayoutMappings_Identity'
    )
    BEGIN
        THROW 51002, 'The expected AppLayoutMappings identity constraint is missing.', 1;
    END;

    ALTER TABLE dbo.AppLayoutMappings
        DROP CONSTRAINT CK_AppLayoutMappings_Identity;

    ALTER TABLE dbo.AppLayoutMappings WITH CHECK
        ADD CONSTRAINT CK_AppLayoutMappings_Identity CHECK
        (
            (
                LayoutType = 'Page'
                AND PageID IS NOT NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NULL
            )
            OR
            (
                LayoutType = 'Tab'
                AND PageID IS NULL
                AND TabID IS NOT NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = 'Row'
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = 'Section'
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NOT NULL
                AND ColumnID IS NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = 'Control'
                AND PageID IS NULL
                AND TabID IS NULL
                AND SectionID IS NULL
                AND ColumnID IS NOT NULL
                AND ParentLayoutID IS NOT NULL
            )
            OR
            (
                LayoutType = 'CustomControl'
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
END CATCH;
GO
