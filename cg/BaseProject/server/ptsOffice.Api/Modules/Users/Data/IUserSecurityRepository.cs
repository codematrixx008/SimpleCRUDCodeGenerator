namespace ptsOffice.Api.Modules.Users;

/// <summary>Persistence contract for UserSecurity.</summary>
public interface IUserSecurityRepository
{
    // Read Operations

    Task<UserSecurityDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<int> Apply(int id, int actor, UserSecurityAction input, CancellationToken ct);


    // Specialized Operations

    Task Record(int id, int? actor, string action, string result, CancellationToken ct);

    Task LoginFailed(string code, CancellationToken ct);

    Task<PasswordResetIssue> IssueReset(int id, int actor, byte[] hash, CancellationToken ct);

    Task ResetDelivery(int resetId, int id, int actor, bool delivered, CancellationToken ct);

    Task<bool> ConsumeReset(byte[] hash, string passwordHash, CancellationToken ct);
}
