-- Scope  : Base
-- Module : TimeZoneCatalog
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.TimeZoneCatalog
(
    Id           INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_TimeZoneCatalog PRIMARY KEY,
    IanaId       NVARCHAR(64)   NOT NULL CONSTRAINT UQ_TimeZoneCatalog_IanaId UNIQUE,
    DisplayName  NVARCHAR(150)  NOT NULL,
    IsActive     BIT            NOT NULL CONSTRAINT DF_TimeZoneCatalog_IsActive DEFAULT 1
);
GO
