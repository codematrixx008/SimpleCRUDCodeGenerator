-- Scope  : Base
-- Module : EntityTypes
-- Final table definition. Source: 09 plus later schema changes.
CREATE TABLE dbo.EntityTypes
(
    entityTypeId    INT                NOT NULL CONSTRAINT PK_EntityTypes PRIMARY KEY,
    entityTypeCode  NVARCHAR(30)       NOT NULL CONSTRAINT UQ_EntityTypes_Code UNIQUE,
    entityTypeName  NVARCHAR(100)      NOT NULL,
    isActive        BIT                NOT NULL,
    createdAtUtc    DATETIMEOFFSET(3)  NOT NULL CONSTRAINT DF_EntityTypes_Created DEFAULT SYSUTCDATETIME(),
    updatedAtUtc    DATETIMEOFFSET(3)  NULL
);
GO
