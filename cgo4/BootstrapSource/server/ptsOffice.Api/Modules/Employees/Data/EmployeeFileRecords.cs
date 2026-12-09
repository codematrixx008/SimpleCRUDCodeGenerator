using Dapper;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Employees;

/// <summary>SQL persistence for employee profile assets; no HTTP or file-stream ownership.</summary>
public sealed class EmployeeFileRecords(DbExecutor commands) : IEmployeeFileRecords
{
    public async Task<bool> IsActiveAccountAsync(int userId, CancellationToken ct)
    {
        var active = await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users WHERE UserId=@UserId AND IsActive=1", new { UserId = userId }, ct: ct);
        return active != 0;
    }

    public async Task<EmployeeFileAsset> RegisterAsync(EmployeeFileRegistration asset, int userId, CancellationToken ct)
    {
        return await commands.QuerySingleAsync<EmployeeFileAsset>("""
                INSERT dbo.FileAsset(StorageKey,OriginalName,MimeType,ByteLength,Sha256,UploadedByUserId,AssetPurpose)
                OUTPUT INSERTED.Id,INSERTED.StorageKey,INSERTED.OriginalName,INSERTED.MimeType,INSERTED.ByteLength
                VALUES(@StorageKey,@OriginalName,@MimeType,@ByteLength,@Sha256,@UserId,'EmployeeProfile')
                """, new
        {
            asset.StorageKey,
            asset.OriginalName,
            asset.MimeType,
            asset.ByteLength,
            asset.Sha256,
            userId
        }, ct: ct);
    }

    public async Task<EmployeeFileAsset?> FindVisibleAsync(
        int id, int userId, bool canViewAll, int[] employeeIds, CancellationToken ct)
    {
        return await commands.QuerySingleOrDefaultAsync<EmployeeFileAsset>("""
            SELECT f.Id,f.StorageKey,f.OriginalName,f.MimeType,f.ByteLength
            FROM dbo.FileAsset f
            WHERE f.Id=@Id AND f.IsDeleted=0 AND f.AssetPurpose='EmployeeProfile'
                AND EXISTS(SELECT 1 FROM dbo.Users WHERE UserId=@UserId AND IsActive=1)
                AND (f.UploadedByUserId=@UserId OR EXISTS(
                    SELECT 1 FROM dbo.Employee e WHERE f.Id IN (e.PhotoFileId,e.ResumeFileId)
                       AND (@All=1 OR e.EmployeeId IN @Owners)) OR EXISTS(SELECT 1 FROM dbo.ProfileFileVersions v WHERE v.FileAssetId=f.Id AND (@All=1 OR v.EmployeeId IN @Owners)))
            """, new
        {
            Id = id,
            UserId = userId,
            All = canViewAll,
            Owners = employeeIds
        }, ct: ct);
    }
}
