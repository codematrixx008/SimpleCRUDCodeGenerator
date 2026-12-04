-- Scope  : Base
-- Module : TR_DocumentOperation_Immutable
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_DocumentOperation_Immutable ON dbo.DocumentOperations INSTEAD OF UPDATE,DELETE AS
 THROW 51051,'Document action history is immutable.',1;
GO
