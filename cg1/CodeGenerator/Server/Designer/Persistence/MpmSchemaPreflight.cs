namespace CodeGenerator.Api.Repositories;

internal static class MpmSchemaPreflight
{
    internal const string Sql = """
        -- Read-only MPM registry schema verification. Returns zero rows on a complete reviewed installation.
        -- This checks application metadata objects only, never physical business table shape.
        WITH ExpectedColumns AS (
            SELECT * FROM (VALUES
                (N'AppCrudModules', N'CrudModuleID', 56, 4, 0),
                (N'AppCrudModules', N'TableID', 56, 4, 0),
                (N'AppCrudModules', N'ModuleKey', 231, 256, 0),
                (N'AppCrudModules', N'GeneratedSymbol', 231, 256, 0),
                (N'AppCrudModules', N'IsDefault', 104, 1, 0),
                (N'AppCrudModules', N'IsActive', 104, 1, 0),
                (N'AppCrudModules', N'ContractSettingsJson', 231, -1, 0),
                (N'AppCrudModules', N'Revision', 189, 8, 0),
                (N'AppPages', N'CrudModuleID', 56, 4, 1)
            ) v(TableName, ColumnName, TypeId, ByteLength, Nullable)
        ), ExpectedKeys AS (
            SELECT * FROM (VALUES
                (N'AppCrudModules', N'PK_AppCrudModules', 1, N'CrudModuleID', 1, 0),
                (N'AppCrudModules', N'UQ_AppCrudModules_ModuleKey', 1, N'ModuleKey', 1, 0),
                (N'AppCrudModules', N'UQ_AppCrudModules_Symbol', 1, N'GeneratedSymbol', 1, 0),
                (N'AppCrudModules', N'UQ_AppCrudModules_ModuleTable', 1, N'CrudModuleID', 2, 0),
                (N'AppCrudModules', N'UQ_AppCrudModules_ModuleTable', 2, N'TableID', 2, 0),
                (N'AppCrudModules', N'UX_AppCrudModules_DefaultTable', 1, N'TableID', 1, 1)
            ) v(TableName, IndexName, Ordinal, ColumnName, KeyCount, Filtered)
        ), ExpectedForeignKeys AS (
            SELECT * FROM (VALUES
                (N'AppCrudModules', N'FK_AppCrudModules_AppTables', N'AppTables', 1, N'TableID', N'TableID', 1),
                (N'AppPages', N'FK_AppPages_CrudModuleTable', N'AppCrudModules', 1, N'CrudModuleID', N'CrudModuleID', 2),
                (N'AppPages', N'FK_AppPages_CrudModuleTable', N'AppCrudModules', 2, N'PrimaryTableID', N'TableID', 2)
            ) v(TableName, ConstraintName, TargetName, Ordinal, ColumnName, TargetColumn, KeyCount)
        ), ExpectedChecks AS (
            SELECT * FROM (VALUES
                (N'AppCrudModules', N'CK_AppCrudModules_PositiveIds', N'crudmoduleid>0andtableid>0'),
                (N'AppCrudModules', N'CK_AppCrudModules_ContractJson', N'isjsoncontractsettingsjson=1'),
                (N'AppPages', N'CK_AppPages_ModuleTable', N'crudmoduleidisnullorprimarytableidisnotnull')
            ) v(TableName, ConstraintName, ExpectedDefinition)
        )
        SELECT CONCAT(e.TableName, N'.', e.ColumnName) AS MissingCapability FROM ExpectedColumns e
        WHERE NOT EXISTS (SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(N'dbo.'+e.TableName, N'U')
            AND c.name=e.ColumnName AND c.system_type_id=e.TypeId AND c.max_length=e.ByteLength AND c.is_nullable=e.Nullable
            AND c.is_computed=0 AND c.is_identity=0
            AND (e.ColumnName NOT IN (N'ModuleKey',N'GeneratedSymbol') OR c.collation_name=N'Latin1_General_100_CI_AS'))
        UNION ALL
        SELECT CONCAT(e.IndexName, N':', e.ColumnName) FROM ExpectedKeys e
        WHERE NOT EXISTS (SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
            WHERE i.object_id=OBJECT_ID(N'dbo.'+e.TableName, N'U') AND i.name=e.IndexName AND i.is_unique=1 AND i.is_disabled=0 AND i.is_hypothetical=0
              AND ic.key_ordinal=e.Ordinal AND COL_NAME(ic.object_id,ic.column_id)=e.ColumnName AND i.has_filter=e.Filtered
              AND (SELECT COUNT(*) FROM sys.index_columns k WHERE k.object_id=i.object_id AND k.index_id=i.index_id AND k.key_ordinal>0)=e.KeyCount
              AND (e.IndexName<>N'PK_AppCrudModules' OR i.is_primary_key=1)
              AND (e.Filtered=0 OR LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(i.filter_definition,N'[',N''),N']',N''),N'(',N''),N')',N''),N' ',N''))=N'isdefault=1andisactive=1'))
        UNION ALL
        SELECT CONCAT(e.ConstraintName, N':', e.ColumnName) FROM ExpectedForeignKeys e
        WHERE NOT EXISTS (SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
            WHERE f.parent_object_id=OBJECT_ID(N'dbo.'+e.TableName,N'U') AND f.referenced_object_id=OBJECT_ID(N'dbo.'+e.TargetName,N'U')
              AND f.name=e.ConstraintName AND f.is_disabled=0 AND f.is_not_trusted=0 AND f.delete_referential_action=0 AND f.update_referential_action=0
              AND fc.constraint_column_id=e.Ordinal AND COL_NAME(fc.parent_object_id,fc.parent_column_id)=e.ColumnName
              AND COL_NAME(fc.referenced_object_id,fc.referenced_column_id)=e.TargetColumn
              AND (SELECT COUNT(*) FROM sys.foreign_key_columns k WHERE k.constraint_object_id=f.object_id)=e.KeyCount)
        UNION ALL
        SELECT e.ConstraintName FROM ExpectedChecks e
        WHERE NOT EXISTS (SELECT 1 FROM sys.check_constraints c WHERE c.parent_object_id=OBJECT_ID(N'dbo.'+e.TableName,N'U')
            AND c.name=e.ConstraintName AND c.is_disabled=0 AND c.is_not_trusted=0
            AND LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(c.definition,N'[',N''),N']',N''),N'(',N''),N')',N''),N' ',N''))=e.ExpectedDefinition)
        UNION ALL
        SELECT N'IX_AppPages_CrudModuleID' WHERE NOT EXISTS (SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON i.object_id=ic.object_id AND i.index_id=ic.index_id
            WHERE i.object_id=OBJECT_ID(N'dbo.AppPages',N'U') AND i.name=N'IX_AppPages_CrudModuleID' AND i.is_disabled=0 AND ic.key_ordinal=1 AND COL_NAME(ic.object_id,ic.column_id)=N'CrudModuleID');
        """;
}
