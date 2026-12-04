namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Push subscription use cases. Ownership and session identity are supplied by the HTTP layer.</summary>
public sealed class NotificationPushService(INotificationPushSubscriptions store) : INotificationPushService
{
    public bool Enabled => store.Enabled;
    public string? PublicKey => store.PublicKey;
    public Task Subscribe(int userId, Guid sessionId, BrowserPushSubscription subscription, CancellationToken ct)
        => store.Save(userId, sessionId, subscription, ct);
    public Task<bool> RequiresRenewal(int userId, string endpoint, CancellationToken ct)
        => store.RequiresRenewal(userId, endpoint, ct);
    public Task Unsubscribe(int userId, Guid sessionId, string endpoint, CancellationToken ct)
        => store.Disable(userId, sessionId, endpoint, ct);
}
