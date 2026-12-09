namespace ptsOffice.Api.Modules.Auth;

/// <summary>Persistence contract for Account.</summary>
public interface IAccountRepository
{
    // Read Operations

    Task<Account?> FindLogin(string code, CancellationToken ct);

    Task<int?> FindUserId(string userCode, CancellationToken ct);


    // Specialized Operations

    Task<bool> CreateSession(Account account, Guid sessionId, bool rememberMe, DateTime createdUtc,
        DateTime expiresUtc, DateTime absoluteExpiresUtc, CancellationToken ct, string? deviceLabel = null);

    Task RevokeSession(int userId, Guid sessionId, CancellationToken ct);

    Task<bool> Activate(byte[] hash, string passwordHash, CancellationToken ct);

    Task<AccountActivation?> IssueActivation(int userId, byte[] hash, CancellationToken ct);

    Task SetDeliveryStatus(long activationId, bool delivered, CancellationToken ct);

    Task<string[]> ActivateDemoAccounts(string passwordHash, CancellationToken ct);

    Task<bool> Bootstrap(string code, string passwordHash, CancellationToken ct);
}
