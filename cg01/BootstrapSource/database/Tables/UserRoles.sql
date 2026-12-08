-- Scope  : Base
-- Module : UserRoles
-- Final table definition. Source: 48 plus later schema changes.
CREATE TABLE dbo.UserRoles
(
    UserRoleId        INT           IDENTITY(1,1) NOT NULL CONSTRAINT PK_UserRoles PRIMARY KEY,
    UserId            INT           NOT NULL CONSTRAINT FK_UserRoles_Users REFERENCES dbo.Users(UserId),
    RoleId            INT           NOT NULL CONSTRAINT FK_UserRoles_Roles REFERENCES dbo.Roles(Id),
    AssignedByUserId  INT           NOT NULL CONSTRAINT FK_UserRoles_AssignedBy REFERENCES dbo.Users(UserId),
    AssignedUtc       DATETIME2(3)  NOT NULL CONSTRAINT DF_UserRoles_AssignedUtc DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_UserRoles_User_Role UNIQUE(UserId,RoleId)
);
GO

-- Indexes
CREATE INDEX IX_UserRoles_Role ON dbo.UserRoles(RoleId,UserId);
GO
