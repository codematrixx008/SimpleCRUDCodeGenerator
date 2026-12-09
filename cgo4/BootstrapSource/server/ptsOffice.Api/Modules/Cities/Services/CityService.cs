using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Cities;

/// <summary>Typed application write orchestration. The original lock and
/// current-record/error order are preserved; repository owns SQL.</summary>
public sealed class CityService(IWriteExecutor executor, ICityRepository writes,
    IUtilLog? appLog = null) : ICityService
{
    // Read Operations

    public async Task<CityDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(CityService), nameof(GetAsync));
        try { return MethodLogScope.Result<CityDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<CityDto> CreateAsync(CreateCityCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(CityService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<CityDto>(scope, await executor.ExecuteMasterDataAsync<CityDto>(async token =>
            {

                var values = CityWriteRules.Create(command);
                if (!await writes.ParentAllowedAsync(values.StateId, null, token))
                    MasterDataScalarRules.Fail("stateId", "Choose a valid state.");
                return await writes.CreateAsync(values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<CityDto?> PatchAsync(int id, PatchCityCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(CityService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<CityDto?>(scope, await executor.ExecuteMasterDataAsync<CityDto?>(async token =>
            {

                var current = await writes.GetForUpdateAsync(id, token);
                if (current is null) return null;
                var values = CityWriteRules.Patch(current, command);
                if (!await writes.ParentAllowedAsync(values.StateId, current.StateId, token))
                    MasterDataScalarRules.Fail("stateId", "Choose a valid state.");
                return await writes.PatchAsync(id, values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(CityService), nameof(DeleteAsync));
        try { return MethodLogScope.Result<bool>(scope, await writes.DeleteAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
