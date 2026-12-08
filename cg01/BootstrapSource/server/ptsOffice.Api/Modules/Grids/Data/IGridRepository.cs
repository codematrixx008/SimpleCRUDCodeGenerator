using System.Text.Json;

namespace ptsOffice.Api.Modules.Grids;

/// <summary>Persistence contract for Grid.</summary>
/// <remarks>GridId JSON protocol; no SQL provider or HTTP types cross this contract.</remarks>
public interface IGridRepository
{
    // Read Operations

    Task<JsonElement> Query(JsonElement request, CancellationToken ct, int? userId = null);

    Task<JsonElement> Chooser(int gridId, CancellationToken ct, int? userId = null);

    Task<JsonElement> Distinct(JsonElement request, CancellationToken ct, int? userId = null);

    Task<JsonElement> Export(JsonElement request, CancellationToken ct, int? userId = null);
}
