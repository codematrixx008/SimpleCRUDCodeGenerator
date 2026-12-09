-- Scope  : Base
-- Module : UserSignInEvents
-- Final table definition. Source: 50 plus later schema changes.
CREATE TABLE dbo.UserSignInEvents
(
    Id             INT            IDENTITY NOT NULL PRIMARY KEY,
    UserId         INT            NULL REFERENCES dbo.Users(UserId),
    Outcome        NVARCHAR(20)   NOT NULL,
    CorrelationId  NVARCHAR(128)  NOT NULL,
    CreatedUtc     DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

-- Indexes
CREATE INDEX IX_SignIn_Retention ON dbo.UserSignInEvents(CreatedUtc);
GO

CREATE INDEX IX_SignIn_Correlation ON dbo.UserSignInEvents(CorrelationId,CreatedUtc) INCLUDE(UserId,Outcome);
GO
