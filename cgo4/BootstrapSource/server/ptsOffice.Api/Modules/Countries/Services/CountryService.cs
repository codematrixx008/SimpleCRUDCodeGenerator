using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Countries;

/// <summary>Typed application write orchestration. The original lock and
/// current-record/error order are preserved; repository owns SQL.</summary>
public sealed class CountryService(IWriteExecutor executor, ICountryRepository writes,
    IUtilLog? appLog = null) : ICountryService
{
    // Read Operations

    public async Task<CountryDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(CountryService), nameof(GetAsync));
        try { return MethodLogScope.Result<CountryDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<CountryDto> CreateAsync(CreateCountryCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(CountryService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<CountryDto>(scope, await executor.ExecuteMasterDataAsync<CountryDto>(async token =>
            {

                var values = CountryWriteRules.Create(command);
                return await writes.CreateAsync(values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<CountryDto?> PatchAsync(int id, PatchCountryCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(CountryService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<CountryDto?>(scope, await executor.ExecuteMasterDataAsync<CountryDto?>(async token =>
            {

                var current = await writes.GetForUpdateAsync(id, token);
                if (current is null) return null;
                var values = CountryWriteRules.Patch(current, command);
                return await writes.PatchAsync(id, values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(CountryService), nameof(DeleteAsync));
        try { return MethodLogScope.Result<bool>(scope, await writes.DeleteAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
