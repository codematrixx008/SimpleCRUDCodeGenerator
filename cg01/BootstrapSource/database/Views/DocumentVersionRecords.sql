-- Scope  : Base
-- Module : DocumentVersionRecords
-- Final definition from source 51.
CREATE OR ALTER VIEW dbo.DocumentVersionRecords AS
 SELECT v.Id,v.DocumentId,d.EntityTypeId,d.EntityId,v.VersionNo,f.OriginalName,f.MimeType,f.ByteLength,
 v.CreatedUtc,v.CreatedByUserId,CONVERT(bit,CASE WHEN v.Id=(SELECT MAX(x.Id) FROM dbo.DocumentFileVersions x WHERE x.DocumentId=v.DocumentId) THEN 1 ELSE 0 END) AS IsCurrent
 FROM dbo.DocumentFileVersions v JOIN dbo.Documents d ON d.DocumentId=v.DocumentId JOIN dbo.FileAsset f ON f.Id=v.FileAssetId
 WHERE d.IsDeleted=0 AND f.IsDeleted=0 AND f.AssetPurpose='Document';
GO
