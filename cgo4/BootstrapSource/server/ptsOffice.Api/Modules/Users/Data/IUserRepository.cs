namespace ptsOffice.Api.Modules.Users;

/// <summary>Persistence contract for User.</summary>
public interface IUserRepository
{
    // Read Operations

    Task<UserDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<UserDto> CreateAsync(CreateUserRequest request, int actorUserId, CancellationToken ct);


    // Validation Operations

    Task<bool> IsActive(int userId, CancellationToken ct);
}
