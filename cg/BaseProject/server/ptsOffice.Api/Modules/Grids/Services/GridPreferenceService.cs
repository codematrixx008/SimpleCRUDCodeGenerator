using System.Text.Json;

namespace ptsOffice.Api.Modules.Grids;

/// <summary>Grid preference use cases with typed command envelopes. Metadata-dependent
/// column validation stays in the repository's existing serializable transaction.</summary>
public sealed class GridPreferenceService(
    IGridPreferenceRepository repository) : IGridPreferenceService
{
    public Task<object> EffectiveAsync(int gridId, int userId, CancellationToken ct) =>
        repository.Effective(gridId, userId, ct);

    public Task<object> SaveAsync(int gridId, int userId, JsonElement body, string? expectedVersion, CancellationToken ct) =>
        repository.Save(new SaveGridPreferenceCommand(gridId, userId, body, expectedVersion), ct);

    public Task<object> ResetAsync(int gridId, int userId, string? expectedVersion, CancellationToken ct) =>
        repository.Reset(new ResetGridPreferenceCommand(gridId, userId, expectedVersion), ct);
}
