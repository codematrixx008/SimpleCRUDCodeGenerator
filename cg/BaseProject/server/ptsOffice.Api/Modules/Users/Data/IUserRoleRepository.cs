namespace ptsOffice.Api.Modules.Users;

/// <summary>Persistence contract for UserRole.</summary>
public interface IUserRoleRepository
{
    // Relationship Operations

    Task<UserRoleDto> Assign(int userId, int roleId, int actor, CancellationToken ct);

    Task<int> Remove(int userId, int[] ids, int actor, CancellationToken ct);
}
