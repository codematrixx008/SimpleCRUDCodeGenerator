-- Scope  : Base
-- Module : AppNotificationOutbox
-- Final table definition. Source: 38 plus later schema changes.
CREATE TABLE dbo.AppNotificationOutbox
(
    WorkId                 BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotificationOutbox PRIMARY KEY,
    EventId                UNIQUEIDENTIFIER  NOT NULL CONSTRAINT UQ_AppNotificationOutbox_Event UNIQUE,
    EventType              VARCHAR(48)       NOT NULL,
    UserId                 INT               NOT NULL REFERENCES dbo.Users(UserId),
    OccurredUtc            DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotificationOutbox_Occurred DEFAULT SYSUTCDATETIME(),
    DueUtc                 DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotificationOutbox_Due DEFAULT SYSUTCDATETIME(),
    Status                 VARCHAR(12)       NOT NULL CONSTRAINT DF_AppNotificationOutbox_Status DEFAULT 'Pending',
    Attempts               INT               NOT NULL CONSTRAINT DF_AppNotificationOutbox_Attempts DEFAULT 0,
    LeaseId                UNIQUEIDENTIFIER  NULL,
    LeaseUntilUtc          DATETIME2(3)      NULL,
    CompletedUtc           DATETIME2(3)      NULL,
    EnqueuedUtc            DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotificationOutbox_Enqueued DEFAULT SYSUTCDATETIME(),
    NotificationId         BIGINT            NULL,
    SubscriptionId         BIGINT            NULL,
    RetiredNotificationId  BIGINT            NULL,
    RetiredSubscriptionId  BIGINT            NULL,
    ReminderHistoryId      BIGINT            NULL,
    CONSTRAINT CK_AppNotificationOutbox_Reminder CHECK (ReminderHistoryId IS NULL OR (EventType='BrowserPush' AND ReminderHistoryId>0)),
    CONSTRAINT CK_AppNotificationOutbox_Lease CHECK (
        (Status = 'Processing' AND LeaseId IS NOT NULL AND LeaseUntilUtc IS NOT NULL)
        OR (Status <> 'Processing' AND LeaseId IS NULL AND LeaseUntilUtc IS NULL)),
    CONSTRAINT CK_AppNotificationOutbox_Type CHECK (EventType IN ('InboxChanged','UserPreferencesChanged','BrowserPush')),
    CONSTRAINT CK_AppNotificationOutbox_Status CHECK (Status IN ('Pending','Processing','Sent','Failed','Cancelled')),
    CONSTRAINT FK_AppNotificationOutbox_Recipient FOREIGN KEY(NotificationId,UserId)
        REFERENCES dbo.AppNotificationRecipients(NotificationId,UserId),
    CONSTRAINT FK_AppNotificationOutbox_Subscription FOREIGN KEY(SubscriptionId)
        REFERENCES dbo.AppNotificationPushSubscriptions(SubscriptionId),
    CONSTRAINT CK_AppNotificationOutbox_Channel CHECK (
        (EventType='BrowserPush'
        AND (NotificationId IS NOT NULL OR RetiredNotificationId IS NOT NULL)
        AND (SubscriptionId IS NOT NULL OR RetiredSubscriptionId IS NOT NULL)
        AND ((NotificationId IS NOT NULL AND SubscriptionId IS NOT NULL) OR Status IN ('Sent','Cancelled','Failed')))
        OR (EventType<>'BrowserPush' AND NotificationId IS NULL AND SubscriptionId IS NULL
        AND RetiredNotificationId IS NULL AND RetiredSubscriptionId IS NULL))
);
GO

-- Indexes
CREATE INDEX IX_AppNotificationOutbox_Due ON dbo.AppNotificationOutbox(Status, DueUtc, WorkId) INCLUDE (LeaseUntilUtc, Attempts);
GO

CREATE UNIQUE INDEX UX_AppNotificationOutbox_Subscription ON dbo.AppNotificationOutbox(NotificationId,SubscriptionId,ReminderHistoryId)
        WHERE NotificationId IS NOT NULL AND SubscriptionId IS NOT NULL;
GO
