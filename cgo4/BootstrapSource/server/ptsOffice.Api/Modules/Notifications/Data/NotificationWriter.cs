using System.Data.Common;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Notifications;

internal static class NotificationWriter
{
    public static Task PreferencesChanged(DbConnection db, DbTransaction tx, int userId, CancellationToken ct) =>
        Enqueue(db, tx, userId, "UserPreferencesChanged", Guid.NewGuid(), ct);

    public static Task InboxChanged(DbConnection db, DbTransaction tx, int userId, CancellationToken ct) =>
        Enqueue(db, tx, userId, "InboxChanged", Guid.NewGuid(), ct);

    public static async Task WriteSystemEventAsync(DbConnection db, DbTransaction tx, int userId,
        string eventType, string messageKey, int? relatedEntityTypeId, string? relatedEntityId,
        string? relatedEntityName, CancellationToken ct, string? subject = null, string? customMessage = null)
    {
        var eligible = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<bool>("""
            SELECT CONVERT(bit, CASE WHEN EXISTS(SELECT 1 FROM dbo.Users
                WHERE UserId=@UserId AND IsActive=1 AND IsSignInAllowed=1
                    AND ActivatedUtc IS NOT NULL AND PasswordHash IS NOT NULL) THEN 1 ELSE 0 END);
            """, new { userId });
        if (!eligible)
            return;

        var eventId = Guid.NewGuid();
        var id = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<long>("""
            INSERT dbo.AppNotifications (EventId, EventType, MessageKey, PanelKey, LockMode,
                RelatedEntityTypeId, RelatedEntityId, RelatedEntityName, Subject, CustomMessage)
            OUTPUT INSERTED.NotificationId
            VALUES (@EventId, @EventType, @MessageKey, 'Announcement', 'None',
                @RelatedEntityTypeId, @RelatedEntityId, @RelatedEntityName, @Subject, @CustomMessage);
            """, new
        {
            eventId,
            eventType,
            messageKey,
            relatedEntityTypeId,
            relatedEntityId,
            relatedEntityName,
            subject,
            customMessage
        });
        await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync("""
            INSERT dbo.AppNotificationRecipients (NotificationId, UserId, ActivatedUtc)
            SELECT @Id, @UserId, CreatedUtc FROM dbo.AppNotifications WHERE NotificationId=@Id;
            """, new
        {
            id,
            userId
        });
        await Enqueue(db, tx, userId, "InboxChanged", eventId, ct);
        await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync("""
            INSERT dbo.AppNotificationOutbox (EventId,EventType,UserId,NotificationId,SubscriptionId)
            SELECT NEWID(),'BrowserPush',@UserId,@Id,SubscriptionId
            FROM dbo.NotificationPushCandidates(@UserId,SYSUTCDATETIME());
            """, new
        {
            id,
            userId
        });
    }

    private static Task Enqueue(DbConnection db, DbTransaction tx, int userId, string eventType, Guid eventId,
        CancellationToken ct) => DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync("""
            INSERT dbo.AppNotificationOutbox (EventId, EventType, UserId) VALUES (@EventId, @EventType, @UserId);
            """, new
        {
            eventId,
            eventType,
            userId
        });
}
