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
