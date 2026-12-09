-- Scope  : Project
-- Module : Department
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Department
(
    Id          INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Department PRIMARY KEY,
    Code        NVARCHAR(30)   NOT NULL CONSTRAINT UQ_Department_Code UNIQUE,
    Name        NVARCHAR(150)  NOT NULL,
    CityName    NVARCHAR(150)  NULL,
    IsActive    BIT            NOT NULL CONSTRAINT DF_Department_IsActive DEFAULT 1,
    CreatedUtc  DATETIME2(3)   NOT NULL CONSTRAINT DF_Department_CreatedUtc DEFAULT SYSUTCDATETIME(),
    RowVersion  ROWVERSION     NOT NULL,
    Category    NVARCHAR(30)   NULL,
    CONSTRAINT CK_Department_Category CHECK(Category IS NULL OR Category IN(N'operations',N'support',N'management'))
);
GO
