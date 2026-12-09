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
