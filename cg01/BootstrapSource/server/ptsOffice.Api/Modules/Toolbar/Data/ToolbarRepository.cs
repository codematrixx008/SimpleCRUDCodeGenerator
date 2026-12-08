using Dapper;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Toolbar;

/// <summary>Dapper implementation of the existing toolbar visibility query.</summary>
public sealed class ToolbarRepository(DbExecutor commands) : IToolbarRepository
{
    // Read Operations

    public async Task<ToolbarOverrideRow[]> ReadAsync(int childTabId, string sectionId, CancellationToken ct)
    {
        var actions = await commands.QueryAsync<ToolbarOverrideRow>("""
            SELECT ActionId, IsVisible FROM dbo.ToolbarActions
            WHERE ChildTabId=@ChildTabId AND SectionId=@SectionId ORDER BY ActionOrder;
            """, new
        {
            ChildTabId = childTabId,
            SectionId = sectionId
        }, ct: ct);
        return actions.ToArray();
    }

}
