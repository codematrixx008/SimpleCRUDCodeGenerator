using System.Text.Json;

namespace ptsOffice.Api.Modules.Grids;

public interface IGridPreferenceService
{
    Task<object> EffectiveAsync(int gridId, int userId, CancellationToken ct);
    Task<object> SaveAsync(int gridId, int userId, JsonElement body, string? expectedVersion, CancellationToken ct);
    Task<object> ResetAsync(int gridId, int userId, string? expectedVersion, CancellationToken ct);
}
