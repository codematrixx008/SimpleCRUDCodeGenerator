using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.States;

/// <summary>Persistence contract for State.</summary>
/// <remarks>Coordinated writes require the MasterData transaction boundary.</remarks>
public interface IStateRepository
{
    // Read Operations

    Task<StateDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<StateDto?> GetForUpdateAsync(int id, CancellationToken ct);

    Task<StateDto> CreateAsync(StateWrite values, CancellationToken ct);

    Task<StateDto> PatchAsync(int id, StateWrite values, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);


    // Validation Operations

    Task<bool> ParentAllowedAsync(int parentId, int? currentParentId, CancellationToken ct);
}
