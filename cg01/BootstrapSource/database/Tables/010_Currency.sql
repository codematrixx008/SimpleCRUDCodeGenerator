-- Scope  : Base
-- Module : Currency
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Currency
(
    Id             INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Currency PRIMARY KEY,
    IsoCode        CHAR(3)        NOT NULL CONSTRAINT UQ_Currency_IsoCode UNIQUE,
    DisplayName    NVARCHAR(100)  NOT NULL,
    Symbol         NVARCHAR(10)   NOT NULL,
    DecimalPlaces  TINYINT        NOT NULL,
    IsActive       BIT            NOT NULL CONSTRAINT DF_Currency_IsActive DEFAULT 1
);
GO
