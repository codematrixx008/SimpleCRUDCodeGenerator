-- Scope  : Base
-- Module : Users
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.Users
(
    UserId              INT            IDENTITY(1,1) NOT NULL PRIMARY KEY,
    UserCode            NVARCHAR(50)   NOT NULL UNIQUE,
    DisplayName         NVARCHAR(150)  NOT NULL,
    IsActive            BIT            NOT NULL DEFAULT 1,
    CreatedUtc          DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    Email               NVARCHAR(254)  NULL,
    IsSignInAllowed     BIT            NOT NULL CONSTRAINT DF_Users_IsSignInAllowed DEFAULT(1),
    IsSystemAccount     BIT            NOT NULL CONSTRAINT DF_Users_IsSystemAccount DEFAULT(0),
    PasswordHash        NVARCHAR(400)  NULL,
    ActivatedUtc        DATETIME2(3)   NULL,
    FailedLoginCount    INT            NOT NULL CONSTRAINT DF_Users_FailedLoginCount DEFAULT(0),
    LockedUntilUtc      DATETIME2(3)   NULL,
    PasswordChangedUtc  DATETIME2(3)   NULL,
    SecurityVersion     ROWVERSION  NOT NULL
);
GO

