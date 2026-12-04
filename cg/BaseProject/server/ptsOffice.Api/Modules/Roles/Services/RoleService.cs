using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Roles;

/// <summary>Typed application write orchestration. The original lock and
/// current-record/error order are preserved; repository owns SQL.</summary>
public sealed class RoleService(IWriteExecutor executor, IRoleRepository writes,
    IUtilLog? appLog = null) : IRoleService
{
    // Read Operations

    public async Task<RoleDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(RoleService), nameof(GetAsync));
        try { return MethodLogScope.Result<RoleDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<RoleDto> CreateAsync(CreateRoleCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(RoleService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<RoleDto>(scope, await executor.ExecuteMasterDataAsync<RoleDto>(async token =>
            {

                var values = RoleWriteRules.Create(command);
                return await writes.CreateAsync(values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<RoleDto?> PatchAsync(int id, PatchRoleCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(RoleService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<RoleDto?>(scope, await executor.ExecuteMasterDataAsync<RoleDto?>(async token =>
            {

                var current = await writes.GetForUpdateAsync(id, token);
                if (current is null) return null;
                // The original Role PATCH calls TryGetProperty before parsing and
                // compares rowVersion before reporting any field errors.
                if (!command.Input.IsObject)
                    throw new InvalidOperationException("The requested operation requires an object JSON value.");
                if (command.ExpectedRowVersion != Convert.ToBase64String(current.RowVersion))
                    throw new ApplicationFailure(ApplicationFailureKind.Conflict,
                        "The role changed. Reload it before saving.", code: "ROW_VERSION_CONFLICT");
                var values = RoleWriteRules.Patch(current, command);
                return await writes.PatchAsync(id, values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(RoleService), nameof(DeleteAsync));
        try { return MethodLogScope.Result<bool>(scope, await writes.DeleteAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
