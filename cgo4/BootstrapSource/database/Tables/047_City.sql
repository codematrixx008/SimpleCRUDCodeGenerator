-- Scope  : Base
-- Module : City
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.City
(
    Id        INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_City PRIMARY KEY,
    StateId   INT            NOT NULL CONSTRAINT FK_City_StateId REFERENCES dbo.State(Id),
    Code      NVARCHAR(30)   NOT NULL,
    Name      NVARCHAR(150)  NOT NULL,
    IsActive  BIT            NOT NULL CONSTRAINT DF_City_IsActive DEFAULT 1,
    CONSTRAINT UQ_City_StateId_Code UNIQUE(StateId,Code)
);
GO
