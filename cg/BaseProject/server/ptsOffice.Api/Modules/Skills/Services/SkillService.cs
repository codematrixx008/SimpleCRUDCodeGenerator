using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Skills;

/// <summary>Typed application write orchestration. The original lock and
/// current-record/error order are preserved; repository owns SQL.</summary>
public sealed class SkillService(IWriteExecutor executor, ISkillRepository writes,
    IUtilLog? appLog = null) : ISkillService
{
    // Read Operations

    public async Task<SkillDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(SkillService), nameof(GetAsync));
        try { return MethodLogScope.Result<SkillDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<SkillDto> CreateAsync(CreateSkillCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(SkillService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<SkillDto>(scope, await executor.ExecuteMasterDataAsync<SkillDto>(async token =>
            {

                var values = SkillWriteRules.Create(command);
                return await writes.CreateAsync(values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<SkillDto?> PatchAsync(int id, PatchSkillCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(SkillService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<SkillDto?>(scope, await executor.ExecuteMasterDataAsync<SkillDto?>(async token =>
            {

                var current = await writes.GetForUpdateAsync(id, token);
                if (current is null) return null;
                var values = SkillWriteRules.Patch(current, command);
                return await writes.PatchAsync(id, values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(SkillService), nameof(DeleteAsync));
        try { return MethodLogScope.Result<bool>(scope, await writes.DeleteAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
