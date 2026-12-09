using Dapper;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Notifications;

public sealed record NotificationWork(long WorkId, Guid EventId, string EventType, int UserId,
    DateTimeOffset OccurredUtc, int Attempts, Guid LeaseId, long? NotificationId, long? SubscriptionId);
public sealed record NotificationSignal(int UserId, Guid? InboxRevision, Guid? PreferencesRevision);

public sealed class NotificationRepository(DbExecutor commands)
    : INotificationRepository
{
    // Read Operations

    public async Task<IReadOnlyList<NotificationSignal>> Signals(int[] userIds, CancellationToken ct)
    {
        return (await commands.QueryAsync<NotificationSignal>("""
            SELECT UserId,InboxRevision,PreferencesRevision FROM dbo.AppNotificationSignals WHERE UserId IN @UserIds;
            """, new
        {
            userIds
        }, ct: ct)).AsList();
    }

    public async Task<Guid> DefaultPreferenceRevision(CancellationToken ct)
    {
        return await commands.ExecuteScalarAsync<Guid>("SELECT Revision FROM dbo.AppPreferenceDefaultSignal WHERE Id=1;", ct: ct);
    }

    // Specialized Operations

    public async Task AdvanceSignal(NotificationWork work, CancellationToken ct)
    {
        await commands.ExecuteAsync(async token =>
        {
            await commands.ExecuteAsync("""
                IF NOT EXISTS(SELECT 1 FROM dbo.AppNotificationOutbox WITH (UPDLOCK,HOLDLOCK)
                    WHERE WorkId=@WorkId AND LeaseId=@LeaseId AND Status='Processing') RETURN;
                IF NOT EXISTS(SELECT 1 FROM dbo.AppNotificationSignals WITH (UPDLOCK,HOLDLOCK) WHERE UserId=@UserId)
                    INSERT dbo.AppNotificationSignals(UserId) VALUES(@UserId);
                UPDATE dbo.AppNotificationSignals SET
                    InboxRevision=CASE WHEN @EventType='InboxChanged' THEN @EventId ELSE InboxRevision END,
                    PreferencesRevision=CASE WHEN @EventType='UserPreferencesChanged' THEN @EventId ELSE PreferencesRevision END
                WHERE UserId=@UserId;
                UPDATE dbo.AppNotificationOutbox SET Status='Sent',LeaseId=NULL,LeaseUntilUtc=NULL,CompletedUtc=SYSUTCDATETIME()
                WHERE WorkId=@WorkId AND LeaseId=@LeaseId;
                """, work, ct: token);
            return true;
        }, ct);
    }

    public async Task<IReadOnlyList<NotificationWork>> Claim(int size, int maximumAttempts, bool pushEnabled, CancellationToken ct)
    {
        var rows = await commands.QueryAsync<NotificationWork>("""
            DECLARE @Now DATETIME2(3) = SYSUTCDATETIME();
            UPDATE dbo.AppNotificationOutbox SET Status = 'Failed', LeaseId = NULL, LeaseUntilUtc = NULL, CompletedUtc = @Now
            WHERE Status = 'Processing' AND LeaseUntilUtc <= @Now AND Attempts >= @MaximumAttempts;
            ;WITH Due AS (
                SELECT TOP (@Size) * FROM dbo.AppNotificationOutbox WITH (UPDLOCK, READPAST, READCOMMITTEDLOCK)
                WHERE Attempts < @MaximumAttempts AND (@PushEnabled=1 OR EventType<>'BrowserPush') AND (
                    (Status = 'Pending' AND DueUtc <= @Now) OR (Status = 'Processing' AND LeaseUntilUtc <= @Now))
                ORDER BY DueUtc, WorkId
            )
            UPDATE Due SET Status = 'Processing', Attempts = Attempts + 1, LeaseId = @LeaseId,
                LeaseUntilUtc = DATEADD(second, 120, @Now)
            OUTPUT INSERTED.WorkId, INSERTED.EventId, INSERTED.EventType, INSERTED.UserId,
                TODATETIMEOFFSET(INSERTED.OccurredUtc, '+00:00') AS OccurredUtc, INSERTED.Attempts, INSERTED.LeaseId, INSERTED.NotificationId, INSERTED.SubscriptionId;
            """, new
        {
            size,
            maximumAttempts,
            pushEnabled,
            leaseId = Guid.NewGuid()
        }, ct: ct);
        return rows.AsList();
    }

    public async Task Complete(NotificationWork work, string status, int retrySeconds, CancellationToken ct)
    {
        await commands.ExecuteAsync("""
            UPDATE dbo.AppNotificationOutbox
            SET Status = @Status, LeaseId = NULL, LeaseUntilUtc = NULL,
                DueUtc = DATEADD(second, @RetrySeconds, SYSUTCDATETIME()),
                CompletedUtc = CASE WHEN @Status <> 'Pending' THEN SYSUTCDATETIME() ELSE NULL END
            WHERE WorkId = @WorkId AND LeaseId = @LeaseId AND Status = 'Processing';
            """, new
        {
            work.WorkId,
            work.LeaseId,
            status,
            retrySeconds
        }, ct: ct);
    }

}
