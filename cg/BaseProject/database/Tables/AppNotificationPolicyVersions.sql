-- Scope  : Base
-- Module : AppNotificationPolicyVersions
-- Final table definition. Source: 42 plus later schema changes.
CREATE TABLE dbo.AppNotificationPolicyVersions
(
    PolicyVersion  VARCHAR(24)   NOT NULL PRIMARY KEY,
    Fingerprint    BINARY(32)    NOT NULL,
    RegisteredUtc  DATETIME2(3)  NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
