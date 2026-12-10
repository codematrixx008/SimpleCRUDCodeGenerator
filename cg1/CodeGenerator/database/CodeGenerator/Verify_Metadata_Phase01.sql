-- Read-only Phase 01 preflight. Execute in the intended user database. No DDL or DML on persistent objects.
SET NOCOUNT ON;
IF DB_ID() <= 4 THROW 51090, 'Select the intended user database.', 1;
DECLARE @Required TABLE (TableName sysname, ColumnName sysname);
INSERT @Required VALUES
    (N'dbo.AppTables', N'TableId'),
    (N'dbo.AppTables', N'TableName'),
    (N'dbo.AppTables', N'PrimaryKeyColumnId'),
    (N'dbo.AppTables', N'TableLabel'),
    (N'dbo.AppTables', N'SoftDeleteColumnName'),
    (N'dbo.AppTables', N'IsStandardGridSource'),
    (N'dbo.AppColumns', N'ColumnId'),
    (N'dbo.AppColumns', N'TableId'),
    (N'dbo.AppColumns', N'ColumnName'),
    (N'dbo.AppColumns', N'DataType'),
    (N'dbo.AppColumns', N'FieldName'),
    (N'dbo.AppColumns', N'ColumnHeader'),
    (N'dbo.AppColumns', N'LabelKey'),
    (N'dbo.AppColumns', N'ControlType'),
    (N'dbo.AppColumns', N'ValueKind'),
    (N'dbo.AppColumns', N'IsRequired'),
    (N'dbo.AppColumns', N'SqlDataType'),
    (N'dbo.AppColumns', N'SqlIsNullable'),
    (N'dbo.AppColumns', N'SqlIsIdentity'),
    (N'dbo.AppColumns', N'SqlDefaultExpression'),
    (N'dbo.AppColumns', N'SqlIsComputed'),
    (N'dbo.AppColumns', N'SqlComputedExpression'),
    (N'dbo.AppColumns', N'SqlIsRowVersion'),
    (N'dbo.AppColumns', N'SqlScale'),
    (N'dbo.AppColumns', N'Length'),
    (N'dbo.AppColumns', N'Precision'),
    (N'dbo.AppColumns', N'IsReadOnly'),
    (N'dbo.AppColumns', N'IsHidden'),
    (N'dbo.AppColumns', N'IncludedInForm'),
    (N'dbo.AppColumns', N'SourceKey'),
    (N'dbo.AppColumns', N'ChoiceGroupId'),
    (N'dbo.AppColumns', N'ChoiceValueMode'),
    (N'dbo.AppColumns', N'ActionKey'),
    (N'dbo.AppColumnProperties', N'TableId'),
    (N'dbo.AppColumnProperties', N'ColumnId'),
    (N'dbo.AppColumnProperties', N'ValueAdapterKey'),
    (N'dbo.AppColumnProperties', N'Placeholder'),
    (N'dbo.AppColumnProperties', N'PlaceholderKey'),
    (N'dbo.AppColumnProperties', N'HelpText'),
    (N'dbo.AppColumnProperties', N'HelpTextKey'),
    (N'dbo.AppColumnProperties', N'Min'),
    (N'dbo.AppColumnProperties', N'Max'),
    (N'dbo.AppColumnProperties', N'Step'),
    (N'dbo.AppColumnProperties', N'IsDisabled'),
    (N'dbo.AppColumnProperties', N'Clearable'),
    (N'dbo.AppColumnProperties', N'Searchable'),
    (N'dbo.AppColumnProperties', N'Creatable'),
    (N'dbo.AppColumnProperties', N'OptionLoadingMode'),
    (N'dbo.AppColumnProperties', N'OptionSearchMode'),
    (N'dbo.AppColumnProperties', N'OptionColumnsJson'),
    (N'dbo.AppColumnProperties', N'OptionDependsOnJson'),
    (N'dbo.AppColumnProperties', N'OptionsJson'),
    (N'dbo.AppColumnProperties', N'FormatJson'),
    (N'dbo.AppColumnProperties', N'ControlSettingsJson'),
    (N'dbo.AppColumnProperties', N'ValidationSettingsJson'),
    (N'dbo.AppChoicesGroups', N'Id'),
    (N'dbo.AppChoicesGroups', N'GroupKey'),
    (N'dbo.AppChoicesGroups', N'GroupName'),
    (N'dbo.AppChoicesGroups', N'IsActive'),
    (N'dbo.AppChoicesGroups', N'IsDeleted'),
    (N'dbo.AppGrids', N'TableId'),
    (N'dbo.AppGrids', N'ExecutionMode');
SELECT TableName, ColumnName FROM @Required WHERE COL_LENGTH(TableName, ColumnName) IS NULL;
IF EXISTS (SELECT 1 FROM @Required WHERE COL_LENGTH(TableName, ColumnName) IS NULL)
    THROW 51090, 'Metadata schema is incomplete. Review SQL execution order.', 1;
SELECT DB_NAME() AS DatabaseName, (SELECT COUNT(*) FROM dbo.AppTables) AS RegisteredTables,
    (SELECT COUNT(*) FROM dbo.AppColumns) AS RegisteredColumns,
    (SELECT COUNT(*) FROM dbo.AppColumnProperties) AS PropertyRows,
    (SELECT COUNT(*) FROM dbo.AppChoicesGroups WHERE IsDeleted=0) AS ChoiceGroups;
SELECT t.TableId,t.TableName,t.PrimaryKeyColumnId FROM dbo.AppTables t
LEFT JOIN dbo.AppColumns c ON c.TableId=t.TableId AND c.ColumnId=t.PrimaryKeyColumnId
WHERE c.ColumnId IS NULL;
IF EXISTS(SELECT 1 FROM dbo.AppTables t LEFT JOIN dbo.AppColumns c ON c.TableId=t.TableId AND c.ColumnId=t.PrimaryKeyColumnId WHERE c.ColumnId IS NULL)
    THROW 51090, 'Registered table primary key is missing.', 1;
SELECT COUNT(*) AS ColumnsWithoutSqlDataType FROM dbo.AppColumns WHERE SqlDataType IS NULL;
PRINT 'PASS: required Phase 01 metadata schema and primary-key registration present.';
