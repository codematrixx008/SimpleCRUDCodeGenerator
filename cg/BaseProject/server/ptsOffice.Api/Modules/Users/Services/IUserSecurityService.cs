namespace ptsOffice.Api.Modules.Users;

public interface IUserSecurityService
{
    // Read Operations

    Task<UserSecurityDto?> GetAsync(int id, CancellationToken ct);

    // Existing write / specialized operations

    Task<bool> Send(int id, int actor, string action, CancellationToken ct);
    Task<int> ApplyAsync(int id, int actor, UserSecurityAction action, CancellationToken ct);
}
