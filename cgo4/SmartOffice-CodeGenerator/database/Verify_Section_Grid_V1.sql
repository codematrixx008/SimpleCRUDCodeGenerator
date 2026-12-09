-- Read-only diagnostic; execute against the configured development DB after migration 59 and Final Save.
SELECT p.PageName AS HostDesign, l.LayoutID, s.SectionTitle, s.GridID, g.TableID AS GridTableID,
       TRY_CONVERT(int, JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ParentColumnID')) AS ParentColumnID,
       TRY_CONVERT(int, JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.RelatedColumnID')) AS RelatedColumnID,
       child.PageID AS AddEditPageID, child.PageName AS AddEditDesign, r.LayoutType AS AddEditRootType
FROM dbo.AppLayoutProperties lp
JOIN dbo.AppLayoutMappings l ON l.LayoutID=lp.LayoutID
JOIN dbo.AppSections s ON s.SectionID=l.SectionID
JOIN dbo.AppGrids g ON g.GridID=s.GridID
LEFT JOIN dbo.AppPages child ON child.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.AddEditDesignPageID'))
LEFT JOIN dbo.AppLayoutMappings r ON r.PageID=child.PageID AND r.ParentLayoutID IS NULL
OUTER APPLY (SELECT TOP (1) a.PageID FROM dbo.AppLayoutMappings a WHERE a.LayoutID=l.ParentLayoutID) parentNode
LEFT JOIN dbo.AppPages p ON p.PageID=parentNode.PageID
WHERE JSON_QUERY(lp.LayoutSettingsJson,'$.RelatedGrid') IS NOT NULL;
-- HostDesign can be NULL for nested section placements; walk ParentLayoutID to the root for that case.
SELECT g.GridID,g.TableID,c.ColumnID,c.ColumnOrder FROM dbo.AppGrids g JOIN dbo.AppGridColumns c ON c.GridID=g.GridID WHERE g.TableID=8320 ORDER BY g.GridID,c.ColumnOrder;
