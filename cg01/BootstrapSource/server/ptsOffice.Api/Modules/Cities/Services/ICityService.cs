namespace ptsOffice.Api.Modules.Cities;

public interface ICityService
{
    // Read Operations

    Task<CityDto?> GetAsync(int id, CancellationToken ct);

    // Existing write / specialized operations

    Task<CityDto> CreateAsync(CreateCityCommand command, CancellationToken ct);
    Task<CityDto?> PatchAsync(int id, PatchCityCommand command, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
