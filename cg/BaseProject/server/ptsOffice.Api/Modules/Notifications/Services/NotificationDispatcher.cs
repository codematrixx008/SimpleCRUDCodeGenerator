namespace ptsOffice.Api.Modules.Notifications;

public sealed class NotificationDispatcher(IServiceScopeFactory scopes, IConfiguration configuration, IUtilLog log) : BackgroundService
{
    private const int MaximumAttempts = 5;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!configuration.GetValue("Notifications:DispatchEnabled", true))
            return;
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var repository = scope.ServiceProvider.GetRequiredService<INotificationRepository>();
                var subscriptions = scope.ServiceProvider.GetRequiredService<NotificationSubscriptions>();
                var webPush = scope.ServiceProvider.GetRequiredService<NotificationWebPush>();
                foreach (var work in await repository.Claim(10, MaximumAttempts, subscriptions.Enabled, stoppingToken))
                    await Dispatch(repository, webPush, work, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception error)
            {
                await log.WarningAsync(nameof(NotificationDispatcher), nameof(ExecuteAsync),
                    "Notification worker could not process due work.", ESeverity.Medium, error.GetType().Name);
                await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
            }
        }
    }

    private async Task Dispatch(INotificationRepository repository, NotificationWebPush webPush, NotificationWork work, CancellationToken stoppingToken)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
        limit.CancelAfter(TimeSpan.FromSeconds(5));
        var status = "Pending";
        try
        {
            if (work.EventType != "BrowserPush")
            {
                await repository.AdvanceSignal(work, limit.Token);
                return;
            }
            status = await webPush.Send(work, limit.Token);
        }
        catch (Exception error) when (!stoppingToken.IsCancellationRequested)
        {
            await log.WarningAsync(nameof(NotificationDispatcher), nameof(Dispatch),
                "Notification delivery could not complete.", ESeverity.Medium, work.EventId, work.WorkId, work.NotificationId, work.EventType, work.Attempts, error.GetType().Name);
        }

        if (status == "Pending" && work.Attempts >= MaximumAttempts)
            status = "Failed";
        if (status == "Failed")
            await log.WarningAsync(nameof(NotificationDispatcher), nameof(Dispatch),
                "Notification delivery reached a failed state.", ESeverity.Medium,
                work.EventId, work.WorkId, work.NotificationId, work.EventType, work.Attempts);
        await repository.Complete(work, status, (1 << work.Attempts) + Random.Shared.Next(0, 3), stoppingToken);
    }
}
