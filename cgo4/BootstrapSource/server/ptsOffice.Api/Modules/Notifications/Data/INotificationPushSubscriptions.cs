namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Push subscription persistence and server-configured availability.</summary>
public interface INotificationPushSubscriptions
{
    bool Enabled { get; }
    string? PublicKey { get; }
    Task Save(int userId, Guid sessionId, BrowserPushSubscription subscription, CancellationToken ct);
    Task<bool> RequiresRenewal(int userId, string endpoint, CancellationToken ct);
    Task Disable(int userId, Guid sessionId, string endpoint, CancellationToken ct);
}
