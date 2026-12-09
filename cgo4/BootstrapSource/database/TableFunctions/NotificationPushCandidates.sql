-- Scope  : Base
-- Module : NotificationPushCandidates
-- Final definition from source 40.
CREATE OR ALTER FUNCTION dbo.NotificationPushCandidates(@UserId INT, @Now DATETIME2(3))
RETURNS TABLE AS RETURN
(
    SELECT p.SubscriptionId,p.UserId,p.SessionId,p.ProtectedSubscription,p.KeyFingerprint
    FROM dbo.AppNotificationPushSubscriptions p
    JOIN dbo.UserSessions s ON s.SessionId=p.SessionId AND s.UserId=p.UserId
    JOIN dbo.Users u ON u.UserId=s.UserId
    WHERE p.UserId=@UserId AND p.DisabledUtc IS NULL AND p.UpdatedUtc>DATEADD(day,-30,@Now)
      AND s.RevokedUtc IS NULL AND s.ExpiresUtc>@Now AND s.AbsoluteExpiresUtc>@Now
      AND u.IsActive=1 AND u.IsSignInAllowed=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
);
GO
