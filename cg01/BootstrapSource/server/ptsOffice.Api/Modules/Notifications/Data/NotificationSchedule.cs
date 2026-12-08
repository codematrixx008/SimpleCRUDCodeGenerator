using Dapper;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Notifications;

public sealed class NotificationSchedule(DbExecutor commands)
{
    public async Task<int> Advance(int batchSize, CancellationToken ct)
    {
        return await commands.ExecuteMasterDataAsync(async token =>
        {
            var count = await commands.ExecuteScalarAsync<int>("""
                DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
                DECLARE @Changes TABLE(NotificationId BIGINT,UserId INT,ActionName VARCHAR(24),PRIMARY KEY(NotificationId,UserId));
                ;WITH Due AS (
                    SELECT TOP(@BatchSize) r.NotificationId,r.UserId,
                        CASE WHEN n.ExpiresUtc<=@Now THEN 'Expire'
                             WHEN r.ActivatedUtc IS NULL THEN 'Activate' ELSE 'Wake' END AS ActionName
                    FROM dbo.AppNotificationRecipients r JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId
                    WHERE n.StartsUtc<=@Now AND r.ResolvedUtc IS NULL AND r.ClosedUtc IS NULL AND r.ExpiredUtc IS NULL
                        AND (n.ExpiresUtc<=@Now OR r.ActivatedUtc IS NULL OR r.PostponedUntilUtc<=@Now)
                    ORDER BY n.StartsUtc,r.NotificationId,r.UserId
                )
                UPDATE r SET ExpiredUtc=CASE WHEN due.ActionName='Expire' THEN @Now ELSE r.ExpiredUtc END,
                    ActivatedUtc=CASE WHEN due.ActionName='Activate' THEN @Now ELSE r.ActivatedUtc END,
                    PostponedUntilUtc=NULL
                OUTPUT inserted.NotificationId,inserted.UserId,due.ActionName INTO @Changes
                FROM dbo.AppNotificationRecipients r JOIN Due due ON r.NotificationId=due.NotificationId AND r.UserId=due.UserId;

                INSERT dbo.AppNotificationHistory(NotificationId,UserId,ActionName,OccurredUtc)
                SELECT NotificationId,UserId,ActionName,@Now FROM @Changes;
                INSERT dbo.AppNotificationOutbox(EventId,EventType,UserId)
                SELECT NEWID(),'InboxChanged',UserId FROM (SELECT DISTINCT UserId FROM @Changes) affected;
                INSERT dbo.AppNotificationOutbox(EventId,EventType,UserId,NotificationId,SubscriptionId)
                SELECT NEWID(),'BrowserPush',a.UserId,a.NotificationId,p.SubscriptionId FROM @Changes a
                CROSS APPLY dbo.NotificationPushCandidates(a.UserId,@Now) p WHERE a.ActionName='Activate';
                SELECT COUNT(*) FROM @Changes;
                """, new
            {
                batchSize
            }, ct: token);
            return count;
        }, ct);
    }
}
