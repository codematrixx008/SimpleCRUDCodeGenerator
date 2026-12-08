-- Scope  : Base
-- Module : UserAccountActivity
-- Final table definition. Source: 47 plus later schema changes.
CREATE TABLE dbo.UserAccountActivity
(
    Id               INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_UserAccountActivity PRIMARY KEY,
    TargetUserId     INT            NOT NULL REFERENCES dbo.Users(UserId),
    ActorUserId      INT            NULL REFERENCES dbo.Users(UserId),
    Action           NVARCHAR(60)   NOT NULL,
    Result           NVARCHAR(30)   NOT NULL,
    CreatedUtc       DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    RelatedRoleId    INT            NULL,
    RelatedRoleCode  NVARCHAR(30)   NULL,
    RelatedRoleName  NVARCHAR(150)  NULL,
    CorrelationId    NVARCHAR(128)  NULL
);
GO

-- Indexes
CREATE INDEX IX_UserAccountActivity_Target ON dbo.UserAccountActivity(TargetUserId,CreatedUtc DESC,Id DESC);
GO
