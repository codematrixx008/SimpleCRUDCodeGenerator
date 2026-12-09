-- Scope  : Integration
-- Module : RelatedOwnerFreshSetup
-- Fresh-setup shape checks only. No test rows or business fixtures.
IF NOT EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners WHERE EntityTypeCode=N'EMP' AND EntityTypeId=102 AND AddressDirectory=1)
    THROW 51990, 'Employee owner registration missing', 1;
IF EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners WHERE EntityId IS NOT NULL)
    THROW 51990, 'Fresh setup must not create business owners', 1;
IF NOT EXISTS(SELECT 1 FROM sys.foreign_key_columns f
    JOIN sys.columns c ON c.object_id=f.parent_object_id AND c.column_id=f.parent_column_id
    WHERE f.parent_object_id=OBJECT_ID(N'dbo.Phones') AND f.referenced_object_id=OBJECT_ID(N'dbo.Employee') AND c.name=N'employeeId')
    THROW 51990, 'Employee–Phone direct FK missing', 1;
IF COL_LENGTH(N'dbo.Phones',N'entityTypeId') IS NOT NULL OR COL_LENGTH(N'dbo.Phones',N'entityId') IS NOT NULL
    THROW 51990, 'Phone must retain its direct relationship', 1;
GO
