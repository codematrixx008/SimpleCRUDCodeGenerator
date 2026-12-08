namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Read-only operations status from SQL; publishing/purging remain dedicated workflows.</summary>
public interface INotificationOperationsStatus
{
    Task<NotificationOperationalStatus> Status(CancellationToken ct);
}
