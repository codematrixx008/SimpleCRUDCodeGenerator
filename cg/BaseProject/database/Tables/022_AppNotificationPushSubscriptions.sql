-- Scope  : Base
-- Module : AppNotificationPushSubscriptions
-- Final table definition. Source: 40 plus later schema changes.
CREATE TABLE dbo.AppNotificationPushSubscriptions
(
    SubscriptionId         BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotificationPushSubscriptions PRIMARY KEY,
    EndpointHash           BINARY(32)        NOT NULL CONSTRAINT UX_AppNotificationPushSubscriptions_Endpoint UNIQUE,
    UserId                 INT               NOT NULL REFERENCES dbo.Users(UserId),
    SessionId              UNIQUEIDENTIFIER  NOT NULL,
    ProtectedSubscription  NVARCHAR(3000)    NOT NULL,
    KeyFingerprint         BINARY(32)        NOT NULL,
    UpdatedUtc             DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotificationPushSubscriptions_Updated DEFAULT SYSUTCDATETIME(),
    DisabledUtc            DATETIME2(3)      NULL
);
GO

-- Indexes
CREATE INDEX IX_AppNotificationPushSubscriptions_User ON dbo.AppNotificationPushSubscriptions(UserId,DisabledUtc,SubscriptionId)
        INCLUDE(SessionId);
GO
