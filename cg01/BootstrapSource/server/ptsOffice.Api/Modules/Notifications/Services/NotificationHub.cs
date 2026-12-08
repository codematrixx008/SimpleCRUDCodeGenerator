using System.Diagnostics.Metrics;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Notifications;

public sealed record NotificationConnection(string Id, int UserId, Guid SessionId, Action Abort)
{
    public Guid? InboxRevision
    {
        get; set;
    }
    public Guid? DefaultsRevision
    {
        get; set;
    }
    public Guid? PreferencesRevision
    {
        get; set;
    }
    public DateTimeOffset LastValidationUtc
    {
        get; set;
    }
}

public sealed class NotificationConnections : IDisposable
{
    private readonly Dictionary<string, NotificationConnection> connections = new();
    private readonly object sync = new();
    private readonly Meter meter = new("PTS.Office.Employee.Notifications");

    public NotificationConnections()
    {
        meter.CreateObservableGauge("pts.notifications.connections", () =>
        {
            lock (sync)
                return connections.Count;
        });
    }

    public void Dispose() => meter.Dispose();

    public bool TryAdd(NotificationConnection connection)
    {
        lock (sync)
        {
            var userConnections = connections.Values.Where(item => item.UserId == connection.UserId).ToArray();
            if (userConnections.Length >= 20 || userConnections.Count(item => item.SessionId == connection.SessionId) >= 8)
                return false;
            connections.Add(connection.Id, connection);
            return true;
        }
    }

    public void Remove(string id)
    {
        lock (sync)
            connections.Remove(id);
    }

    public NotificationConnection[] Snapshot()
    {
        lock (sync)
            return connections.Values.ToArray();
    }
}

[Authorize(AuthenticationSchemes = AuthSession.Scheme)]
public sealed class NotificationHub(NotificationConnections connections) : Hub
{
    public override Task OnConnectedAsync()
    {
        if (!AuthSession.TryRead(Context.User, out var userId, out var sessionId)
            || !connections.TryAdd(new NotificationConnection(Context.ConnectionId, userId, sessionId, Context.Abort)))
            Context.Abort();
        return base.OnConnectedAsync();
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        connections.Remove(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }
}
