namespace ptsOffice.Api.Modules.Auth;

/// <summary>CLI-safe typed maintenance operations. Operates independently of the HTTP host.</summary>
public sealed class AccountMaintenanceService(
    IAccountRepository accounts, IPasswordCredentials credentials,
    IAccountActivationDelivery activation, IUtilLog? appLog = null) : IAccountMaintenanceService
{
    public async Task<string[]> SeedDemoAsync(string password, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AccountMaintenanceService), nameof(SeedDemoAsync));
        try
        {
            if (!AuthCredentialRules.ValidPassword(password))
                throw new InvalidOperationException("Set Auth__DemoSeedPassword to 12–128 characters.");
            return MethodLogScope.Result<string[]>(scope,
                await accounts.ActivateDemoAccounts(credentials.Hash("demo", password), ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<bool> BootstrapAsync(string code, string password, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AccountMaintenanceService), nameof(BootstrapAsync));
        try
        {
            if (code is not { Length: > 0 and <= 50 } || !AuthCredentialRules.ValidPassword(password))
                throw new InvalidOperationException("Set a valid bootstrap user code and Auth__BootstrapPassword (12–128 characters).");
            return MethodLogScope.Result<bool>(scope,
                await accounts.Bootstrap(code, credentials.Hash(code, password), ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<ActivationResendOutcome> ResendActivationAsync(string userCode, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(AccountMaintenanceService), nameof(ResendActivationAsync));
        try
        {
            var userId = await accounts.FindUserId(userCode, ct);
            if (userId is null)
                return MethodLogScope.Result<ActivationResendOutcome>(scope, ActivationResendOutcome.AccountNotFound);
            return MethodLogScope.Result<ActivationResendOutcome>(scope,
                await activation.SendForUser(userId.Value, ct)
                    ? ActivationResendOutcome.Sent : ActivationResendOutcome.DeliveryFailed);
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
