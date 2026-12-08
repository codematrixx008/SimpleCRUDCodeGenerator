using System.Security.Cryptography;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Infrastructure.Files;
public enum FileAssetKind
{
    Photo,
    Resume,
    Document
}

public sealed record StagedFile(string StorageKey, string OriginalName, string MimeType, long ByteLength, byte[] Sha256) : IStagedAsset, IAsyncDisposable
{
    private IDisposable? lease;
    internal void Hold(IDisposable value)=>lease=value;
    public ValueTask DisposeAsync(){Interlocked.Exchange(ref lease,null)?.Dispose();return ValueTask.CompletedTask;}
}
public sealed class FileAssetStorage(IConfiguration config, IWebHostEnvironment environment, SqlConnectionFactory connections, ILogger<FileAssetStorage> logger, IUtilLog? appLog = null) : IFileAssetAvailability
{
    public const int MaxBytes = 10 * 1024 * 1024;
    public const int MaxRequestBytes = MaxBytes + 65536;
    internal string DirectoryPath => Path.GetFullPath(config["EmployeeFiles:Directory"] ?? Path.Combine(environment.ContentRootPath, "App_Data", "employee-files"));

    public bool Exists(string storageKey) => ExistingPath(storageKey) is not null;

    public string? ExistingPath(string key)
    {
        using var _methodLog = appLog?.Track(nameof(FileAssetStorage), nameof(ExistingPath));
        try
        {
            if (!Guid.TryParseExact(key, "N", out _))
                return MethodLogScope.Result<string?>(_methodLog, null);
            var path = Path.Combine(DirectoryPath, key);
            return MethodLogScope.Result<string?>(_methodLog, File.Exists(path) && (File.GetAttributes(path)&FileAttributes.ReparsePoint)==0 ? path : null);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<StagedFile> Stage(Stream source, string fileName, FileAssetKind kind, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(FileAssetStorage), nameof(Stage));
        try
        {
            var name = Path.GetFileName(fileName.Replace('\\', '/'));
            if (string.IsNullOrWhiteSpace(name) || name.Length > 260 || name.Any(char.IsControl))
                throw new ApiProblem(422, "Invalid file name.");
            var signature = new byte[8];
            var initial = await source.ReadAtLeastAsync(signature, signature.Length, false, ct);
            var mime = (kind, initial) switch
            {
                (FileAssetKind.Photo or FileAssetKind.Document, >= 8)when signature.AsSpan().SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }) => "image/png",
                (FileAssetKind.Photo or FileAssetKind.Document, >= 3)when signature[0] == 255 && signature[1] == 216 && signature[2] == 255 => "image/jpeg",
                (FileAssetKind.Resume or FileAssetKind.Document, >= 5)when signature.AsSpan(0, 5).SequenceEqual("%PDF-"u8) => "application/pdf",
                _ => throw new ApiProblem(422, "Choose a supported PDF, PNG or JPEG file for this upload.")};
            var key = Guid.NewGuid().ToString("N");
            Directory.CreateDirectory(DirectoryPath);
            var path = Path.Combine(DirectoryPath, key);
            long length = initial;
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            var lease = FileStorageLease.TryAcquire(DirectoryPath,key) ?? throw new IOException("Upload storage is busy.");
            try
            {
                await using var target = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 65536, true);
                hash.AppendData(signature, 0, initial);
                await target.WriteAsync(signature.AsMemory(0, initial), ct);
                var buffer = new byte[65536];
                int read;
                while ((read = await source.ReadAsync(buffer, ct)) != 0)
                {
                    length += read;
                    if (length > MaxBytes)
                        throw new ApiProblem(422, "Choose a file up to 10 MiB.");
                    hash.AppendData(buffer, 0, read);
                    await target.WriteAsync(buffer.AsMemory(0, read), ct);
                }

                var staged=new StagedFile(key,name,mime,length,hash.GetHashAndReset());staged.Hold(lease);
                return MethodLogScope.Result<StagedFile>(_methodLog, staged);
            }
            catch
            {
                Discard(key);
                lease.Dispose();
                throw;
            }
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // If a commit outcome is uncertain, keep the blob until SQL can prove it has no asset row.
    public async Task DiscardUnreferenced(StagedFile file)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(FileAssetStorage), nameof(DiscardUnreferenced));
        try
        {
            try
            {
                await using var db = connections.Create();
                if (await DbCommandAdapter.ForOwnedConnection(db, null, CancellationToken.None, 5).ScalarAsync<int>("SELECT COUNT(*) FROM dbo.FileAsset WHERE StorageKey=@StorageKey", file) == 0)
                    Discard(file.StorageKey);
            }
            catch (Exception ex)
            {
                appLog?.Warning(nameof(FileAssetStorage), nameof(DiscardUnreferenced), "Staged file cleanup needs attention.", ESeverity.Medium, new { errorType = ex.GetType().Name });
                logger.LogWarning("Staged file cleanup will require a retry. {ErrorType}", ex.GetType().Name);
            }
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private void Discard(string key)
    {
        try
        {
            File.Delete(Path.Combine(DirectoryPath, key));
        }
        catch (IOException ex)
        {
            appLog?.Warning(nameof(FileAssetStorage), nameof(DiscardUnreferenced), "Staged file cleanup needs attention.", ESeverity.Medium, new { errorType = ex.GetType().Name });
            logger.LogWarning("Staged file cleanup failed. {ErrorType}", ex.GetType().Name);
        }
        catch (UnauthorizedAccessException ex)
        {
            appLog?.Warning(nameof(FileAssetStorage), nameof(DiscardUnreferenced), "Staged file cleanup needs attention.", ESeverity.Medium, new { errorType = ex.GetType().Name });
            logger.LogWarning("Staged file cleanup was denied. {ErrorType}", ex.GetType().Name);
        }
    }
}
