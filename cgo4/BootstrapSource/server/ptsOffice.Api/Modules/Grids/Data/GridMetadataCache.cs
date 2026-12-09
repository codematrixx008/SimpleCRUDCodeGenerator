using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;

namespace ptsOffice.Api.Modules.Grids;

// Dedicated, bounded cache. Never stores account state, row data, or authorization decisions.
public sealed class GridMetadataCache : IDisposable
{
    private readonly MemoryCache _cache;
    private readonly IOptionsMonitor<GridQueryOptions> _options;
    private readonly SemaphoreSlim[] _locks = Enumerable.Range(0, 64)
        .Select(_ => new SemaphoreSlim(1, 1)).ToArray();

    public GridMetadataCache(IOptionsMonitor<GridQueryOptions> options)
    {
        _options = options;
        _cache = new MemoryCache(new MemoryCacheOptions
        {
            SizeLimit = options.CurrentValue.MetadataCache.MaximumEntries
        });
    }

    internal static string Scope(SqlConnection db, string configuredConnection) => Convert.ToHexString(
        SHA256.HashData(Encoding.UTF8.GetBytes(configuredConnection + "\n" + db.DataSource + "\n" + db.Database)));

    internal async Task<GridCatalog> GetAsync(string scope, GridMetadata version,
        Func<Task<GridCatalog>> load, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        var settings = _options.CurrentValue.MetadataCache;
        if (!settings.Enabled || version.ExecutionMode != "Standard")
            return await load();

        var key = (scope, version.GridId, version.TableId, version.RowIdColumnId, version.SchemaVersion, version.OpenTabId, settings.AbsoluteExpirationSeconds);
        if (_cache.TryGetValue<GridCatalog>(key, out var cached) && cached is not null)
            return cached;

        var gate = _locks[(key.GetHashCode() & int.MaxValue) % _locks.Length];
        await gate.WaitAsync(ct);
        try
        {
            if (_cache.TryGetValue<GridCatalog>(key, out cached) && cached is not null)
                return cached;
            var catalog = await load();
            ct.ThrowIfCancellationRequested();
            // Version or registration changed during the load: reject, do not cache mixed metadata.
            if (catalog.Grid != version)
                throw new ptsOffice.Api.Infrastructure.Http.ApiProblem(409, "Grid metadata changed; retry preference read");
            _cache.Set(key, catalog, new MemoryCacheEntryOptions
            {
                Size = 1,
                AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(settings.AbsoluteExpirationSeconds)
            });
            return catalog;
        }
        finally
        {
            gate.Release();
        }
    }

    public void Dispose()
    {
        _cache.Dispose();
        foreach (var gate in _locks)
            gate.Dispose();
    }
}
