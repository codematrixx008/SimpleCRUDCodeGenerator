using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Projects;

/// <summary>Bounded, advisory preview cache for one active root. Never used by commit,
/// recovery or authoritative source validation. Watch events are hints, not proof of equality.</summary>
public sealed class WorkspaceFileIndex : IDisposable
{
    private const int MaxEntries = 4000;
    private const long MaxBytes = 32_000_000;
    private readonly object _gate = new();
    private readonly Dictionary<string, Entry> _files = new(StringComparer.Ordinal);
    private string? _root;
    private FileSystemWatcher? _watcher;
    private long _epoch;
    private long _bytes;
    private bool _healthy;
    private bool _disposed;
    private sealed record Stamp(long Length, DateTime WriteTime, DateTime CreationTime);
    private sealed record Entry(Stamp Stamp, WorkspaceSource Source, long Cost);

    internal WorkspaceSource Read(string root, string path, Func<WorkspaceSource> authoritativeRead)
    {
        // Caller must resolve and validate the approved path before cache lookup.
        var before = ReadStamp(path);
        long epoch;
        bool cacheable;
        lock (_gate)
        {
            if (!_disposed && (_root != root || !_healthy)) Start(root);
            cacheable = !_disposed && _healthy && before is not null;
            epoch = _epoch;
            if (cacheable && _files.TryGetValue(path, out var cached) && cached.Stamp == before)
                return Clone(cached.Source);
        }
        var source = authoritativeRead();
        var after = ReadStamp(path);
        if (!cacheable || before != after || source.Bytes is null || source.Bytes.LongLength != after?.Length) return source;
        var cost = source.Bytes.LongLength + 2L * (source.Text?.Length ?? 0);
        if (cost > MaxBytes) return source;
        lock (_gate)
        {
            if (_disposed || !_healthy || _root != root || _epoch != epoch) return source;
            Remove(path);
            if (_files.Count >= MaxEntries || _bytes + cost > MaxBytes) Clear();
            _files[path] = new(before!, Clone(source), cost);
            _bytes += cost;
        }
        return source;
    }

    private static WorkspaceSource Clone(WorkspaceSource source) => source with { Bytes = source.Bytes?.ToArray() };
    private static Stamp? ReadStamp(string path)
    {
        var info = new FileInfo(path);
        return info.Exists ? new(info.Length, info.LastWriteTimeUtc, info.CreationTimeUtc) : null;
    }

    private void Start(string root)
    {
        _healthy = false;
        var previous = _watcher;
        _watcher = null;
        if (previous is not null) ThreadPool.QueueUserWorkItem(_ => previous.Dispose());
        Clear();
        _root = root;
        if (!Directory.Exists(root)) return;
        try
        {
            var watcher = new FileSystemWatcher(root)
            {
                IncludeSubdirectories = true,
                NotifyFilter = NotifyFilters.FileName | NotifyFilters.DirectoryName | NotifyFilters.LastWrite | NotifyFilters.Size | NotifyFilters.CreationTime,
                InternalBufferSize = 32 * 1024
            };
            _watcher = watcher;
            watcher.Changed += (_, e) => Invalidate(watcher, e.FullPath);
            watcher.Created += (_, e) => Invalidate(watcher, e.FullPath);
            watcher.Deleted += (_, e) => Invalidate(watcher, e.FullPath);
            watcher.Renamed += (_, e) => { Invalidate(watcher, e.OldFullPath); Invalidate(watcher, e.FullPath); };
            watcher.Error += (_, _) => { lock (_gate) if (ReferenceEquals(_watcher, watcher)) { _healthy = false; Clear(); } };
            watcher.EnableRaisingEvents = true;
            _healthy = true;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or PlatformNotSupportedException or InvalidOperationException)
        {
            var failed = _watcher;
            _watcher = null;
            if (failed is not null) ThreadPool.QueueUserWorkItem(_ => failed.Dispose());
            Clear();
        }
    }

    private void Invalidate(FileSystemWatcher watcher, string path)
    {
        lock (_gate)
        {
            if (!ReferenceEquals(_watcher, watcher)) return;
            // No source artifact may live under these paths. Build and transaction
            // noise must not repeatedly invalidate unrelated source entries.
            var relative = Path.GetRelativePath(_root!, path);
            if (relative.Split(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar).Any(segment =>
                segment.Equals("node_modules", StringComparison.OrdinalIgnoreCase) || segment.Equals(".git", StringComparison.OrdinalIgnoreCase) ||
                segment.Equals(".codegen", StringComparison.OrdinalIgnoreCase) || segment.Equals("bin", StringComparison.OrdinalIgnoreCase) ||
                segment.Equals("obj", StringComparison.OrdinalIgnoreCase) || segment.Equals("dist", StringComparison.OrdinalIgnoreCase) ||
                segment.Equals(".vs", StringComparison.OrdinalIgnoreCase) || segment.Equals("App_Data", StringComparison.OrdinalIgnoreCase))) return;
            _epoch++;
            // Directory renames/deletes invalidate descendants too. Case-insensitive invalidation is conservative.
            var prefix = Path.TrimEndingDirectorySeparator(path) + Path.DirectorySeparatorChar;
            foreach (var key in _files.Keys.Where(key => string.Equals(key, path, StringComparison.OrdinalIgnoreCase) ||
                key.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)).ToArray()) Remove(key);
        }
    }

    internal void InvalidateAll()
    {
        lock (_gate) Clear();
    }

    private void Remove(string path)
    {
        if (_files.Remove(path, out var old)) _bytes -= old.Cost;
    }
    private void Clear() { _epoch++; _files.Clear(); _bytes = 0; }
    public void Dispose()
    {
        FileSystemWatcher? watcher;
        lock (_gate)
        {
            _disposed = true;
            _healthy = false;
            watcher = _watcher;
            _watcher = null;
            Clear();
        }
        watcher?.Dispose();
    }
}
