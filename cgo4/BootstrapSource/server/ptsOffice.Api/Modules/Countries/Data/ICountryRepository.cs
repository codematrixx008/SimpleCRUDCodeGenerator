using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Countries;

/// <summary>Persistence contract for Country.</summary>
/// <remarks>Coordinated writes require the MasterData transaction boundary.</remarks>
public interface ICountryRepository
{
    // Read Operations

    Task<CountryDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<CountryDto?> GetForUpdateAsync(int id, CancellationToken ct);

    Task<CountryDto> CreateAsync(CountryWrite values, CancellationToken ct);

    Task<CountryDto> PatchAsync(int id, CountryWrite values, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
