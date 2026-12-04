namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Authenticated notification inbox use cases; actor identity is supplied by the HTTP adapter.</summary>
public interface INotificationInboxService
{
    bool GateEnabled { get; }
    Task<NotificationView?> Gate(int userId, CancellationToken ct);
    Task<(long Unread, long MaxId, DateTimeOffset SnapshotUtc)> Summary(int userId, CancellationToken ct);
    Task<(IReadOnlyList<NotificationView> Rows, long Total)> List(int userId, long? before,
        int limit, string bucket, bool unread, CancellationToken ct);
    Task<NotificationView?> Detail(int userId, long id, CancellationToken ct);
    Task<bool> Apply(int userId, long id, string action, Guid operationId, byte[] version,
        int? minutes, CancellationToken ct, string? note = null);
    Task<bool> CanOpenPush(int userId, Guid eventId, CancellationToken ct);
    Task<IReadOnlyList<NotificationHistoryEntry>?> History(int userId, long id, CancellationToken ct);
    Task MarkAll(int userId, long maxId, DateTimeOffset cutoff, CancellationToken ct);
}
