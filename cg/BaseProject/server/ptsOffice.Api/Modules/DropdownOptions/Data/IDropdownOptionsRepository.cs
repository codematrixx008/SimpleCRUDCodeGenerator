namespace ptsOffice.Api.Modules.DropdownOptions;

/// <summary>Persistence contract for DropdownOptions.</summary>
public interface IDropdownOptionsRepository
{
    // Read Operations

    Task<IReadOnlyList<OptionSqlRow>> QueryAsync(OptionQuery[] queries, int actorId, bool canManageRoles, CancellationToken ct);
}
