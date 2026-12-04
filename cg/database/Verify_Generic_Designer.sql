-- Read-only diagnostic. Execute against the same database as Code Generator API.
SET NOCOUNT ON;
SELECT DB_NAME() AS CurrentDatabase;
SELECT name, is_disabled, is_not_trusted, definition
FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID(N'dbo.AppLayoutMappings');
SELECT p.PageID, p.PageName, p.PrimaryTableID, p.ShowInMenu,
       l.LayoutID AS RootLayoutID, l.LayoutType, lp.LayoutSettingsJson
FROM dbo.AppPages p
LEFT JOIN dbo.AppLayoutMappings l ON l.PageID = p.PageID AND l.ParentLayoutID IS NULL
LEFT JOIN dbo.AppLayoutProperties lp ON lp.LayoutID = l.LayoutID
WHERE p.PrimaryTableID IN (8380, 8330)
ORDER BY p.PrimaryTableID, p.PageID;
;WITH LayoutTree AS (
    SELECT l.LayoutID, l.ParentLayoutID, l.LayoutType, l.PageID AS DesignID,
           l.SectionID, l.ColumnID, l.RowNo, l.ColumnNo, l.RowSpan, l.ColSpan
    FROM dbo.AppLayoutMappings l
    INNER JOIN dbo.AppPages p ON p.PageID = l.PageID
    WHERE l.ParentLayoutID IS NULL AND p.PrimaryTableID IN (8380, 8330)
    UNION ALL
    SELECT c.LayoutID, c.ParentLayoutID, c.LayoutType, p.DesignID,
           c.SectionID, c.ColumnID, c.RowNo, c.ColumnNo, c.RowSpan, c.ColSpan
    FROM dbo.AppLayoutMappings c INNER JOIN LayoutTree p ON c.ParentLayoutID = p.LayoutID
)
SELECT t.DesignID, t.LayoutID, t.ParentLayoutID, t.LayoutType, t.ColumnID,
       ac.TableID AS ColumnTableID, s.SectionTitle, t.RowNo, t.ColumnNo, t.RowSpan, t.ColSpan
FROM LayoutTree t
LEFT JOIN dbo.AppColumns ac ON ac.ColumnID = t.ColumnID
LEFT JOIN dbo.AppLayoutMappings parent ON parent.LayoutID = t.ParentLayoutID
LEFT JOIN dbo.AppSections s ON s.SectionID = COALESCE(t.SectionID, parent.SectionID)
ORDER BY t.DesignID, t.ParentLayoutID, t.RowNo, t.ColumnNo
OPTION (MAXRECURSION 100);
