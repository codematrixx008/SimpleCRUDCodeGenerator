-- Scope  : Base
-- Module : AppNotificationSignals
-- Final table definition. Source: 39 plus later schema changes.
CREATE TABLE dbo.AppNotificationSignals
(
    UserId               INT               NOT NULL CONSTRAINT PK_AppNotificationSignals PRIMARY KEY REFERENCES dbo.Users(UserId),
    InboxRevision        UNIQUEIDENTIFIER  NULL,
    PreferencesRevision  UNIQUEIDENTIFIER  NULL
);
GO
