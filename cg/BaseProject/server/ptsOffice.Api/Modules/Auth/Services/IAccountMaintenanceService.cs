namespace ptsOffice.Api.Modules.Auth;

public enum ActivationResendOutcome { Sent, AccountNotFound, DeliveryFailed }

public interface IAccountMaintenanceService
{
    Task<string[]> SeedDemoAsync(string password, CancellationToken ct);
    Task<bool> BootstrapAsync(string code, string password, CancellationToken ct);
    Task<ActivationResendOutcome> ResendActivationAsync(string userCode, CancellationToken ct);
}
