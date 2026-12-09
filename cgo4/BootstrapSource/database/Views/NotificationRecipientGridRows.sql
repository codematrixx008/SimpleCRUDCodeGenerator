-- Scope  : Base
-- Module : NotificationRecipientGridRows
-- Registered metadata projection. Personal grid row queries use NotificationUserState
-- with the authenticated account, not a client-provided recipient identifier.
CREATE OR ALTER VIEW dbo.NotificationRecipientGridRows AS
SELECT s.NotificationId,s.Severity,s.EventType,s.RelatedEntityName,s.CreatedUtc,s.State,
       s.ReadUtc,s.PostponedUntilUtc,s.StartsUtc,s.ExpiresUtc,s.Subject,s.Category,s.LockMode
FROM dbo.Users u
CROSS APPLY dbo.NotificationUserState(u.UserId,SYSUTCDATETIME()) s;
GO
