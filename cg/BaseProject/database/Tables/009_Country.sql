-- Scope  : Base
-- Module : Country
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Country
(
    Id        INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Country PRIMARY KEY,
    IsoCode   CHAR(2)        NOT NULL CONSTRAINT UQ_Country_IsoCode UNIQUE,
    Name      NVARCHAR(150)  NOT NULL,
    IsActive  BIT            NOT NULL CONSTRAINT DF_Country_IsActive DEFAULT 1
);
GO
