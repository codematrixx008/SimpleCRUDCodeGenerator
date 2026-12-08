-- Scope  : Base
-- Module : AppNotificationHistory
-- Final table definition. Source: 38 plus later schema changes.
CREATE TABLE dbo.AppNotificationHistory
(
    NotificationId   BIGINT            NOT NULL,
    UserId           INT               NOT NULL,
    ActionName       VARCHAR(24)       NOT NULL,
    OccurredUtc      DATETIME2(3)      NOT NULL,
    HistoryId        BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotificationHistory PRIMARY KEY,
    OperationId      UNIQUEIDENTIFIER  NOT NULL CONSTRAINT DF_AppNotificationHistory_Operation DEFAULT NEWID(),
    PostponeMinutes  TINYINT           NULL,
    Note             NVARCHAR(240)     NULL,
    ActorUserId      INT               NULL,
    CONSTRAINT FK_AppNotificationHistory_Recipient FOREIGN KEY (NotificationId, UserId)
        REFERENCES dbo.AppNotificationRecipients(NotificationId, UserId),
    CONSTRAINT CK_AppNotificationHistory_ValidAction CHECK
        (ActionName IN ('Read','Seen','Click','Acknowledge','Close','Postpone','Activate','Wake','Expire','Release','Reminder','Withdraw')
        AND (PostponeMinutes IS NULL OR (ActionName='Postpone' AND PostponeMinutes IN (15,60)))
        AND (Note IS NULL OR (ActionName IN ('Acknowledge','Close','Release','Withdraw') AND LEN(Note)>0)))
);
GO

-- Indexes
CREATE UNIQUE INDEX UX_AppNotificationHistory_Operation ON dbo.AppNotificationHistory(NotificationId,UserId,OperationId);
GO

CREATE INDEX IX_AppNotificationHistory_Recipient ON dbo.AppNotificationHistory(UserId,NotificationId,HistoryId);
GO
