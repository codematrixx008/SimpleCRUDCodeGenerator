-- Scope  : Project
-- Module : TR_ProfileVersion_Immutable
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_ProfileVersion_Immutable ON dbo.ProfileFileVersions INSTEAD OF UPDATE,DELETE AS
 THROW 51051,'Retained profile versions are immutable.',1;
GO
