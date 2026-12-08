using Dapper;
using ptsOffice.Api.Infrastructure.Database;
namespace ptsOffice.Api.Infrastructure.Files;
public sealed record FileCleanupCandidate(int Id,string StorageKey);
public sealed class FileAssetCleanupRepository(DbExecutor commands,IUtilLog? appLog=null) : IFileAssetCleanupRepository
{
    private const string Unlinked="""
        NOT EXISTS(SELECT 1 FROM dbo.Employee e WHERE e.PhotoFileId=f.Id OR e.ResumeFileId=f.Id)
        AND NOT EXISTS(SELECT 1 FROM dbo.Documents d WHERE d.FileAssetId=f.Id)
        AND NOT EXISTS(SELECT 1 FROM dbo.DocumentFileVersions v WHERE v.FileAssetId=f.Id)
        AND NOT EXISTS(SELECT 1 FROM dbo.ProfileFileVersions v WHERE v.FileAssetId=f.Id)
        """;
    // Read Operations

    public async Task<bool> KnownReferences(CancellationToken ct)
    {
        await using var trace=appLog is null?null:await appLog.TrackAsync(nameof(FileAssetCleanupRepository), nameof(KnownReferences));
        var references=await commands.QueryAsync<string>("""
            SELECT SCHEMA_NAME(t.schema_id)+'.'+t.name+'.'+c.name FROM sys.foreign_key_columns fk
            JOIN sys.tables t ON t.object_id=fk.parent_object_id JOIN sys.columns c ON c.object_id=t.object_id AND c.column_id=fk.parent_column_id
            WHERE fk.referenced_object_id=OBJECT_ID('dbo.FileAsset');
            """, ct: ct);
        var known=new HashSet<string>(StringComparer.OrdinalIgnoreCase){"dbo.Employee.PhotoFileId","dbo.Employee.ResumeFileId","dbo.Documents.FileAssetId","dbo.DocumentFileVersions.FileAssetId","dbo.ProfileFileVersions.FileAssetId"};
        return references.ToHashSet(StringComparer.OrdinalIgnoreCase).SetEquals(known);
    }

    public async Task<IReadOnlyList<FileCleanupCandidate>> Candidates(DateTime cutoff,int limit,int attempts,CancellationToken ct)
    {
        await using var trace=appLog is null?null:await appLog.TrackAsync(nameof(FileAssetCleanupRepository), nameof(Candidates));
        return (await commands.QueryAsync<FileCleanupCandidate>($"""
            SELECT TOP(@limit) f.Id,f.StorageKey FROM dbo.FileAsset f
            WHERE f.CreatedUtc<@cutoff AND f.ContentPurgedUtc IS NULL AND f.CleanupAttempts<@attempts
              AND (f.CleanupClaimedUtc IS NULL OR f.CleanupClaimedUtc<DATEADD(minute,-5,SYSUTCDATETIME()))
              AND f.AssetPurpose IN('EmployeeProfile','Document') AND {Unlinked} ORDER BY f.CreatedUtc,f.Id;
            """, new{cutoff,limit,attempts}, ct: ct)).ToArray();
    }

    public async Task<bool> ProveNoRow(string key,CancellationToken ct)
    {
        await using var trace=appLog is null?null:await appLog.TrackAsync(nameof(FileAssetCleanupRepository), nameof(ProveNoRow));
        return await commands.ExecuteMasterDataAsync(async token =>
        {
            var count = await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.FileAsset WITH(UPDLOCK,HOLDLOCK) WHERE StorageKey=@key", new { key }, token, timeoutSeconds: 10);
            return count == 0;
        }, ct);
    }

    // Specialized Operations

    public async Task<Guid?> Claim(int id,DateTime cutoff,int attempts,CancellationToken ct)
    {
        await using var trace=appLog is null?null:await appLog.TrackAsync(nameof(FileAssetCleanupRepository), nameof(Claim));
        return await commands.ExecuteMasterDataAsync<Guid?>(async token =>
        {
            var claim=Guid.NewGuid();
            var result=await commands.QuerySingleOrDefaultAsync<Guid?>($"""
                UPDATE f SET IsDeleted=1,CleanupClaimId=@claim,CleanupClaimedUtc=SYSUTCDATETIME(),CleanupAttempts=CleanupAttempts+1
                OUTPUT INSERTED.CleanupClaimId FROM dbo.FileAsset f
                WHERE f.Id=@id AND f.CreatedUtc<@cutoff AND f.ContentPurgedUtc IS NULL AND f.CleanupAttempts<@attempts
                  AND (f.CleanupClaimedUtc IS NULL OR f.CleanupClaimedUtc<DATEADD(minute,-5,SYSUTCDATETIME()))
                  AND f.AssetPurpose IN('EmployeeProfile','Document') AND {Unlinked};
                """, new{id,cutoff,attempts,claim}, ct: ct);
            return result;
        }, ct);
    }

    public async Task Complete(int id,Guid claim,CancellationToken ct)
    {
        await using var trace=appLog is null?null:await appLog.TrackAsync(nameof(FileAssetCleanupRepository), nameof(Complete));
        await commands.ExecuteAsync("UPDATE dbo.FileAsset SET ContentPurgedUtc=SYSUTCDATETIME() WHERE Id=@id AND CleanupClaimId=@claim AND IsDeleted=1 AND ContentPurgedUtc IS NULL", new{id,claim}, ct: ct);
    }

}
