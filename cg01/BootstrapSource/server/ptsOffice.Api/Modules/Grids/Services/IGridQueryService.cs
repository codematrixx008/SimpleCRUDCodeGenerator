using System.Text.Json;

namespace ptsOffice.Api.Modules.Grids;

/// <summary>
/// Orchestrates validated dynamic GridId requests without owning HTTP, SQL,
/// authorization headers, or stored-procedure mapping.
/// </summary>
public interface IGridQueryService
{
    Task<object> QueryAsync(JsonElement request, int? userId, CancellationToken ct);
    Task<JsonElement> ChooserAsync(int gridId, int? userId, CancellationToken ct);
    Task<JsonElement> DistinctAsync(JsonElement request, int? userId, CancellationToken ct);
    Task<JsonElement> ExportAsync(JsonElement request, int gridId, int? userId, CancellationToken ct);
}
