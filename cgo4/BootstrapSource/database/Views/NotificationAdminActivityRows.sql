-- Scope  : Base
-- Module : NotificationAdminActivityRows
CREATE OR ALTER VIEW dbo.NotificationAdminActivityRows AS
SELECT h.HistoryId,h.NotificationId,h.UserId,u.UserCode,h.ActionName,h.OccurredUtc,h.Note,h.ActorUserId
FROM dbo.AppNotificationHistory h JOIN dbo.Users u ON u.UserId=h.UserId;
GO
