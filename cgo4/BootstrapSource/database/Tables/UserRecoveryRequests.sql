-- Scope  : Base
-- Module : UserRecoveryRequests
-- Final table definition. Source: 50 plus later schema changes.
CREATE TABLE dbo.UserRecoveryRequests
(
    Id             INT           IDENTITY NOT NULL PRIMARY KEY,
    UserId         INT           NOT NULL REFERENCES dbo.Users(UserId),
    CreatedUtc     DATETIME2(3)  NOT NULL DEFAULT SYSUTCDATETIME(),
    LeaseUntilUtc  DATETIME2(3)  NULL,
    Attempts       INT           NOT NULL DEFAULT(0),
    CompletedUtc   DATETIME2(3)  NULL,
    Delivered      BIT           NOT NULL DEFAULT(0),
    CONSTRAINT CK_Recovery_Attempts CHECK(Attempts BETWEEN 0 AND 3)
);
GO

-- Indexes
CREATE INDEX IX_Recovery_Queue ON dbo.UserRecoveryRequests(CompletedUtc,Attempts,LeaseUntilUtc,Id) INCLUDE(UserId,CreatedUtc);
GO
