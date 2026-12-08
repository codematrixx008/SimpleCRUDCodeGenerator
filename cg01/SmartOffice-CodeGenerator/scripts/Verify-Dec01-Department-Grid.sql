-- Read-only acceptance for the existing Dec01 Department standard grid.
-- Run only against the isolated development database; no changes are made.
SET NOCOUNT ON;
IF DB_ID() <= 4 THROW 51000, N'Select a development user database.', 1;
IF NOT EXISTS (
    SELECT 1 FROM dbo.AppGrids g JOIN dbo.AppTables t ON t.TableId = g.TableId
    WHERE g.GridId = 1011 AND g.TableId = 8380 AND g.RowIdColumnId = 83801
      AND g.OpenTabId = 1102 AND g.SchemaVersion > 0 AND g.ExecutionMode = 'Standard'
      AND g.ExecutionRouteKey IS NULL AND t.IsStandardGridSource = 1 AND t.PrimaryKeyColumnId = 83801
) THROW 51001, N'Department standard grid contract differs.', 1;
IF (SELECT COUNT(*) FROM dbo.AppGridSources WHERE GridId = 1011) <> 1
   OR NOT EXISTS (SELECT 1 FROM dbo.AppGridSources WHERE GridId = 1011 AND SourceId = 1011
      AND TableId = 8380 AND ParentSourceId IS NULL AND RelationId IS NULL)
    THROW 51002, N'Department grid source differs.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.AppGridColumns WHERE GridId = 1011 AND ColumnId = 83801)
   OR EXISTS (SELECT 1 FROM dbo.AppGridColumns gc LEFT JOIN dbo.AppColumns c ON c.ColumnId = gc.ColumnId
      WHERE gc.GridId = 1011 AND (c.TableId IS NULL OR c.TableId <> 8380 OR gc.ColumnOrder < 0))
   OR EXISTS (SELECT ColumnOrder FROM dbo.AppGridColumns WHERE GridId = 1011 GROUP BY ColumnOrder HAVING COUNT(*) > 1)
    THROW 51003, N'Department grid column identities/order invalid.', 1;
SELECT * FROM dbo.AppGrids WHERE GridId = 1011;
SELECT * FROM dbo.AppGridSources WHERE GridId = 1011;
SELECT * FROM dbo.AppGridColumns WHERE GridId = 1011 ORDER BY ColumnOrder, ColumnId;
-- Presentation may legitimately differ from the six-column reference seed after a Designer save.
-- Filter, sort, paging and export still require native API/browser verification.
