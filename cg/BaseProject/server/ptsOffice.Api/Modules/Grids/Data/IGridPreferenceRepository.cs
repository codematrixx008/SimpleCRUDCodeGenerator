namespace ptsOffice.Api.Modules.Grids;

/// <summary>Persistence contract for GridPreference.</summary>
public interface IGridPreferenceRepository
{
    // Read Operations

    Task<object> Effective(int gridId, int? userId, CancellationToken ct);


    // Write Operations

    Task<object> Save(SaveGridPreferenceCommand command, CancellationToken ct);

    Task<object> Reset(ResetGridPreferenceCommand command, CancellationToken ct);
}
