namespace ptsOffice.Api.Modules.Auth;

/// <summary>Typed business input independent of HTTP headers, cookie tickets and MVC results.</summary>
public sealed record AuthLoginCommand(string? UserCode, string? Password, bool RememberMe, string DeviceLabel);
public sealed record AuthLoginSession(int UserId, string UserCode, string DisplayName, 
    Guid SessionId, DateTimeOffset CreatedUtc, DateTimeOffset ExpiresUtc, bool RememberMe)
{
    public IReadOnlyList<AccountRoleDto> Roles { get; init; } = [];
}
public enum AuthPasswordOutcome { Succeeded, InvalidPassword, InvalidToken }

public interface IAuthService
{
    Task<AuthLoginSession?> LoginAsync(AuthLoginCommand command, CancellationToken ct);
    Task RevokeSessionAsync(int userId, Guid sessionId, CancellationToken ct);
    Task<AuthPasswordOutcome> ActivateAsync(string? token, string? password, CancellationToken ct);
    Task<AuthPasswordOutcome> ResetPasswordAsync(string? token, string? password, CancellationToken ct);
}
