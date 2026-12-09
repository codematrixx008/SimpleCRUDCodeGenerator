/* Read-only preflight. Execute on isolated test database. Missing objects mean
   the target schema is not ready; do not run fresh setup on existing data. */
SET NOCOUNT ON;
IF DB_ID() <= 4 THROW 51061, 'Select an isolated user database.', 1;
SELECT DB_NAME() AS DatabaseName, compatibility_level AS CompatibilityLevel
FROM sys.databases WHERE database_id=DB_ID();
IF OBJECT_ID(N'dbo.AppLayoutMappings', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AppLayoutProperties', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AppColumnProperties', N'U') IS NULL
 OR OBJECT_ID(N'dbo.UserRoles', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AppNotifications', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AppNotificationPolicyVersions', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AppNotificationOutbox', N'U') IS NULL
 THROW 51061, 'Target schema or Designer extensions missing. Review physical upgrade prerequisites.', 1;
SELECT TableId, ColumnId, ControlSettingsJson FROM dbo.AppColumnProperties
WHERE ColumnId IN (83602,83603,83605,84402,84302,84303,83506,83502,83503,83505,86103,86104)
ORDER BY TableId, ColumnId;
SELECT GridId, TableId FROM dbo.AppGrids WHERE GridId IN (1005,1006,1011,1013,1033,1034,1035,1036,1037,1038,1039,1040,1041) ORDER BY GridId;
SELECT LayoutType, COUNT_BIG(*) AS PlacementCount FROM dbo.AppLayoutMappings GROUP BY LayoutType;
SELECT COUNT_BIG(*) AS PlacementSettingsCount FROM dbo.AppLayoutProperties;
GO
