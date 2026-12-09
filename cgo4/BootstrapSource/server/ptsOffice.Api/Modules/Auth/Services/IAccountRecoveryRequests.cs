namespace ptsOffice.Api.Modules.Auth;

/// <summary>Enqueue a password-recovery request without exposing the SQL queue to HTTP.</summary>
public interface IAccountRecoveryRequests
{
    Task Request(string identifier, CancellationToken ct);
}
