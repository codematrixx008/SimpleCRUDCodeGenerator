-- Scope  : Project
-- Module : ProfileVersionRecords
-- Final definition from source 51.
CREATE OR ALTER VIEW dbo.ProfileVersionRecords AS
 SELECT v.Id,v.EmployeeId,et.entityTypeId AS EntityTypeId,CONVERT(nvarchar(64),v.EmployeeId) AS EntityId,v.Kind,v.FileAssetId,v.VersionNo,
 f.OriginalName,f.MimeType,v.CreatedUtc,v.CreatedByUserId,
 CONVERT(bit,CASE WHEN v.FileAssetId=CASE v.Kind WHEN 'photo' THEN e.PhotoFileId ELSE e.ResumeFileId END AND v.Id=(SELECT MAX(v2.Id) FROM dbo.ProfileFileVersions v2 WHERE v2.EmployeeId=v.EmployeeId AND v2.Kind=v.Kind) THEN 1 ELSE 0 END) AS IsCurrent
 FROM dbo.ProfileFileVersions v JOIN dbo.FileAsset f ON f.Id=v.FileAssetId JOIN dbo.Employee e ON e.EmployeeId=v.EmployeeId
 JOIN dbo.EntityTypes et ON et.entityTypeCode=N'EMP' AND et.isActive=1 WHERE f.IsDeleted=0 AND f.AssetPurpose='EmployeeProfile';
GO
