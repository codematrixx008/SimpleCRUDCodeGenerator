using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
namespace ptsOffice.Api.Infrastructure.Files;
public sealed record FileCleanupSummary(int Candidates,int Purged,int Skipped,int Failed,bool DryRun,bool Blocked);
/// <summary>A worker-owned cursor prevents a large directory's first page starving later orphan files.</summary>
public sealed class FileCleanupCursor:IDisposable
{
    private IEnumerator<string>? iterator;private string? root;
    internal IEnumerable<string> Next(string directory,int limit)
    {
        if(root!=directory){Dispose();root=directory;}
        iterator??=Directory.EnumerateFiles(directory,"*",SearchOption.TopDirectoryOnly).GetEnumerator();
        for(var i=0;i<limit;i++){if(!iterator.MoveNext()){Dispose();yield break;}yield return iterator.Current;}
    }
    public void Dispose(){iterator?.Dispose();iterator=null;}
}
public sealed class FileAssetCleanupService(IFileAssetCleanupRepository records,FileAssetStorage storage,IOptions<FileCleanupOptions> settings,IUtilLog? appLog=null)
{
    public async Task<FileCleanupSummary> Run(CancellationToken ct,FileCleanupCursor? scan=null)
    {
        await using var trace=appLog is null?null:await appLog.TrackAsync(nameof(FileAssetCleanupService), nameof(Run));
        var options=settings.Value;if(!options.Enabled)return new(0,0,0,0,options.DryRun,false);
        var candidates=0;var purged=0;var skipped=0;var failed=0;
        try
        {
            if(!await records.KnownReferences(ct))return new(0,0,0,0,options.DryRun,true);
            var cutoff=DateTime.UtcNow.AddHours(-options.UnlinkedGraceHours);var root=storage.DirectoryPath;
            if(Directory.Exists(root)&&(File.GetAttributes(root)&FileAttributes.ReparsePoint)!=0)return new(0,0,0,0,options.DryRun,true);
            using var local=scan is null?new FileCleanupCursor():null;scan??=local!;
            var rows=await records.Candidates(cutoff,Math.Max(1,options.BatchSize/2),options.MaxAttempts,ct);
            foreach(var item in rows)
            {
                ct.ThrowIfCancellationRequested();candidates++;
                if(!Guid.TryParseExact(item.StorageKey,"N",out _)){skipped++;continue;}
                if(options.DryRun)continue;
                try
                {
                    using var lease=FileStorageLease.TryAcquire(root,item.StorageKey);if(lease is null){skipped++;continue;}
                    var path=Path.Combine(root,item.StorageKey);
                    if(File.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0){skipped++;continue;}
                    var claim=await records.Claim(item.Id,cutoff,options.MaxAttempts,ct);if(claim is null){skipped++;continue;}
                    File.Delete(path);await records.Complete(item.Id,claim.Value,ct);purged++;
                }
                catch(OperationCanceledException)when(ct.IsCancellationRequested){throw;}
                catch(Exception error){trace?.Failed(error);failed++;}
            }
            if(Directory.Exists(root))foreach(var path in scan.Next(root,Math.Max(0,options.BatchSize-rows.Count)))
            {
                ct.ThrowIfCancellationRequested();var key=Path.GetFileName(path);
                if(!Guid.TryParseExact(key,"N",out _)||(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0||File.GetLastWriteTimeUtc(path)>=cutoff)continue;
                // A SQL-backed file is handled only by the claim path, never by this orphan path.
                if(!await records.ProveNoRow(key,ct))continue;candidates++;
                if(options.DryRun)continue;
                try
                {
                    using var lease=FileStorageLease.TryAcquire(root,key);if(lease is null){skipped++;continue;}
                    if(!File.Exists(path)){skipped++;continue;}
                    if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0||File.GetLastWriteTimeUtc(path)>=cutoff||!await records.ProveNoRow(key,ct)){skipped++;continue;}
                    File.Delete(path);purged++;
                }
                catch(OperationCanceledException)when(ct.IsCancellationRequested){throw;}
                catch(Exception error){trace?.Failed(error);failed++;}
            }
            appLog?.Information(nameof(FileAssetCleanupService), nameof(Run),$"File reconciliation: candidates={candidates}, purged={purged}, skipped={skipped}, failed={failed}, dryRun={options.DryRun}.");
            return new(candidates,purged,skipped,failed,options.DryRun,false);
        }
        catch(OperationCanceledException)when(ct.IsCancellationRequested){throw;}
        catch(Exception error){trace?.Failed(error);return new(candidates,purged,skipped,failed+1,options.DryRun,true);}
    }
}
