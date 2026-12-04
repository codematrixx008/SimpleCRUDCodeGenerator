-- Scope  : Base
-- Module : Roles
-- Final table definition. Source: 46 plus later schema changes.
CREATE TABLE dbo.Roles
(
    Id           INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
    Code         NVARCHAR(30)   NOT NULL CONSTRAINT UQ_Roles_Code UNIQUE,
    Name         NVARCHAR(150)  NOT NULL,
    IsActive     BIT            NOT NULL CONSTRAINT DF_Roles_IsActive DEFAULT(1),
    Description  NVARCHAR(500)  NULL,
    CreatedUtc   DATETIME2(3)   NOT NULL CONSTRAINT DF_Roles_CreatedUtc DEFAULT SYSUTCDATETIME(),
    RowVersion   ROWVERSION     NOT NULL,
    CONSTRAINT CK_Roles_Code CHECK(LEN(LTRIM(RTRIM(Code)))>0),
    CONSTRAINT CK_Roles_Name CHECK(LEN(LTRIM(RTRIM(Name)))>0)
);
GO
