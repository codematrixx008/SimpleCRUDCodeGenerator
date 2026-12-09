-- Read-only prerequisite and inspection queries. Run against the development database.
IF OBJECT_ID(N'dbo.AppTables', N'U') IS NULL
    OR OBJECT_ID(N'dbo.AppColumns', N'U') IS NULL
    OR OBJECT_ID(N'dbo.AppColumnProperties', N'U') IS NULL
    OR COL_LENGTH(N'dbo.AppColumnProperties', N'ValidationSettingsJson') IS NULL
    OR COL_LENGTH(N'dbo.AppColumns', N'IsRequired') IS NULL
    OR COL_LENGTH(N'dbo.AppColumns', N'Length') IS NULL
BEGIN
    THROW 50001, 'Apply the existing AppColumn metadata migration (55) to your development database first.', 1;
END;
GO
SELECT t.TableName, c.TableId, c.ColumnId, c.ColumnName, c.DataType, c.ValueKind,
       c.IsRequired, c.[Length], p.ValidationSettingsJson
FROM dbo.AppColumns AS c
INNER JOIN dbo.AppTables AS t ON t.TableId = c.TableId
LEFT JOIN dbo.AppColumnProperties AS p ON p.TableId = c.TableId AND p.ColumnId = c.ColumnId
WHERE t.TableName IN (N'Country', N'Department', N'AppChoices')
ORDER BY c.TableId, c.ColumnId;
