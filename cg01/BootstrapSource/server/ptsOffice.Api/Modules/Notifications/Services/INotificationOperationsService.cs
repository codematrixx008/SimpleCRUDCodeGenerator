namespace ptsOffice.Api.Modules.Notifications;

public sealed record NotificationOperationalAlert(string Channel, string Metric, long Value, int Threshold);
public sealed record NotificationStatusSnapshot(NotificationOperationalStatus Status,
    IReadOnlyList<NotificationOperationalAlert> Alerts);

public interface INotificationOperationsService
{
    Task<NotificationStatusSnapshot> ReadStatus(CancellationToken ct);
}
