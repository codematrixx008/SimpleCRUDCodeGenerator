-- Scope  : Integration
-- Module : RelatedEntityOwners
-- Application-owned registration of polymorphic owner rows.
-- Extend with a static UNION ALL branch for each installed business entity.
-- LEFT JOIN retains a registration row with a NULL EntityId when no owners exist.
-- AddressDirectory=1 explicitly opts into the existing authenticated address directory policy.
-- Never construct a table name from a client request or EntityTypes metadata.
CREATE OR ALTER VIEW dbo.RelatedEntityOwners AS
SELECT t.entityTypeId AS EntityTypeId, t.entityTypeCode AS EntityTypeCode,
       CONVERT(nvarchar(64), e.EmployeeId) COLLATE Latin1_General_100_BIN2 AS EntityId,
       CONVERT(nvarchar(300), CONCAT(e.FullName, N' (', e.EmployeeId, N')')) AS DisplayName,
       CONVERT(bit, 1) AS AddressDirectory
FROM dbo.EntityTypes t
LEFT JOIN dbo.Employee e ON 1=1
WHERE t.entityTypeCode=N'EMP' AND t.isActive=1;
GO
