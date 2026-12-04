namespace ptsOffice.Api.Modules.Countries;

public interface ICountryService
{
    // Read Operations

    Task<CountryDto?> GetAsync(int id, CancellationToken ct);

    // Existing write / specialized operations

    Task<CountryDto> CreateAsync(CreateCountryCommand command, CancellationToken ct);
    Task<CountryDto?> PatchAsync(int id, PatchCountryCommand command, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
