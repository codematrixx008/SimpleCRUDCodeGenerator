-- Scope  : Base
-- Module : AppNotificationDrafts
CREATE TABLE dbo.AppNotificationDrafts
(
    UserId INT NOT NULL REFERENCES dbo.Users(UserId),
    Content NVARCHAR(MAX) NOT NULL,
    Revision UNIQUEIDENTIFIER NOT NULL,
    UpdatedUtc DATETIME2(3) NOT NULL CONSTRAINT DF_AppNotificationDrafts_Updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_AppNotificationDrafts PRIMARY KEY (UserId, Revision),
    CONSTRAINT CK_AppNotificationDrafts_Content CHECK (ISJSON(Content)=1 AND DATALENGTH(Content)<=32768)
);
GO

CREATE INDEX IX_AppNotificationDrafts_OwnerUpdated ON dbo.AppNotificationDrafts(UserId, UpdatedUtc DESC, Revision);
GO
