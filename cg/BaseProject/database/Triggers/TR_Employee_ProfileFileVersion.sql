-- Scope  : Project
-- Module : TR_Employee_ProfileFileVersion
-- Final definition from source 51.
CREATE OR ALTER TRIGGER dbo.TR_Employee_ProfileFileVersion ON dbo.Employee AFTER INSERT,UPDATE AS
BEGIN
 SET NOCOUNT ON;
 INSERT dbo.ProfileFileVersions(EmployeeId,Kind,FileAssetId,VersionNo,CreatedUtc,CreatedByUserId)
 SELECT i.EmployeeId,f.Kind,f.Asset,COALESCE((SELECT MAX(v.VersionNo) FROM dbo.ProfileFileVersions v WITH(UPDLOCK,HOLDLOCK) WHERE v.EmployeeId=i.EmployeeId AND v.Kind=f.Kind),0)+1,
 SYSUTCDATETIME(),COALESCE(i.ModifiedByUserId,i.CreatedByUserId)
 FROM inserted i LEFT JOIN deleted d ON d.EmployeeId=i.EmployeeId
 CROSS APPLY(VALUES('photo',i.PhotoFileId,d.PhotoFileId),('resume',i.ResumeFileId,d.ResumeFileId)) f(Kind,Asset,OldAsset)
 WHERE f.Asset IS NOT NULL AND (d.EmployeeId IS NULL OR f.OldAsset IS NULL OR f.OldAsset<>f.Asset);
END;
GO
