-- Scope  : Integration
-- Module : OwnerGridPresentation
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- Assign casing by stable column IDs, including on case-insensitive databases.
UPDATE dbo.AppGridColumns
SET ColumnHeader = N'Phone Type'
WHERE GridId IN (1003, 1005) AND ColumnId = 83203;

UPDATE dbo.AppGridColumns
SET ColumnHeader = N'Address Type'
WHERE GridId IN (1004, 1006) AND ColumnId = 83303;

UPDATE dbo.AppGridColumns
SET ColumnHeader = N'Complete Address'
WHERE GridId IN (1004, 1006) AND ColumnId = 83304;

-- Keep the columns and saved preferences. Only revise default visibility.
UPDATE dbo.AppGridColumns
SET IsHidden = 1
WHERE ((GridId = 1005 AND ColumnId = 83202) OR (GridId = 1006 AND ColumnId = 83302))
  AND IsHidden = 0;

COMMIT TRANSACTION;
GO
