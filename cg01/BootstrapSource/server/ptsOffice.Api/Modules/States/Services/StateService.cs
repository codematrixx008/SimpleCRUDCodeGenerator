using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.States;

/// <summary>Typed application write orchestration. The original lock and
/// current-record/error order are preserved; repository owns SQL.</summary>
public sealed class StateService(IWriteExecutor executor, IStateRepository writes,
    IUtilLog? appLog = null) : IStateService
{
    // Read Operations

    public async Task<StateDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(StateService), nameof(GetAsync));
        try { return MethodLogScope.Result<StateDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<StateDto> CreateAsync(CreateStateCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(StateService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<StateDto>(scope, await executor.ExecuteMasterDataAsync<StateDto>(async token =>
            {

                var values = StateWriteRules.Create(command);
                if (!await writes.ParentAllowedAsync(values.CountryId, null, token))
                    MasterDataScalarRules.Fail("countryId", "Choose a valid country.");
                return await writes.CreateAsync(values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<StateDto?> PatchAsync(int id, PatchStateCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(StateService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<StateDto?>(scope, await executor.ExecuteMasterDataAsync<StateDto?>(async token =>
            {

                var current = await writes.GetForUpdateAsync(id, token);
                if (current is null) return null;
                var values = StateWriteRules.Patch(current, command);
                if (!await writes.ParentAllowedAsync(values.CountryId, current.CountryId, token))
                    MasterDataScalarRules.Fail("countryId", "Choose a valid country.");
                return await writes.PatchAsync(id, values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(StateService), nameof(DeleteAsync));
        try { return MethodLogScope.Result<bool>(scope, await writes.DeleteAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
