using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Roles;

/// <summary>Persistence contract for Role.</summary>
/// <remarks>Coordinated writes require the MasterData transaction boundary.</remarks>
public interface IRoleRepository
{
    // Read Operations

    Task<RoleDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<RoleDto?> GetForUpdateAsync(int id, CancellationToken ct);

    Task<RoleDto> CreateAsync(RoleWrite values, CancellationToken ct);

    Task<RoleDto> PatchAsync(int id, RoleWrite values, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
