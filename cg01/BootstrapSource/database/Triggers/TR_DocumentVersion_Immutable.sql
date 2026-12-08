-- Scope  : Base
-- Module : TR_DocumentVersion_Immutable
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_DocumentVersion_Immutable ON dbo.DocumentFileVersions INSTEAD OF UPDATE,DELETE AS
 THROW 51051,'Retained file versions are immutable.',1;
GO
