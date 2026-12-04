using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Cities;

/// <summary>Persistence contract for City.</summary>
/// <remarks>Coordinated writes require the MasterData transaction boundary.</remarks>
public interface ICityRepository
{
    // Read Operations

    Task<CityDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<CityDto?> GetForUpdateAsync(int id, CancellationToken ct);

    Task<CityDto> CreateAsync(CityWrite values, CancellationToken ct);

    Task<CityDto> PatchAsync(int id, CityWrite values, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);


    // Validation Operations

    Task<bool> ParentAllowedAsync(int parentId, int? currentParentId, CancellationToken ct);
}
