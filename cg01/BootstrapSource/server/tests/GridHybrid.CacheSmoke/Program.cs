using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Grids;

var settings = new GridQueryOptions();
Check(settings.IsValid(), "default settings valid");
settings.ExecutionProcedure = "dbo.usp_Unknown";
Check(!settings.IsValid(), "arbitrary procedure rejected");
settings.ExecutionProcedure = "dbo.USP_Grid_Execute";
settings.MaxPageSize = 251;
Check(!settings.IsValid(), "SQL page safety ceiling enforced");
settings.MaxPageSize = 250;
settings.MetadataCache.Enabled = true;
settings.MetadataCache.AbsoluteExpirationSeconds = 1;
settings.MetadataCache.MaximumEntries = 4;
using var cache = new GridMetadataCache(new TestOptionsMonitor(settings));
var version = new GridMetadata(1090, 9900, 99001, null, 1, "Standard", null);
var loads = 0;
GridCatalog Catalog(GridMetadata metadata) => new(metadata, [], [], [], [], []);
async Task<GridCatalog> Load()
{
    Interlocked.Increment(ref loads);
    await Task.Delay(40);
    return Catalog(version);
}
var parallel = Enumerable.Range(0, 16).Select(_ => cache.GetAsync("db-a", version, Load, default));
await Task.WhenAll(parallel);
Check(loads == 1, "same-key concurrent fills coalesced");
await cache.GetAsync("db-a", version, Load, default);
Check(loads == 1, "warm cache hit");
await cache.GetAsync("db-b", version, Load, default);
Check(loads == 2, "database scope isolation");
var changed = version with { SchemaVersion = 2 };
var refreshed = await cache.GetAsync("db-a", changed, () => Task.FromResult(Catalog(changed)), default);
Check(refreshed.Grid.SchemaVersion == 2, "version change loaded separately");
try
{
    await cache.GetAsync("db-c", version, () => Task.FromResult(Catalog(changed)), default);
    throw new Exception("Expected version mismatch rejection");
}
catch (ApiProblem error) when (error.Status == 409) { }
await cache.GetAsync("db-c", version, Load, default);
Check(loads == 3, "failed version fill not cached");
var cancelled = new CancellationTokenSource();
try
{
    await cache.GetAsync("db-d", version, () => { cancelled.Cancel(); return Task.FromResult(Catalog(version)); }, cancelled.Token);
    throw new Exception("Expected cancellation");
}
catch (OperationCanceledException) { }
await cache.GetAsync("db-d", version, Load, default);
Check(loads == 4, "cancelled fill not cached");
var specialized = version with { GridId = 1024, ExecutionMode = "Specialized", ExecutionRouteKey = "LiveSpecialized" };
var specialLoads = 0;
Task<GridCatalog> SpecialLoad() { specialLoads++; return Task.FromResult(Catalog(specialized)); }
await cache.GetAsync("db-a", specialized, SpecialLoad, default);
await cache.GetAsync("db-a", specialized, SpecialLoad, default);
Check(specialLoads == 2, "specialized route bypasses shared cache");
await Task.Delay(1100);
await cache.GetAsync("db-a", version, Load, default);
Check(loads == 5, "absolute expiration refreshes");
settings.MetadataCache.Enabled = false;
await cache.GetAsync("db-a", version, Load, default);
Check(loads == 6, "disabled cache performs fresh read");
Console.WriteLine("Grid hybrid cache smoke passed.");

static void Check(bool condition, string description)
{
    if (!condition) throw new InvalidOperationException(description);
    Console.WriteLine("PASS: " + description);
}

sealed class TestOptionsMonitor(GridQueryOptions value) : IOptionsMonitor<GridQueryOptions>
{
    public GridQueryOptions CurrentValue => value;
    public GridQueryOptions Get(string? name) => value;
    public IDisposable? OnChange(Action<GridQueryOptions, string?> listener) => null;
}
