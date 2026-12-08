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
