-- Scope  : Base
-- Module : vw_AppColumnMetadata
-- Final definition from source 57.
CREATE OR ALTER VIEW dbo.vw_AppColumnMetadata
AS
SELECT c.TableId,c.ColumnId,c.ColumnName,c.DataType,c.FieldName,c.ColumnHeader,c.LabelKey,c.ControlType,c.ValueKind,
 c.IsRequired,c.[Length],c.[Precision],c.IsReadOnly,c.IsHidden,c.IncludedInForm,c.SourceKey,c.ChoiceGroupId,c.ChoiceValueMode,c.ActionKey,
 p.ValueAdapterKey,p.Placeholder,p.PlaceholderKey,p.HelpText,p.HelpTextKey,p.[Min],p.[Max],p.[Step],p.IsDisabled,p.Clearable,p.Searchable,p.Creatable,
 p.OptionLoadingMode,p.OptionSearchMode,p.OptionColumnsJson,p.OptionDependsOnJson,p.OptionsJson,p.FormatJson,p.ControlSettingsJson,p.ValidationSettingsJson,
 CAST(CASE WHEN p.ColumnId IS NULL THEN 0 ELSE 1 END AS bit) AS HasExtension,
 t.TableName,t.TableLabel,t.PrimaryKeyColumnId,
 o.type AS PhysicalObjectType, TYPE_NAME(sc.user_type_id) AS SqlType, sc.max_length AS SqlMaxLengthBytes,
 sc.[precision] AS SqlPrecision, sc.scale AS SqlScale, sc.is_nullable AS SqlIsNullable, sc.is_identity AS SqlIsIdentity, sc.is_computed AS SqlIsComputed,
 dc.definition AS SqlDefaultDefinition
FROM dbo.AppColumns c JOIN dbo.AppTables t ON t.TableId=c.TableId
LEFT JOIN dbo.AppColumnProperties p ON p.TableId=c.TableId AND p.ColumnId=c.ColumnId
LEFT JOIN sys.objects o ON o.schema_id=SCHEMA_ID(N'dbo') AND o.name=t.TableName AND o.type IN('U','V')
LEFT JOIN sys.columns sc ON sc.object_id=o.object_id AND sc.name=c.ColumnName
LEFT JOIN sys.default_constraints dc ON dc.object_id=sc.default_object_id;
GO
