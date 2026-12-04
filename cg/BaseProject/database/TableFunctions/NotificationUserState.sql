-- Scope  : Base
-- Module : NotificationUserState
-- Final definition from source 42.
CREATE OR ALTER FUNCTION dbo.NotificationUserState(@UserId INT, @Now DATETIME2(3))
RETURNS TABLE AS RETURN
(
    SELECT r.NotificationId, r.UserId, n.EventType, n.MessageKey, n.Severity, n.PanelKey,
        n.RelatedEntityTypeId, n.RelatedEntityId, n.RelatedEntityName, n.IsMandatory, n.CreatedUtc, n.StartsUtc, n.ExpiresUtc,
        n.PolicyVersion,n.MaxPostpones,n.Allow15,n.Allow60,n.MessageVersion,
        n.LockMode,n.Subject,n.CustomMessage,n.Category,n.SenderUserId,n.LockModule,
        r.ReadUtc, r.PostponeCount, r.PostponedUntilUtc, r.RowVersion,
        CASE
            WHEN r.ResolvedUtc IS NOT NULL THEN 'Resolved'
            WHEN r.ClosedUtc IS NOT NULL THEN 'Closed'
            WHEN r.ExpiredUtc IS NOT NULL OR n.ExpiresUtc <= @Now THEN 'Expired'
            WHEN r.PostponedUntilUtc > @Now THEN 'Postponed'
            WHEN n.PanelKey='Acknowledgement' THEN 'ActionRequired'
            WHEN r.ClickedUtc IS NOT NULL THEN 'Clicked'
            WHEN r.SeenUtc IS NOT NULL THEN 'Seen'
            ELSE 'New'
        END AS State,
        COALESCE(n.GatePriority, CASE n.Severity WHEN 'CriticalL3' THEN 3 WHEN 'CriticalL2' THEN 2 WHEN 'CriticalL1' THEN 1 ELSE 0 END) AS Priority
    FROM dbo.AppNotificationRecipients r
    JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId
    WHERE r.UserId=@UserId AND n.StartsUtc <= @Now
);
GO
