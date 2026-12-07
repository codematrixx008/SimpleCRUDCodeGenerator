using System.Data;
using System.Text.Json;
using CodeGenerator.Api.Data;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Services;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

public sealed class MetadataWriteRepository(DbConnectionFactory factory)
{
    private const string TableFields = "TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName, IsStandardGridSource";
    private const string ColumnFields = "ColumnId, TableId, ColumnName, DataType, FieldName, ColumnHeader, LabelKey, ControlType, ValueKind, IsRequired, [Length], [Precision], IsReadOnly, IsHidden, IncludedInForm, SourceKey, ChoiceGroupId, ChoiceValueMode, ActionKey, SqlDataType, SqlIsNullable, SqlIsIdentity, SqlDefaultExpression, SqlIsComputed, SqlComputedExpression, SqlIsRowVersion, SqlScale";
    private const string InsertColumn = """
        INSERT dbo.AppColumns (ColumnId, TableId, ColumnName, DataType, FieldName, ColumnHeader,
            LabelKey, ControlType, ValueKind, IsRequired, [Length], [Precision], IsReadOnly,
            IsHidden, IncludedInForm, SourceKey, ChoiceGroupId, ChoiceValueMode, ActionKey,
            SqlDataType, SqlIsNullable, SqlIsIdentity, SqlDefaultExpression, SqlIsComputed, SqlComputedExpression, SqlIsRowVersion, SqlScale)
        VALUES (@ColumnId, @TableId, @ColumnName, @DataType, @FieldName, @ColumnHeader,
            @LabelKey, @ControlType, @ValueKind, @IsRequired, @Length, @Precision, @IsReadOnly,
            @IsHidden, @IncludedInForm, @SourceKey, @ChoiceGroupId, @ChoiceValueMode, @ActionKey,
            @SqlDataType, @SqlIsNullable, @SqlIsIdentity, @SqlDefaultExpression, @SqlIsComputed, @SqlComputedExpression, @SqlIsRowVersion, @SqlScale);
        """;

    private static bool Same<T>(T left, T right) =>
        JsonSerializer.Serialize(left) == JsonSerializer.Serialize(right);

