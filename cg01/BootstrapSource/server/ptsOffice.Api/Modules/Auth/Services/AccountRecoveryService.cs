namespace ptsOffice.Api.Modules.Auth;

/// <summary>Recovery use case: accepted requests are enqueued; delivery remains asynchronous.</summary>
public sealed class AccountRecoveryService(IAccountRecoveryRepository queue, IUtilLog log) : IAccountRecoveryRequests
{
    public async Task Request(string identifier, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(AccountRecoveryService), nameof(Request));
        await queue.EnqueueAsync(identifier, ct);
    }
}
