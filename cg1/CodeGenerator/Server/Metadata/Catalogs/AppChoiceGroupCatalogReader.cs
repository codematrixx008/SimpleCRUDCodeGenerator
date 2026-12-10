using CodeGenerator.Api.Data;
using Dapper;

namespace CodeGenerator.Api.Repositories;

public sealed record AppChoiceGroupCatalogEntry(int Id, string GroupKey, string GroupName, bool IsActive);

/// <summary>Read-only Designer identity picker. Target App Choices owns business behavior.</summary>
public sealed class AppChoiceGroupCatalogReader(DbConnectionFactory factory)
{
    public async Task<AppChoiceGroupCatalogEntry[]> ReadAsync(CancellationToken ct)
    {
        await using var connection = factory.CreateConnection();
        return (await connection.QueryAsync<AppChoiceGroupCatalogEntry>(new CommandDefinition(
            "SELECT Id, GroupKey, GroupName, IsActive FROM dbo.AppChoicesGroups WHERE IsDeleted=0 ORDER BY GroupName, Id;",
            cancellationToken: ct))).ToArray();
    }
}
