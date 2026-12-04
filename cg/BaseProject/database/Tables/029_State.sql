-- Scope  : Base
-- Module : State
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.State
(
    Id         INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_State PRIMARY KEY,
    CountryId  INT            NOT NULL CONSTRAINT FK_State_CountryId REFERENCES dbo.Country(Id),
    Code       NVARCHAR(30)   NOT NULL,
    Name       NVARCHAR(150)  NOT NULL,
    IsActive   BIT            NOT NULL CONSTRAINT DF_State_IsActive DEFAULT 1,
    CONSTRAINT UQ_State_CountryId_Code UNIQUE(CountryId,Code)
);
GO
