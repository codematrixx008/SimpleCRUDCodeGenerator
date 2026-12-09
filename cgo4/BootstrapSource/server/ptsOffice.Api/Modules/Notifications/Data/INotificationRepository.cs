namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Persistence contract for Notification.</summary>
public interface INotificationRepository
{
    // Read Operations

    Task<IReadOnlyList<NotificationSignal>> Signals(int[] userIds, CancellationToken ct);

    Task<Guid> DefaultPreferenceRevision(CancellationToken ct);


    // Specialized Operations

    Task AdvanceSignal(NotificationWork work, CancellationToken ct);

    Task<IReadOnlyList<NotificationWork>> Claim(int size, int maximumAttempts, bool pushEnabled, CancellationToken ct);

    Task Complete(NotificationWork work, string status, int retrySeconds, CancellationToken ct);
}
