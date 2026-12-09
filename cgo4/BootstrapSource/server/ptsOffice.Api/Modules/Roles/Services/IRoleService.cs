namespace ptsOffice.Api.Modules.Roles;

public interface IRoleService
{
    // Read Operations

    Task<RoleDto?> GetAsync(int id, CancellationToken ct);

    // Existing write / specialized operations

    Task<RoleDto> CreateAsync(CreateRoleCommand command, CancellationToken ct);
    Task<RoleDto?> PatchAsync(int id, PatchRoleCommand command, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
