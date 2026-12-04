-- Scope  : Base
-- Module : UserPasswordResets
-- Final table definition. Source: 47 plus later schema changes.
CREATE TABLE dbo.UserPasswordResets
(
    Id              INT            IDENTITY(1,1) NOT NULL PRIMARY KEY,
    UserId          INT            NOT NULL REFERENCES dbo.Users(UserId),
    RecipientEmail  NVARCHAR(254)  NOT NULL,
    TokenHash       BINARY(32)     NOT NULL UNIQUE,
    CreatedUtc      DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    ExpiresUtc      DATETIME2(3)   NOT NULL,
    ConsumedUtc     DATETIME2(3)   NULL,
    RevokedUtc      DATETIME2(3)   NULL,
    DeliveryStatus  TINYINT        NOT NULL DEFAULT(0) CHECK(DeliveryStatus IN(0,1,2))
);
GO
