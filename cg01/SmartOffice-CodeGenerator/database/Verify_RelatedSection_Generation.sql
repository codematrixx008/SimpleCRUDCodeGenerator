-- Read-only diagnostic for the reviewed Employee related-section generation.
-- Walk every bound section to its actual root (not merely its immediate tab).
;WITH Ancestors AS (
    SELECT l.LayoutID AS SectionLayoutID, l.LayoutID, l.ParentLayoutID, l.PageID, 0 AS Depth
    FROM dbo.AppLayoutMappings l
    JOIN dbo.AppLayoutProperties lp ON lp.LayoutID=l.LayoutID
    WHERE l.LayoutType='Section' AND JSON_QUERY(lp.LayoutSettingsJson,'$.RelatedGrid') IS NOT NULL
    UNION ALL
    SELECT a.SectionLayoutID, p.LayoutID, p.ParentLayoutID, p.PageID, a.Depth+1
    FROM Ancestors a JOIN dbo.AppLayoutMappings p ON p.LayoutID=a.ParentLayoutID
    WHERE a.Depth<32
)
SELECT host.PageID AS ParentPageID, host.PageName, l.LayoutID, s.SectionID, s.SectionTitle,
       g.GridID,g.TableID,
       TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ParentColumnID')) AS ParentColumnID,
       TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.RelatedColumnID')) AS RelatedColumnID,
       COALESCE(JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.EditorMode'),'popup') AS EditorMode,
       JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.OwnerTypeBinding.EntityTypeCode') AS EntityTypeCode,
       TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.OwnerTypeBinding.RelatedColumnID')) AS EntityTypeColumnID,
       editor.PageID AS AddEditDesignPageID,editor.PageName AS AddEditDesignName, root.LayoutID AS AddEditRootLayoutID,
       CASE WHEN g.GridID=1005 AND g.TableID=8320 AND JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.RelatedColumnID')='83202' THEN 'Reviewed Phone'
            WHEN g.GridID=1006 AND g.TableID=8330 AND JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.RelatedColumnID')='83302'
                 AND JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.OwnerTypeBinding.RelatedColumnID')='83402'
                 AND JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.OwnerTypeBinding.EntityTypeCode')='EMP' THEN 'Reviewed Address'
            ELSE 'Review required' END AS RuntimeGridContract
FROM Ancestors a
JOIN dbo.AppPages host ON host.PageID=a.PageID
JOIN dbo.AppLayoutMappings l ON l.LayoutID=a.SectionLayoutID
JOIN dbo.AppLayoutProperties lp ON lp.LayoutID=l.LayoutID
JOIN dbo.AppSections s ON s.SectionID=l.SectionID
JOIN dbo.AppGrids g ON g.GridID=s.GridID
LEFT JOIN dbo.AppPages editor ON editor.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.AddEditDesignPageID'))
LEFT JOIN dbo.AppLayoutMappings root ON root.PageID=editor.PageID AND root.ParentLayoutID IS NULL
WHERE a.ParentLayoutID IS NULL AND host.PrimaryTableID=8370
ORDER BY host.PageID,l.LayoutID OPTION(MAXRECURSION 32);
