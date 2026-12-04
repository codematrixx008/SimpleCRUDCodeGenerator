using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Modules.Users;

namespace ptsOffice.Api.Modules.Auth;

/// <summary>
/// Coordinates credential checks and SQL-backed sessions. The Controller still owns
/// cookie issuance/revocation, HTTP errors and antiforgery; Data retains locking,
/// failed-login telemetry, activation/reset consumption and atomic SQL changes.
/// </summary>
public sealed class AuthService(
    IAccountRepository accounts, IUserSecurityRepository security, IPasswordCredentials credentials,
    IOptions<AuthSessionOptions> options, IUtilLog? appLog = null) : IAuthService
{
    public async Task<AuthLoginSession?> LoginAsync(AuthLoginCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AuthService), nameof(LoginAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            var code = command.UserCode?.Trim();
            if (code is not { Length: > 0 and <= 50 } || !AuthCredentialRules.ValidPassword(command.Password))
                return MethodLogScope.Result<AuthLoginSession?>(scope, null);

            var account = await accounts.FindLogin(code, ct);
            if (account?.PasswordHash is not string hash || !credentials.Verify(account.UserCode, hash, command.Password!))
            {
                await security.LoginFailed(code, ct);
                return MethodLogScope.Result<AuthLoginSession?>(scope, null);
            }

            var created = AuthCredentialRules.UtcNow();
            var expiry = created.Add(options.Value.Window(command.RememberMe));
            var absoluteExpiry = created.Add(options.Value.AbsoluteLimit(command.RememberMe));
            var sessionId = Guid.NewGuid();
            if (!await accounts.CreateSession(account, sessionId, command.RememberMe, created.UtcDateTime,
                expiry.UtcDateTime, absoluteExpiry.UtcDateTime, ct, command.DeviceLabel))
                return MethodLogScope.Result<AuthLoginSession?>(scope, null);
            return MethodLogScope.Result<AuthLoginSession?>(scope,
                new AuthLoginSession(account.UserId, account.UserCode, account.DisplayName,
                    sessionId, created, expiry, command.RememberMe) { Roles = account.Roles });
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task RevokeSessionAsync(int userId, Guid sessionId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AuthService), nameof(RevokeSessionAsync));
        try { await accounts.RevokeSession(userId, sessionId, ct); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<AuthPasswordOutcome> ActivateAsync(string? token, string? password, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AuthService), nameof(ActivateAsync));
        try
        {
            if (!AuthCredentialRules.ValidPassword(password))
                return MethodLogScope.Result<AuthPasswordOutcome>(scope, AuthPasswordOutcome.InvalidPassword);
            if (token is not { Length: 43 } || !await accounts.Activate(
                    AccountActivationService.Hash(token), credentials.Hash("activation", password!), ct))
                return MethodLogScope.Result<AuthPasswordOutcome>(scope, AuthPasswordOutcome.InvalidToken);
            return MethodLogScope.Result<AuthPasswordOutcome>(scope, AuthPasswordOutcome.Succeeded);
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<AuthPasswordOutcome> ResetPasswordAsync(string? token, string? password, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AuthService), nameof(ResetPasswordAsync));
        try
        {
            if (!AuthCredentialRules.ValidPassword(password))
                return MethodLogScope.Result<AuthPasswordOutcome>(scope, AuthPasswordOutcome.InvalidPassword);
            if (token is not { Length: 43 } || !await security.ConsumeReset(
                    AccountActivationService.Hash(token), credentials.Hash("reset", password!), ct))
                return MethodLogScope.Result<AuthPasswordOutcome>(scope, AuthPasswordOutcome.InvalidToken);
            return MethodLogScope.Result<AuthPasswordOutcome>(scope, AuthPasswordOutcome.Succeeded);
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
