using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Departments;

/// <summary>
/// Owns the transactional Department Create/PATCH workflow. The existing
/// MasterDataWrite lock and rowVersion precedence are retained: lock -> load
/// -> compare version -> parse/validate changes -> parameterized SQL -> commit.
/// </summary>
public sealed class DepartmentService(
    IWriteExecutor executor,
    IDepartmentRepository repository,
    IUtilLog? appLog = null) : IDepartmentService
{
    // Read Operations

    public async Task<DepartmentDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentService), nameof(GetAsync));
        try { return MethodLogScope.Result<DepartmentDto?>(scope, await repository.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }


    // Write Operations

    public async Task<DepartmentDto> CreateAsync(CreateDepartmentCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<DepartmentDto>(scope, await executor.ExecuteMasterDataAsync<DepartmentDto>(async token =>
            {
                var values = DepartmentWriteRules.Create(command);
                return await repository.CreateAsync(values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<DepartmentDto?> PatchAsync(int id, PatchDepartmentCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<DepartmentDto?>(scope, await executor.ExecuteMasterDataAsync<DepartmentDto?>(async token =>
            {
                var current = await repository.GetForUpdateAsync(id, token);
                if (current is null) return null;

                // The old JsonElement.TryGetProperty throws on a non-object PATCH
                // after the record is loaded. Keep that ordering until HTTP fixtures
                // justify an explicit API contract improvement.
                if (!command.IsObject)
                    throw new InvalidOperationException("The requested operation requires an object JSON value.");
                if (command.ExpectedRowVersion != Convert.ToBase64String(current.RowVersion))
                    throw new ApplicationFailure(ApplicationFailureKind.Conflict,
                        "The department changed. Reload it before saving.", code: "ROW_VERSION_CONFLICT");

                var values = DepartmentWriteRules.Patch(current, command);
                return await repository.PatchAsync(id, values, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentService), nameof(DeleteAsync));
        try { return MethodLogScope.Result<bool>(scope, await repository.DeleteAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
