using Microsoft.AspNetCore.SignalR;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Notifications;

public sealed class NotificationSignalRelay(IServiceScopeFactory scopes, IHubContext<NotificationHub> hub,
    NotificationConnections connections, IUtilLog log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(2));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                foreach (var batch in connections.Snapshot().GroupBy(item => item.UserId).Chunk(250))
                    await Relay(batch, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception error)
            {
                await log.WarningAsync(nameof(NotificationSignalRelay), nameof(ExecuteAsync),
                    "Unable to reconcile local notification connections.", ESeverity.Medium, error.GetType().Name);
            }
        }
    }

    private async Task Relay(IGrouping<int, NotificationConnection>[] batch, CancellationToken stoppingToken)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
        limit.CancelAfter(TimeSpan.FromSeconds(10));
        var ct = limit.Token;
        await using var scope = scopes.CreateAsyncScope();
        var accounts = scope.ServiceProvider.GetRequiredService<IAuthSessionStore>();
        var repository = scope.ServiceProvider.GetRequiredService<INotificationRepository>();
        var signals = (await repository.Signals(batch.Select(user => user.Key).ToArray(), ct)).ToDictionary(row => row.UserId);
        var defaults = await repository.DefaultPreferenceRevision(ct);
        var now = DateTimeOffset.UtcNow;

        foreach (var user in batch)
        {
            signals.TryGetValue(user.Key, out var signal);
            foreach (var session in user.GroupBy(connection => connection.SessionId))
            {
                var needsCheck = session.Any(c => now - c.LastValidationUtc >= TimeSpan.FromSeconds(15)
                    || c.InboxRevision != signal?.InboxRevision || c.PreferencesRevision != signal?.PreferencesRevision
                    || c.DefaultsRevision != defaults);
                if (!needsCheck)
                    continue;
                if (await accounts.FindSession(user.Key, session.Key, ct) is null)
                {
                    foreach (var connection in session)
                        connection.Abort();
                    continue;
                }
                foreach (var connection in session)
                {
                    var client = hub.Clients.Client(connection.Id);
                    if (signal?.InboxRevision is Guid inbox && inbox != connection.InboxRevision)
                    {
                        await client.SendAsync("InboxChanged", new
                        {
                            eventId = inbox,
                            occurredUtc = now
                        }, ct);
                        connection.InboxRevision = inbox;
                    }
                    if (signal?.PreferencesRevision is Guid preferences && preferences != connection.PreferencesRevision)
                    {
                        await client.SendAsync("UserPreferencesChanged", new
                        {
                            eventId = preferences,
                            occurredUtc = now
                        }, ct);
                        connection.PreferencesRevision = preferences;
                    }
                    if (connection.DefaultsRevision != defaults)
                    {
                        await client.SendAsync("PreferenceDefaultsChanged", new
                        {
                            revision = defaults
                        }, ct);
                        connection.DefaultsRevision = defaults;
                    }
                    connection.LastValidationUtc = now;
                }
            }
        }
    }
}
