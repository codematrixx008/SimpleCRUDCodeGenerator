namespace ptsOffice.Api.Modules.Notifications;

/// <summary>
/// Application boundary for inbox operations. Persistence deliberately retains the existing
/// transaction, idempotency, gate and concurrency semantics until SQL integration testing.
/// </summary>
public sealed class NotificationInboxService(INotificationInboxStore store) : INotificationInboxService
{
    public bool GateEnabled => store.GateEnabled;
    public Task<NotificationView?> Gate(int userId, CancellationToken ct) => store.Gate(userId, ct);
    public Task<(long Unread, long MaxId, DateTimeOffset SnapshotUtc)> Summary(int userId, CancellationToken ct)
        => store.Summary(userId, ct);
    public Task<(IReadOnlyList<NotificationView> Rows, long Total)> List(int userId, long? before,
        int limit, string bucket, bool unread, CancellationToken ct)
        => store.List(userId, before, limit, bucket, unread, ct);
    public Task<NotificationView?> Detail(int userId, long id, CancellationToken ct) => store.Detail(userId, id, ct);
    public Task<bool> Apply(int userId, long id, string action, Guid operationId, byte[] version,
        int? minutes, CancellationToken ct, string? note = null)
        => store.Apply(userId, id, action, operationId, version, minutes, ct, note);
    public Task<bool> CanOpenPush(int userId, Guid eventId, CancellationToken ct)
        => store.CanOpenPush(userId, eventId, ct);
    public Task<IReadOnlyList<NotificationHistoryEntry>?> History(int userId, long id, CancellationToken ct)
        => store.History(userId, id, ct);
    public Task MarkAll(int userId, long maxId, DateTimeOffset cutoff, CancellationToken ct)
        => store.MarkAll(userId, maxId, cutoff, ct);
}
