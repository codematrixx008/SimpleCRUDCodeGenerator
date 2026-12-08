using CodeGenerator.Api.Data;
using CodeGenerator.Api.Models;
using Dapper;

namespace CodeGenerator.Api.Repositories;

public sealed class AppColumnsRepository(DbConnectionFactory connectionFactory)
{
    internal const string SelectSql = """
        SELECT c.ColumnId,
               c.TableId,
               c.ColumnName,
               c.DataType,
               c.FieldName,
               c.ColumnHeader,
               c.LabelKey,
               c.ControlType,
               c.ValueKind,
               c.IsRequired,
               c.SqlDataType,
               c.SqlIsNullable,
               c.SqlIsIdentity,
               c.SqlDefaultExpression,
               c.SqlIsComputed,
               c.SqlComputedExpression,
               c.SqlIsRowVersion,
               c.SqlScale,
               c.[Length],
               c.[Precision],
               c.IsReadOnly,
               c.IsHidden,
               c.IncludedInForm,
               c.SourceKey,
               c.ChoiceGroupId,
               c.ChoiceValueMode,
               c.ActionKey,
               p.[ValueAdapterKey],
               p.[Placeholder],
               p.[PlaceholderKey],
               p.[HelpText],
               p.[HelpTextKey],
               CONVERT(varchar(50), p.[Min]) AS [Min],
               CONVERT(varchar(50), p.[Max]) AS [Max],
               CONVERT(varchar(50), p.[Step]) AS [Step],
               p.[IsDisabled],
               p.[Clearable],
               p.[Searchable],
               p.[Creatable],
               p.[OptionLoadingMode],
               p.[OptionSearchMode],
               p.[OptionColumnsJson],
               p.[OptionDependsOnJson],
               p.[OptionsJson],
               p.[FormatJson],
               p.[ControlSettingsJson],
               p.[ValidationSettingsJson]
        FROM dbo.AppColumns c
        LEFT JOIN dbo.AppColumnProperties p ON p.TableId = c.TableId AND p.ColumnId = c.ColumnId
        """;

    public async Task<IReadOnlyList<AppColumn>> GetAllAsync(CancellationToken cancellationToken)
    {
        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        var command = new CommandDefinition(
            SelectSql + " ORDER BY c.TableId, c.ColumnId;",
            cancellationToken: cancellationToken);

        return (await connection.QueryAsync<AppColumn>(command)).AsList();
    }

    public async Task<IReadOnlyList<AppColumn>> GetByTableIdAsync(
        int tableId, CancellationToken cancellationToken)
    {
        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        var command = new CommandDefinition(
            SelectSql + " WHERE c.TableId = @TableId ORDER BY c.ColumnId;",
            new { TableId = tableId },
            cancellationToken: cancellationToken);

        return (await connection.QueryAsync<AppColumn>(command)).AsList();
    }

    public async Task<AppColumn?> GetByIdAsync(int columnId, CancellationToken cancellationToken)
    {
        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        var command = new CommandDefinition(
            SelectSql + " WHERE c.ColumnId = @ColumnId;",
            new { ColumnId = columnId },
            cancellationToken: cancellationToken);

        return await connection.QuerySingleOrDefaultAsync<AppColumn>(command);
    }
}
