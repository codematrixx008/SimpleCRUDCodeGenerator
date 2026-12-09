-- Scope  : Base
-- Module : NotificationPublishedGridRows
CREATE OR ALTER VIEW dbo.NotificationPublishedGridRows AS
SELECT n.NotificationId,n.Subject,n.Severity,n.LockMode,n.Category,n.SenderUserId,n.CreatedUtc,n.StartsUtc,n.ExpiresUtc,
       COUNT(r.UserId) AS Recipients,COUNT(r.ReadUtc) AS ReadCount,COUNT(r.ResolvedUtc) AS AcknowledgedCount,
       COUNT(r.ClosedUtc) AS ClosedCount
FROM dbo.AppNotifications n JOIN dbo.AppNotificationRecipients r ON n.NotificationId=r.NotificationId
GROUP BY n.NotificationId,n.Subject,n.Severity,n.LockMode,n.Category,n.SenderUserId,n.CreatedUtc,n.StartsUtc,n.ExpiresUtc;
GO
