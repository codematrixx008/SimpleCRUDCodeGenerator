-- Scope  : Base
-- Module : USP_AppColumnMetadata_Get
-- Final definition from source 57.
CREATE OR ALTER PROCEDURE dbo.USP_AppColumnMetadata_Get
 @TableId int=NULL
AS
BEGIN
 SET NOCOUNT ON;
 IF @TableId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.AppTables WHERE TableId=@TableId)
  THROW 51057,'Unknown metadata TableId.',1;
 -- A single scalar JSON string; JSON-valued configuration remains string-valued in the wire contract.
 SELECT (SELECT 1 AS [version],JSON_QUERY((SELECT
  JSON_QUERY((SELECT m.TableId,m.ColumnId,m.ColumnName,m.DataType,m.FieldName,m.ColumnHeader,m.LabelKey,m.ControlType,m.ValueKind,
    m.IsRequired,m.[Length],m.[Precision],m.IsReadOnly,m.IsHidden,m.IncludedInForm,m.SourceKey,m.ChoiceGroupId,m.ChoiceValueMode,m.ActionKey
    FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)) AS [core],
  JSON_QUERY(CASE WHEN m.HasExtension=1 THEN (SELECT m.TableId,m.ColumnId,m.ValueAdapterKey,m.Placeholder,m.PlaceholderKey,m.HelpText,m.HelpTextKey,m.[Min],m.[Max],m.[Step],
    m.IsDisabled,m.Clearable,m.Searchable,m.Creatable,m.OptionLoadingMode,m.OptionSearchMode,m.OptionColumnsJson,m.OptionDependsOnJson,m.OptionsJson,m.FormatJson,m.ControlSettingsJson,m.ValidationSettingsJson
    FOR JSON PATH,WITHOUT_ARRAY_WRAPPER) END) AS [extension],
  JSON_QUERY((SELECT m.TableName,m.TableLabel,m.PrimaryKeyColumnId,m.PhysicalObjectType,m.SqlType,m.SqlMaxLengthBytes,m.SqlPrecision,m.SqlScale,m.SqlIsNullable,m.SqlIsIdentity,m.SqlIsComputed,m.SqlDefaultDefinition FOR JSON PATH,WITHOUT_ARRAY_WRAPPER)) AS [physical]
  FROM dbo.vw_AppColumnMetadata m WHERE @TableId IS NULL OR m.TableId=@TableId ORDER BY m.TableId,m.ColumnId FOR JSON PATH)) AS [rows]
 FOR JSON PATH,WITHOUT_ARRAY_WRAPPER) AS MetadataJson;
END;
GO
