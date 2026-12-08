/* Phase 07 deployment verification. Read-only; no metadata changes. */
SET NOCOUNT ON;

/* 01. Confirm that the required metadata objects exist. */
SELECT Required.TableName,
       CASE WHEN OBJECT_ID(N'dbo.' + Required.TableName, N'U') IS NOT NULL
            THEN 'Present' ELSE 'Missing' END AS ObjectStatus
FROM (VALUES
    (N'AppTables'), (N'AppColumns'), (N'AppColumnProperties'),
    (N'AppPages'), (N'AppTabs'), (N'AppSections'), (N'AppLayoutMappings'),
    (N'AppLayoutProperties'), (N'AppGrids'), (N'AppGridColumns'),
    (N'AppGridSources'), (N'ToolbarActions')
) AS Required (TableName);

/* 02. Confirm the approved layout constraint extension. */
SELECT name, is_disabled, is_not_trusted, definition
FROM sys.check_constraints
WHERE parent_object_id IN
(
    OBJECT_ID(N'dbo.AppLayoutMappings'),
    OBJECT_ID(N'dbo.AppLayoutProperties')
);

/* 03. Identify legacy pages with List/Detail directly below the page root. */
IF OBJECT_ID(N'dbo.AppLayoutMappings', N'U') IS NOT NULL
    AND OBJECT_ID(N'dbo.AppPages', N'U') IS NOT NULL
    AND OBJECT_ID(N'dbo.AppTabs', N'U') IS NOT NULL
BEGIN
    SELECT p.PageID, p.PageName, child.LayoutID, t.TabID, t.TabName, t.TabType
    FROM dbo.AppLayoutMappings AS root
    INNER JOIN dbo.AppPages AS p ON p.PageID = root.PageID
    INNER JOIN dbo.AppLayoutMappings AS child ON child.ParentLayoutID = root.LayoutID
    INNER JOIN dbo.AppTabs AS t ON t.TabID = child.TabID
    WHERE root.LayoutType = 'Page' AND t.TabType IN ('List', 'Detail')
    ORDER BY p.PageID, child.PositionIndex;
END;
GO
