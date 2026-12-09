using System.Data;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.DropdownOptions;

public sealed class OptionSqlRow
{
    public string RequestKey { get; set; } = "";
    public string ItemsJson { get; set; } = "[]";
}
public sealed class DropdownOptionsRepository(DbExecutor commands, IUtilLog? appLog = null) : IDropdownOptionsRepository
{
    // Read Operations

    public async Task<IReadOnlyList<OptionSqlRow>> QueryAsync(OptionQuery[] queries, int actorId, bool canManageRoles, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DropdownOptionsRepository), nameof(QueryAsync));
        try
        {
            var json = JsonSerializer.Serialize(queries, new JsonSerializerOptions(JsonSerializerDefaults.Web));
            var rows = (await commands.QueryAsync<OptionSqlRow>("dbo.USP_AppDropdownOptions_Get",
                new { Queries = json, ActorId = actorId, CanManageRoles = canManageRoles }, commandType: CommandType.StoredProcedure, ct: ct, timeoutSeconds: 15)).ToArray();
            return MethodLogScope.Result<IReadOnlyList<OptionSqlRow>>(scope, rows);
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

}
