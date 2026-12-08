using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Files;

namespace ptsOffice.Api.Modules.Employees;

/// <summary>
/// Reference authorization only. No file I/O, staging, ownership writes or transaction
/// handling. An existing (unchanged) reference is not re-authorized during PATCH.
/// </summary>
public sealed class EmployeeProfileFileReferenceValidator
{
    public async Task<bool> IsValidAsync(DbExecutionScope db, int? selectedFileId,
        int? priorFileId, int? userId, int? employeeId, FileAssetKind kind)
    {
        // Profile reference code intentionally never accepts generic Document kind.
        var (mime, fileKind) = kind switch
        {
            FileAssetKind.Photo => ("image/%", "photo"),
            FileAssetKind.Resume => ("application/pdf", "resume"),
            _ => throw new ArgumentOutOfRangeException(nameof(kind), kind, "Not an Employee profile file kind.")
        };
        if (selectedFileId == priorFileId || selectedFileId is null) return true;
        if (!userId.HasValue) return false;
        return await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.FileAsset WHERE Id=@File AND IsDeleted=0 AND AssetPurpose='EmployeeProfile' AND MimeType LIKE @Mime
                AND (UploadedByUserId=@UserId OR EXISTS(SELECT 1 FROM dbo.ProfileFileVersions pv WHERE pv.FileAssetId=dbo.FileAsset.Id AND pv.EmployeeId=@CurrentEmployee AND pv.Kind=@FileKind))
            """, new
        {
            File = selectedFileId,
            Mime = mime,
            UserId = userId,
            CurrentEmployee = employeeId,
            FileKind = fileKind
        }) != 0;
    }
}
