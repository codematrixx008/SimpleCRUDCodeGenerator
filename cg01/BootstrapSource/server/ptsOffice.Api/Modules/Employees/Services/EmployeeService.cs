using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Employees;

/// <summary>
/// Owns Employee write sequencing. One executor transaction covers the notification
/// gate, row lock, references, row persistence, linked Users and notification.
/// The Controller alone retains after-commit activation delivery semantics.
/// </summary>
public sealed class EmployeeService(
    IWriteExecutor executor,
    IEmployeeRepository writes,
    IEmployeeAccountProvisioning accounts,
    IUtilLog? appLog = null) : IEmployeeService
{
    // Read Operations

    public async Task<EmployeePreviewRow?> GetPreviewAsync(int employeeId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeService), nameof(GetPreviewAsync));
        try { return MethodLogScope.Result<EmployeePreviewRow?>(scope, await writes.GetPreviewAsync(employeeId, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<EmployeeDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeService), nameof(GetAsync));
        try { return MethodLogScope.Result<EmployeeDto?>(scope, await writes.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<EmployeeDto> CreateAsync(CreateEmployeeCommand command, int? userId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            ArgumentNullException.ThrowIfNull(command.Changes);
            return MethodLogScope.Result<EmployeeDto>(scope,
                (await SaveCoreAsync(null, command.Changes, null, userId, ct))!);
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<EmployeeDto?> PatchAsync(int id, PatchEmployeeCommand command, int? userId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            ArgumentNullException.ThrowIfNull(command.Changes);
            return MethodLogScope.Result<EmployeeDto?>(scope,
                await SaveCoreAsync(id, command.Changes, command.ExpectedRowVersion, userId, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    private Task<EmployeeDto?> SaveCoreAsync(int? id, EmployeeChanges changes, string? rowVersion,
        int? userId, CancellationToken ct) => executor.ExecuteMasterDataAsync<EmployeeDto?>(async token =>
    {
        // Identical order to legacy EmployeeRepository.Save:
        // lock -> notification gate -> UPDLOCK read -> rowVersion -> references.
        await writes.AuthorizeAsync(userId, token);
        var previous = id.HasValue ? await writes.GetForUpdateAsync(id.Value, token) : null;
        if (id.HasValue)
        {
            if (previous is null) return null;
            if (rowVersion != Convert.ToBase64String(previous.RowVersion))
                throw new ApiProblem(409, "This Employee changed. Reload before saving.",
                    code: "ROW_VERSION_CONFLICT");
        }

        await writes.ValidateReferencesAsync(id, changes, previous, userId, token);
        var saved = id.HasValue
            ? await writes.PatchAsync(id.Value, changes, userId, token)
            : await writes.CreateAsync(changes, userId, token);
        await accounts.SynchronizeAsync(previous, saved, token);
        await writes.NotifyManagerAssignedAsync(previous, saved, userId, token);
        return previous is null
            ? await writes.GetForUpdateAsync(saved.EmployeeId, token)
                ?? throw new InvalidOperationException("The linked Employee was not found.")
            : saved;
    }, ct);

    public async Task<bool> DeleteAsync(int id, int? userId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeService), nameof(DeleteAsync));
        try
        {
            return MethodLogScope.Result<bool>(scope, await executor.ExecuteMasterDataAsync<bool>(async token =>
            {
                await writes.AuthorizeAsync(userId, token);
                return await writes.DeleteAsync(id, token);
            }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
