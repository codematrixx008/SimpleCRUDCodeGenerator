-- Scope  : Base
-- Module : AppNotificationRecipients
-- Final table definition. Source: 38 plus later schema changes.
CREATE TABLE dbo.AppNotificationRecipients
(
    NotificationId     BIGINT        NOT NULL REFERENCES dbo.AppNotifications(NotificationId),
    UserId             INT           NOT NULL REFERENCES dbo.Users(UserId),
    ReadUtc            DATETIME2(3)  NULL,
    RowVersion         ROWVERSION    NOT NULL,
    SeenUtc            DATETIME2(3)  NULL,
    ClickedUtc         DATETIME2(3)  NULL,
    ActivatedUtc       DATETIME2(3)  NULL,
    PostponedUntilUtc  DATETIME2(3)  NULL,
    PostponeCount      TINYINT       NOT NULL CONSTRAINT DF_AppNotificationRecipients_PostponeCount DEFAULT 0,
    ResolvedUtc        DATETIME2(3)  NULL,
    ClosedUtc          DATETIME2(3)  NULL,
    ExpiredUtc         DATETIME2(3)  NULL,
    CONSTRAINT PK_AppNotificationRecipients PRIMARY KEY (NotificationId, UserId),
    CONSTRAINT CK_AppNotificationRecipients_Lifecycle CHECK
        ((CASE WHEN ResolvedUtc IS NULL THEN 0 ELSE 1 END + CASE WHEN ClosedUtc IS NULL THEN 0 ELSE 1 END
        + CASE WHEN ExpiredUtc IS NULL THEN 0 ELSE 1 END) <= 1
        AND (ClickedUtc IS NULL OR (SeenUtc IS NOT NULL AND ClickedUtc >= SeenUtc))
        AND PostponeCount <= 10
        AND (PostponedUntilUtc IS NULL OR (PostponeCount > 0 AND ResolvedUtc IS NULL AND ClosedUtc IS NULL AND ExpiredUtc IS NULL)))
);
GO

-- Indexes
CREATE INDEX IX_AppNotificationRecipients_User ON dbo.AppNotificationRecipients(UserId, NotificationId DESC) INCLUDE (ReadUtc);
GO

CREATE INDEX IX_AppNotificationRecipients_Unread ON dbo.AppNotificationRecipients(UserId, NotificationId) INCLUDE (ReadUtc)
        WHERE ReadUtc IS NULL;
GO

CREATE INDEX IX_AppNotificationRecipients_Schedule ON dbo.AppNotificationRecipients(ActivatedUtc,PostponedUntilUtc,NotificationId)
        INCLUDE(UserId,ResolvedUtc,ClosedUtc,ExpiredUtc);
GO
