namespace ptsOffice.Api.Modules.Auth;

/// <summary>Cookie middleware's internal session lookup/renewal port; does not expose HTTP/SQL types.</summary>
internal interface IAuthSessionStore
{
    Task<WebSession?> FindSession(int userId, Guid sessionId, CancellationToken ct, bool recordActivity = true);
    Task<DateTime?> TryRenewSession(WebSession session, DateTime renewalThresholdUtc, DateTime candidateUtc, CancellationToken ct);
}
