-- Scope  : Base
-- Module : TR_Document_FileVersion
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_Document_FileVersion ON dbo.Documents AFTER INSERT,UPDATE AS
BEGIN
 SET NOCOUNT ON;
 INSERT dbo.DocumentFileVersions(DocumentId,FileAssetId,VersionNo,CreatedUtc,CreatedByUserId)
 SELECT i.DocumentId,i.FileAssetId,COALESCE((SELECT MAX(v.VersionNo) FROM dbo.DocumentFileVersions v WITH(UPDLOCK,HOLDLOCK) WHERE v.DocumentId=i.DocumentId),0)+1,
 SYSUTCDATETIME(),COALESCE(i.ModifiedByUserId,i.CreatedByUserId)
 FROM inserted i LEFT JOIN deleted d ON d.DocumentId=i.DocumentId WHERE d.DocumentId IS NULL OR d.FileAssetId<>i.FileAssetId;
END;
GO
