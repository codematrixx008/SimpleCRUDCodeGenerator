-- Read-only; verify existing migration 55/56 on the development database.
IF OBJECT_ID(N'dbo.AppColumns', N'U') IS NULL OR OBJECT_ID(N'dbo.AppColumnProperties', N'U') IS NULL
    THROW 50001, 'Apply the existing column metadata migration first.', 1;
IF (SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.AppColumns')) <> 19
    OR (SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.AppColumnProperties')) <> 22
    THROW 50002, 'Unexpected column metadata schema; review migrations before saving.', 1;
GO
SELECT c.TableId, c.ColumnId, c.ColumnName, c.DataType, c.FieldName, c.ColumnHeader,
       c.LabelKey, c.ControlType, c.ValueKind, c.IsRequired, c.[Length], c.[Precision],
       c.IsReadOnly, c.IsHidden, c.IncludedInForm, c.SourceKey, c.ChoiceGroup, c.ChoiceValueMode, c.ActionKey,
       p.ValueAdapterKey, p.Placeholder, p.PlaceholderKey, p.HelpText, p.HelpTextKey,
       p.[Min], p.[Max], p.[Step], p.IsDisabled, p.Clearable, p.Searchable, p.Creatable,
       p.OptionLoadingMode, p.OptionSearchMode, p.OptionColumnsJson, p.OptionDependsOnJson,
       p.OptionsJson, p.FormatJson, p.ControlSettingsJson, p.ValidationSettingsJson
FROM dbo.AppColumns AS c
LEFT JOIN dbo.AppColumnProperties AS p ON p.TableId = c.TableId AND p.ColumnId = c.ColumnId
WHERE c.TableId IN (8320, 8350, 8370, 8380, 8400)
ORDER BY c.TableId, c.ColumnId;
