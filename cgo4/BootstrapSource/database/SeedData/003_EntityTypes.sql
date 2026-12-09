-- Scope  : Integration
-- Module : EntityTypes
IF EXISTS (SELECT 1 FROM dbo.EntityTypes WHERE entityTypeId = 102 AND entityTypeCode <> N'EMP')
    THROW 51041, 'Entity type ID 102 is already assigned to another entity type.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.EntityTypes WHERE entityTypeCode = N'EMP')
    INSERT dbo.EntityTypes (entityTypeId, entityTypeCode, entityTypeName, isActive)
    VALUES (102, N'EMP', N'Employee', 1);


GO
