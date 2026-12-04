using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;

namespace ptsOffice.Api.Services.Logging;

public interface IFallbackFileLogWriter
{
    void Write(ApplicationLog entry, string reason);
    Task WriteAsync(ApplicationLog entry, string reason);
    void Cleanup();
}

public sealed class FallbackFileLogWriter(IHostEnvironment environment, IOptions<UtilLogOptions> options, ApplicationIdentity identity) : IFallbackFileLogWriter
{
    private readonly Lazy<string> scopedDirectory = new(() => Path.GetFullPath(Path.Combine(
        Path.IsPathRooted(options.Value.FallbackDirectory) ? options.Value.FallbackDirectory
            : Path.Combine(environment.ContentRootPath, options.Value.FallbackDirectory), identity.Code)));
    private readonly SemaphoreSlim gate = new(1, 1);
    private readonly string instance = $"{Environment.ProcessId}-{Guid.NewGuid():N}";
    private long lastEmergency;
    private long nextCleanup;

    public void Cleanup()
    {
        var acquired = false;
        try
        {
            acquired = gate.Wait(TimeSpan.FromSeconds(2));
            if (!acquired) return;
            var settings = options.Value;
            var directory = scopedDirectory.Value;
            if (!Directory.Exists(directory)) return;
            var files = new DirectoryInfo(directory).EnumerateFiles("fallback-application-log-*.jsonl").OrderBy(f => f.LastWriteTimeUtc).ToList();
            var total = files.Sum(f => f.Length);
            foreach (var file in files)
                if (file.LastWriteTimeUtc < DateTime.UtcNow.AddDays(-settings.FileRetentionDays) || total > settings.MaxDirectoryBytes)
                { total -= file.Length; file.Delete(); }
        }
        catch { Emergency(); }
        finally { if (acquired) gate.Release(); }
    }

    public void Write(ApplicationLog entry, string reason)
    {
        var acquired = false;
        try
        {
            acquired = gate.Wait(TimeSpan.FromSeconds(2));
            if (!acquired) throw new IOException("Fallback logging is busy.");
            var (path, bytes) = Prepare(entry, reason);
            using var stream = new FileStream(path, FileMode.Append, FileAccess.Write, FileShare.Read);
            stream.Write(bytes);
        }
        catch { Emergency(); }
        finally { if (acquired) gate.Release(); }
    }
    public async Task WriteAsync(ApplicationLog entry, string reason)
    {
        var acquired = false;
        try
        {
            acquired = await gate.WaitAsync(TimeSpan.FromSeconds(2));
            if (!acquired) throw new IOException("Fallback logging is busy.");
            var (path, bytes) = Prepare(entry, reason);
            await using var stream = new FileStream(path, FileMode.Append, FileAccess.Write, FileShare.Read,
                4096, FileOptions.Asynchronous);
            await stream.WriteAsync(bytes);
        }
        catch { Emergency(); }
        finally { if (acquired) gate.Release(); }
    }
    private (string Path, byte[] Bytes) Prepare(ApplicationLog entry, string reason)
    {
        var settings = options.Value;
        var directory = scopedDirectory.Value;
        Directory.CreateDirectory(directory);
        var bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new
        { fallbackCreatedUtc = DateTime.UtcNow, applicationLog = entry with { Application = identity.Code }, databaseLoggingFailure = LogSafety.Text(reason, 512) }) + "\n");
        if (bytes.Length > settings.MaxFileBytes) throw new IOException("Fallback entry exceeds file budget.");
        // Cleanup touches only this feature's files, including previous process instances.
        if (DateTime.UtcNow.Ticks >= nextCleanup)
        {
            foreach (var file in new DirectoryInfo(directory).EnumerateFiles("fallback-application-log-*.jsonl"))
                if (file.LastWriteTimeUtc < DateTime.UtcNow.AddDays(-settings.FileRetentionDays)) file.Delete();
            nextCleanup = DateTime.UtcNow.AddMinutes(1).Ticks;
        }
        var files = new DirectoryInfo(directory).EnumerateFiles("fallback-application-log-*.jsonl").OrderBy(f => f.LastWriteTimeUtc).ToList();
        var total = files.Sum(f => f.Length);
        foreach (var file in files)
        {
            if (total + bytes.Length <= settings.MaxDirectoryBytes) break;
            total -= file.Length;
            file.Delete();
        }
        var prefix = $"fallback-application-log-{DateTime.UtcNow:yyyy-MM-dd}-{instance}";
        for (var part = 0; part < 10000; part++)
        {
            var path = System.IO.Path.Combine(directory, $"{prefix}-{part}.jsonl");
            if (!File.Exists(path) || new FileInfo(path).Length + bytes.Length <= settings.MaxFileBytes) return (path, bytes);
        }
        throw new IOException("Fallback rollover limit reached.");
    }
    private void Emergency()
    {
        var now = DateTime.UtcNow.Ticks;
        if (now < Interlocked.Read(ref lastEmergency)) return;
        Interlocked.Exchange(ref lastEmergency, DateTime.UtcNow.AddMinutes(1).Ticks);
        try { Console.Error.WriteLine($"{identity.Name}: application log persistence unavailable; some diagnostics may be lost."); }
        catch { /* Last destination is best effort. Never log recursively. */ }
    }
}