    private async Task<T> ExecuteAsync<T>(Func<SqlConnection, SqlTransaction, Task<T>> action, CancellationToken ct)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(ct);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await MetadataTransactionLock.AcquireAsync(connection, transaction, ct);
        var result = await action(connection, transaction);
        await transaction.CommitAsync(ct);
        return result;
    }

    private static CommandDefinition Command(string sql, object args, SqlTransaction tx, CancellationToken ct) =>
        new(sql, args, tx, cancellationToken: ct);

    private static async Task CheckPhysicalColumn(SqlConnection db, SqlTransaction tx, string table, string column, CancellationToken ct)
    {
        var exists = await db.ExecuteScalarAsync<int>(Command("""
            SELECT COUNT(*) FROM sys.objects o JOIN sys.schemas s ON s.schema_id=o.schema_id
            JOIN sys.columns c ON c.object_id=o.object_id
            WHERE s.name=N'dbo' AND o.type IN ('U','V') AND o.name=@Table AND c.name=@Column;
            """, new { Table = table, Column = column }, tx, ct));
        if (exists != 1) throw new MetadataValidationException("The physical database column does not exist.");
    }

    private static async Task ValidateStandardSourceAsync(SqlConnection db, SqlTransaction tx, AppTable table, AppColumn key, CancellationToken ct)
    {
        if (!table.IsStandardGridSource) return;
        if (key.DataType != "integer" || await db.ExecuteScalarAsync<int>(Command(
            StandardGridSourcePolicy.PhysicalEligibilitySql,
            new { table.TableName, KeyName = key.ColumnName, table.SoftDeleteColumnName }, tx, ct)) != 1)
            throw new MetadataValidationException("The physical table is not eligible for Standard grid execution.");
    }

    private static void Text(string? value, int max, bool required = false)
    {
        if ((required && string.IsNullOrWhiteSpace(value)) || value?.Length > max)
            throw new MetadataValidationException("A required value is missing or exceeds its maximum length.");
    }

    private static void ValidateTable(AppTable value)
    {
        if (value.TableId <= 0 || value.PrimaryKeyColumnId <= 0)
            throw new MetadataValidationException("Table and primary key IDs must be positive integers.");
        Text(value.TableName, 128, true);
        Text(value.TableLabel, 100, true);
        Text(value.SoftDeleteColumnName, 128);
    }

    private static void ValidateColumn(AppColumn value)
    {
        if (value.ColumnId <= 0 || value.TableId <= 0 || value.Length < 0 || value.Precision < 0)
            throw new MetadataValidationException("IDs must be positive; length and precision cannot be negative.");
        Text(value.ColumnName, 128, true);
        Text(value.DataType, 32, true);
        if (value.DataType is not ("text" or "integer" or "decimal" or "float" or "boolean" or "date" or "time" or "datetime"))
            throw new MetadataValidationException("Unsupported logical data type.");
        Text(value.FieldName, 128);
        Text(value.ColumnHeader, 150);
        Text(value.LabelKey, 128);
        Text(value.ValueKind, 30);
        Text(value.SourceKey, 80);
        if (value.ChoiceGroupId is <= 0) throw new MetadataValidationException("Choice group identity must be a positive SQL INT.");
        Text(value.ActionKey, 100);
        if (value.ControlType is not null && value.ControlType.Length != 3)
            throw new MetadataValidationException("Invalid control type.");
        if (value.SourceKey is not null && value.ChoiceGroupId is not null ||
            (value.ChoiceGroupId is null) != (value.ChoiceValueMode is null) ||
            (value.ChoiceGroupId is not null && (value.ChoiceValueMode is not ("id" or "name" or "code") ||
                value.ControlType is not (null or "DRP" or "CMB"))))
            throw new MetadataValidationException("Invalid option source configuration.");
    }

    public Task<AppTable> RegisterTableAsync(RegisterTableRequest request, CancellationToken ct) =>
        ExecuteAsync(async (db, tx) =>
        {
            var value = request.Table;
            var pk = request.PrimaryColumn;
            ValidateTable(value);
            ValidateColumn(pk);
            SqlColumnMetadataRules.Validate(pk, true);
            if (pk.ValidationSettingsJson is not null || pk.ValueAdapterKey is not null || pk.Placeholder is not null ||
                pk.PlaceholderKey is not null || pk.HelpText is not null || pk.HelpTextKey is not null ||
                pk.Min is not null || pk.Max is not null || pk.Step is not null || pk.IsDisabled is not null ||
                pk.Clearable is not null || pk.Searchable is not null || pk.Creatable is not null ||
                pk.OptionLoadingMode is not null || pk.OptionSearchMode is not null || pk.OptionColumnsJson is not null ||
                pk.OptionDependsOnJson is not null || pk.OptionsJson is not null || pk.FormatJson is not null || pk.ControlSettingsJson is not null)
                throw new MetadataValidationException("Register the primary key before configuring extended column properties.");
            if (pk.TableId != value.TableId || pk.ColumnId != value.PrimaryKeyColumnId)
                throw new MetadataValidationException("Primary column must belong to the new table.");
            await CheckPhysicalColumn(db, tx, value.TableName, pk.ColumnName, ct);
            // Only a real single-column SQL primary key may be registered as the table key.
            var keyCount = await db.ExecuteScalarAsync<int>(Command("""
                SELECT COUNT(*) FROM sys.indexes i JOIN sys.index_columns ic
                    ON ic.object_id=i.object_id AND ic.index_id=i.index_id
                JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
                WHERE i.object_id=OBJECT_ID(N'dbo.'+QUOTENAME(@Table)) AND i.is_primary_key=1
                  AND ic.key_ordinal=1 AND c.name=@Column AND NOT EXISTS (
                    SELECT 1 FROM sys.index_columns x WHERE x.object_id=i.object_id AND x.index_id=i.index_id AND x.key_ordinal>1);
                """, new { Table = value.TableName, Column = pk.ColumnName }, tx, ct));
            if (keyCount != 1) throw new MetadataValidationException("Select an existing single-column primary key.");
            if (!string.IsNullOrEmpty(value.SoftDeleteColumnName))
                await CheckPhysicalColumn(db, tx, value.TableName, value.SoftDeleteColumnName, ct);
            await ValidateStandardSourceAsync(db, tx, value, pk, ct);
            await db.ExecuteAsync(Command("""
                INSERT dbo.AppTables (TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName,IsStandardGridSource)
                VALUES (@TableId,@TableName,@PrimaryKeyColumnId,@TableLabel,@SoftDeleteColumnName,@IsStandardGridSource);
                """, value, tx, ct));
            await db.ExecuteAsync(Command(InsertColumn, pk, tx, ct));
            return value;
        }, ct);

    public Task<AppTable> UpdateTableAsync(int id, MetadataChange<AppTable> change, CancellationToken ct) =>
        ExecuteAsync(async (db, tx) =>
        {
            var value = change.Value;
            ValidateTable(value);
            var current = await db.QuerySingleOrDefaultAsync<AppTable>(Command(
                $"SELECT {TableFields} FROM dbo.AppTables WITH (UPDLOCK,HOLDLOCK) WHERE TableId=@Id;", new { Id = id }, tx, ct));
            if (current is null || change.Original is null || !Same(current, change.Original))
                throw new MetadataConflictException();
            if (value.TableId != id || value.TableName != current.TableName || value.PrimaryKeyColumnId != current.PrimaryKeyColumnId)
                throw new MetadataValidationException("Existing table identity and primary key cannot be changed.");
            if (!string.IsNullOrEmpty(value.SoftDeleteColumnName))
                await CheckPhysicalColumn(db, tx, value.TableName, value.SoftDeleteColumnName, ct);
            if (value.IsStandardGridSource)
            {
                var key = await db.QuerySingleAsync<AppColumn>(Command(
                    "SELECT ColumnName, DataType FROM dbo.AppColumns WHERE TableID=@TableId AND ColumnID=@PrimaryKeyColumnId;", value, tx, ct));
                await ValidateStandardSourceAsync(db, tx, value, key, ct);
            }
            else if (current.IsStandardGridSource && await db.ExecuteScalarAsync<int>(Command(
                "SELECT COUNT(*) FROM dbo.AppGrids WHERE TableID=@TableId AND ExecutionMode='Standard';", value, tx, ct)) > 0)
                throw new MetadataValidationException("A table used by a Standard grid cannot be deauthorized while that grid exists.");
            await db.ExecuteAsync(Command("""
                UPDATE dbo.AppTables SET TableLabel=@TableLabel, SoftDeleteColumnName=@SoftDeleteColumnName, IsStandardGridSource=@IsStandardGridSource
                WHERE TableId=@TableId;
                """, value, tx, ct));
            return value;
        }, ct);

    public Task<IReadOnlyList<AppColumn>> SaveColumnsAsync(int tableId, IReadOnlyList<MetadataChange<AppColumn>> changes, CancellationToken ct) =>
        ExecuteAsync<IReadOnlyList<AppColumn>>(async (db, tx) =>
        {
            if (changes.Count == 0 || changes.Count > 1000 || changes.Select(c => c.Value.ColumnId).Distinct().Count() != changes.Count)
                throw new MetadataValidationException("Invalid column change set.");
            var table = await db.QuerySingleOrDefaultAsync<AppTable>(Command(
                $"SELECT {TableFields} FROM dbo.AppTables WITH (UPDLOCK,HOLDLOCK) WHERE TableId=@Id;", new { Id = tableId }, tx, ct));
            if (table is null) throw new MetadataValidationException("Table not found.");
            var registered = (await db.QueryAsync<AppColumn>(Command(
                AppColumnsRepository.SelectSql, new { }, tx, ct))).AsList();
            foreach (var change in changes.OrderBy(c => c.Value.ColumnId))
            {
                var value = change.Value;
                ValidateColumn(value);
                SqlColumnMetadataRules.Validate(value, value.ColumnId == table.PrimaryKeyColumnId);
                ColumnPropertyRules.Validate(value, change.Original);
                if (value.ColumnId == table.PrimaryKeyColumnId && CodeGenerator.Api.CodeGeneration.Metadata.AuditRoleMetadata.Read(value) is not null)
                    throw new MetadataValidationException("Primary key cannot have an AuditRole.");
                ColumnPropertyRules.CheckCatalog(value, change.Original, registered);
                // A group need not already be used by another column to be selectable.
                if (value.ChoiceGroupId is { } groupId && value.ChoiceGroupId != change.Original?.ChoiceGroupId &&
                    await db.ExecuteScalarAsync<int>(Command("SELECT COUNT(*) FROM dbo.AppChoicesGroups WITH (HOLDLOCK) WHERE Id=@Id AND IsDeleted=0 AND IsActive=1;", new { Id = groupId }, tx, ct)) != 1)
                    throw new MetadataValidationException("Select an existing active App Choice group.");
                if (value.TableId != tableId) throw new MetadataValidationException("Column belongs to another table.");
                var current = await db.QuerySingleOrDefaultAsync<AppColumn>(Command(
                    $"SELECT {ColumnFields} FROM dbo.AppColumns WITH (UPDLOCK,HOLDLOCK) WHERE ColumnId=@ColumnId;", value, tx, ct));
                if (change.Original is null)
                {
                    if (current is not null) throw new MetadataConflictException();
                    await CheckPhysicalColumn(db, tx, table.TableName, value.ColumnName, ct);
                    ValidationRules.CheckUnrelatedSettings(null, value.ValidationSettingsJson);
                    if (value.LabelKey is not null || value.PlaceholderKey is not null || value.HelpTextKey is not null)
                        throw new MetadataValidationException("Translation keys are managed externally.");
                    await db.ExecuteAsync(Command(InsertColumn, value, tx, ct));
                    continue;
                }
                if (current is null) throw new MetadataConflictException();
                var extension = await db.QuerySingleOrDefaultAsync<AppColumn>(Command("""
                    SELECT ValueAdapterKey, Placeholder, PlaceholderKey, HelpText, HelpTextKey,
                           CONVERT(varchar(50), [Min]) AS [Min], CONVERT(varchar(50), [Max]) AS [Max],
                           CONVERT(varchar(50), [Step]) AS [Step], IsDisabled, Clearable, Searchable, Creatable,
                           OptionLoadingMode, OptionSearchMode, OptionColumnsJson, OptionDependsOnJson,
                           OptionsJson, FormatJson, ControlSettingsJson, ValidationSettingsJson
                    FROM dbo.AppColumnProperties WITH (UPDLOCK,HOLDLOCK)
                    WHERE TableId=@TableId AND ColumnId=@ColumnId;
                    """, value, tx, ct));
                current.ValueAdapterKey = extension?.ValueAdapterKey;
                current.Placeholder = extension?.Placeholder;
                current.PlaceholderKey = extension?.PlaceholderKey;
                current.HelpText = extension?.HelpText;
                current.HelpTextKey = extension?.HelpTextKey;
                current.Min = extension?.Min;
                current.Max = extension?.Max;
                current.Step = extension?.Step;
                current.IsDisabled = extension?.IsDisabled;
                current.Clearable = extension?.Clearable;
                current.Searchable = extension?.Searchable;
                current.Creatable = extension?.Creatable;
                current.OptionLoadingMode = extension?.OptionLoadingMode;
                current.OptionSearchMode = extension?.OptionSearchMode;
                current.OptionColumnsJson = extension?.OptionColumnsJson;
                current.OptionDependsOnJson = extension?.OptionDependsOnJson;
                current.OptionsJson = extension?.OptionsJson;
                current.FormatJson = extension?.FormatJson;
                current.ControlSettingsJson = extension?.ControlSettingsJson;
                current.ValidationSettingsJson = extension?.ValidationSettingsJson;
                if (!Same(current, change.Original)) throw new MetadataConflictException();
                ValidationRules.CheckUnrelatedSettings(current.ValidationSettingsJson, value.ValidationSettingsJson);
                if (current.TableId != tableId || current.ColumnName != value.ColumnName ||
                    current.LabelKey != value.LabelKey || current.PlaceholderKey != value.PlaceholderKey || current.HelpTextKey != value.HelpTextKey)
                    throw new MetadataValidationException("Existing identity and translation keys are read-only.");
                await db.ExecuteAsync(Command("""
                    UPDATE dbo.AppColumns SET DataType=@DataType, FieldName=@FieldName, ColumnHeader=@ColumnHeader,
                        ControlType=@ControlType, ValueKind=@ValueKind, IsRequired=@IsRequired,
                        [Length]=@Length, [Precision]=@Precision, IsReadOnly=@IsReadOnly,
                        IsHidden=@IsHidden, IncludedInForm=@IncludedInForm, SourceKey=@SourceKey,
                        ChoiceGroupId=@ChoiceGroupId, ChoiceValueMode=@ChoiceValueMode, ActionKey=@ActionKey,
                        SqlDataType=@SqlDataType,
                        SqlIsNullable=@SqlIsNullable,
                        SqlIsIdentity=@SqlIsIdentity,
                        SqlDefaultExpression=@SqlDefaultExpression,
                        SqlIsComputed=@SqlIsComputed,
                        SqlComputedExpression=@SqlComputedExpression,
                        SqlIsRowVersion=@SqlIsRowVersion,
                        SqlScale=@SqlScale WHERE ColumnId=@ColumnId AND TableId=@TableId;
                    """, value, tx, ct));
            }
            // Validate against the final column identities within this same transaction.
            var allColumns = (await db.QueryAsync<AppColumn>(Command(
                $"SELECT {ColumnFields} FROM dbo.AppColumns;", new { }, tx, ct)))
                .ToDictionary(column => column.ColumnId);
            var tableColumns = allColumns.Values.Where(c => c.TableId == tableId).ToArray();
            if (tableColumns.Count(c => c.SqlIsIdentity == true) > 1 || tableColumns.Count(c => c.SqlIsRowVersion == true) > 1)
                throw new MetadataValidationException("A table can have at most one SQL identity and one RowVersion column.");
            foreach (var change in changes)
            {
                var value = change.Value;
                ValidationRules.Validate(value, allColumns);
                if (change.Original?.ValueAdapterKey == value.ValueAdapterKey &&
                    change.Original?.Placeholder == value.Placeholder &&
                    change.Original?.PlaceholderKey == value.PlaceholderKey &&
                    change.Original?.HelpText == value.HelpText &&
                    change.Original?.HelpTextKey == value.HelpTextKey &&
                    change.Original?.Min == value.Min &&
                    change.Original?.Max == value.Max &&
                    change.Original?.Step == value.Step &&
                    change.Original?.IsDisabled == value.IsDisabled &&
                    change.Original?.Clearable == value.Clearable &&
                    change.Original?.Searchable == value.Searchable &&
                    change.Original?.Creatable == value.Creatable &&
                    change.Original?.OptionLoadingMode == value.OptionLoadingMode &&
                    change.Original?.OptionSearchMode == value.OptionSearchMode &&
                    change.Original?.OptionColumnsJson == value.OptionColumnsJson &&
                    change.Original?.OptionDependsOnJson == value.OptionDependsOnJson &&
                    change.Original?.OptionsJson == value.OptionsJson &&
                    change.Original?.FormatJson == value.FormatJson &&
                    change.Original?.ControlSettingsJson == value.ControlSettingsJson &&
                    change.Original?.ValidationSettingsJson == value.ValidationSettingsJson) continue;
                await db.ExecuteAsync(Command("""
                    UPDATE dbo.AppColumnProperties SET
                        [ValueAdapterKey]=@ValueAdapterKey,
                        [Placeholder]=@Placeholder,
                        [PlaceholderKey]=@PlaceholderKey,
                        [HelpText]=@HelpText,
                        [HelpTextKey]=@HelpTextKey,
                        [Min]=@Min,
                        [Max]=@Max,
                        [Step]=@Step,
                        [IsDisabled]=@IsDisabled,
                        [Clearable]=@Clearable,
                        [Searchable]=@Searchable,
                        [Creatable]=@Creatable,
                        [OptionLoadingMode]=@OptionLoadingMode,
                        [OptionSearchMode]=@OptionSearchMode,
                        [OptionColumnsJson]=@OptionColumnsJson,
                        [OptionDependsOnJson]=@OptionDependsOnJson,
                        [OptionsJson]=@OptionsJson,
                        [FormatJson]=@FormatJson,
                        [ControlSettingsJson]=@ControlSettingsJson,
                        [ValidationSettingsJson]=@ValidationSettingsJson
                    WHERE TableId=@TableId AND ColumnId=@ColumnId;
                    IF @@ROWCOUNT=0 AND (@ValueAdapterKey IS NOT NULL OR @Placeholder IS NOT NULL OR @PlaceholderKey IS NOT NULL OR @HelpText IS NOT NULL OR @HelpTextKey IS NOT NULL OR @Min IS NOT NULL OR @Max IS NOT NULL OR @Step IS NOT NULL OR @IsDisabled IS NOT NULL OR @Clearable IS NOT NULL OR @Searchable IS NOT NULL OR @Creatable IS NOT NULL OR @OptionLoadingMode IS NOT NULL OR @OptionSearchMode IS NOT NULL OR @OptionColumnsJson IS NOT NULL OR @OptionDependsOnJson IS NOT NULL OR @OptionsJson IS NOT NULL OR @FormatJson IS NOT NULL OR @ControlSettingsJson IS NOT NULL OR @ValidationSettingsJson IS NOT NULL)
                        INSERT dbo.AppColumnProperties(TableId,ColumnId,[ValueAdapterKey], [Placeholder], [PlaceholderKey], [HelpText], [HelpTextKey], [Min], [Max], [Step], [IsDisabled], [Clearable], [Searchable], [Creatable], [OptionLoadingMode], [OptionSearchMode], [OptionColumnsJson], [OptionDependsOnJson], [OptionsJson], [FormatJson], [ControlSettingsJson], [ValidationSettingsJson])
                        VALUES(@TableId,@ColumnId,@ValueAdapterKey, @Placeholder, @PlaceholderKey, @HelpText, @HelpTextKey, @Min, @Max, @Step, @IsDisabled, @Clearable, @Searchable, @Creatable, @OptionLoadingMode, @OptionSearchMode, @OptionColumnsJson, @OptionDependsOnJson, @OptionsJson, @FormatJson, @ControlSettingsJson, @ValidationSettingsJson);
                    """, value, tx, ct));
            }
            var saved = (await db.QueryAsync<AppColumn>(Command(
                AppColumnsRepository.SelectSql + " WHERE c.TableId = @TableId;", new { TableId = tableId }, tx, ct)))
                .ToDictionary(column => column.ColumnId);
            try
            {
                var roles = saved.Values.Select(CodeGenerator.Api.CodeGeneration.Metadata.AuditRoleMetadata.Read).OfType<string>().ToArray();
                if (roles.Distinct(StringComparer.Ordinal).Count() != roles.Length)
                    throw new MetadataValidationException("Each AuditRole may be assigned to only one column per table.");
            }
            catch (Exception ex) when (ex is System.Text.Json.JsonException or InvalidOperationException or ArgumentException)
            { throw new MetadataValidationException(ex.Message); }
            return changes.Select(c => saved[c.Value.ColumnId]).ToArray();
        }, ct);
}

public sealed class MetadataValidationException(string message) : Exception(message) { }
public sealed class MetadataConflictException() : Exception("Metadata changed since it was loaded. Reload before saving.") { }
