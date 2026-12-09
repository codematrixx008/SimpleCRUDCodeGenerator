-- Scope  : Base
-- Module : NotificationAdminRecipientRows
CREATE OR ALTER VIEW dbo.NotificationAdminRecipientRows AS
SELECT r.NotificationId,r.UserId,u.UserCode,u.DisplayName,r.ReadUtc,r.ResolvedUtc,r.ClosedUtc,r.PostponedUntilUtc,r.PostponeCount,
       COALESCE(s.State,CASE WHEN r.ClosedUtc IS NOT NULL THEN 'Closed' WHEN r.ResolvedUtc IS NOT NULL THEN 'Resolved' ELSE 'Scheduled' END) State
FROM dbo.AppNotificationRecipients r JOIN dbo.Users u ON u.UserId=r.UserId
OUTER APPLY (SELECT State FROM dbo.NotificationUserState(r.UserId,SYSUTCDATETIME()) WHERE NotificationId=r.NotificationId) s;
GO
