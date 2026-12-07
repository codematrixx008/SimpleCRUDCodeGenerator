-- Read-only verification. Execute in the existing application database.
SELECT TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName
FROM dbo.AppTables
WHERE TableId IN (8400, 8380);

SELECT ColumnId, TableId, ColumnName, DataType, FieldName, ColumnHeader,
       LabelKey, ControlType, ValueKind, IsRequired, [Length], [Precision],
       IsReadOnly, IsHidden, IncludedInForm, SourceKey, ChoiceGroupId,
       ChoiceValueMode, ActionKey, SqlDataType, SqlIsNullable, SqlIsIdentity,
       SqlIsComputed, SqlIsRowVersion, SqlScale, SqlDefaultExpression
FROM dbo.AppColumns
WHERE TableId IN (8400, 8380)
ORDER BY TableId, ColumnId;
