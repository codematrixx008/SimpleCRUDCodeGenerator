-- Scope  : Base
-- Module : UserSessionRecords
-- Final definition from source 50.
CREATE OR ALTER VIEW dbo.UserSessionRecords AS
 SELECT RecordId AS Id,UserId,CreatedUtc,ExpiresUtc,AbsoluteExpiresUtc,RememberMe,RevokedUtc,
 CONVERT(nvarchar(20),CASE WHEN RevokedUtc IS NOT NULL THEN N'Revoked' WHEN ExpiresUtc<=SYSUTCDATETIME() OR AbsoluteExpiresUtc<=SYSUTCDATETIME() THEN N'Expired' ELSE N'Active' END) AS Status,
 COALESCE(DeviceLabel,N'Unknown') AS DeviceLabel,LastActivityUtc,
 CONVERT(bit,CASE WHEN RecordId=TRY_CONVERT(int,SESSION_CONTEXT(N'CurrentSessionRecordId')) THEN 1 ELSE 0 END) AS IsCurrent
 FROM dbo.UserSessions;
GO
