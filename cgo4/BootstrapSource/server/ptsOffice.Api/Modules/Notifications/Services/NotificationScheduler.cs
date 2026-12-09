namespace ptsOffice.Api.Modules.Notifications;

public sealed class NotificationScheduler(IServiceScopeFactory scopes, IConfiguration configuration, IUtilLog log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!configuration.GetValue("Notifications:SchedulerEnabled", true))
            return;
        var seconds = Math.Clamp(configuration.GetValue("Notifications:ScheduleSeconds", 5), 1, 60);
        var size = Math.Clamp(configuration.GetValue("Notifications:ScheduleBatch", 100), 1, 500);
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(seconds));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<NotificationSchedule>().Advance(size, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception error)
            {
                await log.WarningAsync(nameof(NotificationScheduler), nameof(ExecuteAsync),
                    "Notification schedule batch failed.", ESeverity.Medium, error.GetType().Name);
            }
        }
    }
}
