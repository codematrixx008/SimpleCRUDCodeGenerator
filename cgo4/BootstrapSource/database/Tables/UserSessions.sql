-- Scope  : Base
-- Module : UserSessions
-- Final table definition. Source: 29 plus later schema changes.
CREATE TABLE dbo.UserSessions
(
    SessionId           UNIQUEIDENTIFIER  NOT NULL PRIMARY KEY,
    UserId              INT               NOT NULL REFERENCES dbo.Users(UserId),
    CreatedUtc          DATETIME2(3)      NOT NULL DEFAULT SYSUTCDATETIME(),
    ExpiresUtc          DATETIME2(3)      NOT NULL,
    RevokedUtc          DATETIME2(3)      NULL,
    RememberMe          BIT               NOT NULL
        CONSTRAINT DF_UserSessions_RememberMe DEFAULT (0),
    AbsoluteExpiresUtc  DATETIME2(3)      NOT NULL,
    RecordId            INT               IDENTITY(1,1) NOT NULL CONSTRAINT UQ_UserSessions_RecordId UNIQUE,
    DeviceLabel         NVARCHAR(100)     NULL,
    LastActivityUtc     DATETIME2(3)      NULL,
    CONSTRAINT CK_UserSessions_ExpiryWithinAbsoluteLimit
        CHECK (ExpiresUtc <= AbsoluteExpiresUtc)
);
GO

-- Indexes
CREATE INDEX IX_UserSessions_UserId ON dbo.UserSessions(UserId);
GO
