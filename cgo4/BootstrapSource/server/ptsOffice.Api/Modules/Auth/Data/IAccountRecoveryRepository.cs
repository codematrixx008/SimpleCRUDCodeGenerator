namespace ptsOffice.Api.Modules.Auth;

/// <summary>Persistence contract for AccountRecovery.</summary>
public interface IAccountRecoveryRepository
{
    // Specialized Operations

    Task EnqueueAsync(string identifier, CancellationToken ct);
}
