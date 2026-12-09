namespace ptsOffice.Api.Modules.Notifications;

public interface INotificationPushService
{
    bool Enabled { get; }
    string? PublicKey { get; }
    Task Subscribe(int userId, Guid sessionId, BrowserPushSubscription subscription, CancellationToken ct);
    Task<bool> RequiresRenewal(int userId, string endpoint, CancellationToken ct);
    Task Unsubscribe(int userId, Guid sessionId, string endpoint, CancellationToken ct);
}
