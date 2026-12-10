using CodeGenerator.Api.Data;
using CodeGenerator.Api.Models;
using Dapper;

namespace CodeGenerator.Api.Repositories;

public sealed class AppTablesRepository(DbConnectionFactory connectionFactory)
{
    private const string SelectSql = """
        SELECT TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName, IsStandardGridSource
        FROM dbo.AppTables
        """;

    public async Task<IReadOnlyList<AppTable>> GetAllAsync(CancellationToken cancellationToken)
    {
        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        var command = new CommandDefinition(
            SelectSql + " ORDER BY TableId;",
            cancellationToken: cancellationToken);

        return (await connection.QueryAsync<AppTable>(command)).AsList();
    }

    public async Task<AppTable?> GetByIdAsync(int tableId, CancellationToken cancellationToken)
    {
        await using var connection = connectionFactory.CreateConnection();
        await connection.OpenAsync(cancellationToken);

        var command = new CommandDefinition(
            SelectSql + " WHERE TableId = @TableId;",
            new { TableId = tableId },
            cancellationToken: cancellationToken);

        return await connection.QuerySingleOrDefaultAsync<AppTable>(command);
    }
}
