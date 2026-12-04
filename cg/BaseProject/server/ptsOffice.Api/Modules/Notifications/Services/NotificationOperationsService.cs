namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Builds operator alerts without exposing SQL or HTTP details to the application.</summary>
public sealed class NotificationOperationsService(INotificationOperationsStatus queries,
    IConfiguration configuration) : INotificationOperationsService
{
    public async Task<NotificationStatusSnapshot> ReadStatus(CancellationToken ct)
    {
        var status = await queries.Status(ct);
        // Keep the baseline thresholds, grouping, ordering and >= boundary behavior.
        var failureThreshold = Math.Clamp(configuration.GetValue("Notifications:Alerts:FailedJobs", 1), 1, 10_000);
        var ageThreshold = Math.Clamp(configuration.GetValue("Notifications:Alerts:OldestDueSeconds", 60), 5, 86_400);
        var alerts = new List<NotificationOperationalAlert>();
        foreach (var channel in status.Work.GroupBy(row => row.EventType))
        {
            var failed = channel.Where(row => row.Status == "Failed").Sum(row => row.Count);
            var oldest = channel.Max(row => row.OldestDueSeconds);
            if (failed >= failureThreshold)
                alerts.Add(new(channel.Key, "FailedJobs", failed, failureThreshold));
            if (oldest >= ageThreshold)
                alerts.Add(new(channel.Key, "OldestDueSeconds", oldest, ageThreshold));
        }
        if (status.Schedule.OldestDueSeconds >= ageThreshold)
            alerts.Add(new("Schedule", "OldestDueSeconds", status.Schedule.OldestDueSeconds, ageThreshold));
        return new(status, alerts);
    }
}
