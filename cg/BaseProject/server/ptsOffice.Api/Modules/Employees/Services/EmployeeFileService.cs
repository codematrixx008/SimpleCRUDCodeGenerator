namespace ptsOffice.Api.Modules.Employees;

/// <summary>Application boundary for Employee profile-file operations.
/// HTTP owns the upload stream, staged-file lease and safe compensation.
/// The existing SQL port enforces active-user and ownership scope.</summary>
public sealed class EmployeeFileService(IEmployeeFileRecords records, IUtilLog? appLog = null) : IEmployeeFileService
{
    public async Task<bool> CanUploadAsync(int authenticatedUserId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeFileService), nameof(CanUploadAsync));
        try { return MethodLogScope.Result<bool>(scope, await records.IsActiveAccountAsync(authenticatedUserId, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<EmployeeFileAsset> RegisterAsync(EmployeeFileRegistration file, int authenticatedUserId, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeFileService), nameof(RegisterAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(file);
            return MethodLogScope.Result<EmployeeFileAsset>(scope, await records.RegisterAsync(file, authenticatedUserId, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<EmployeeFileAsset?> FindVisibleAsync(int id, int authenticatedUserId, bool canViewAll, int[] employeeIds, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeFileService), nameof(FindVisibleAsync));
        try
        {
            return MethodLogScope.Result<EmployeeFileAsset?>(scope,
                await records.FindVisibleAsync(id, authenticatedUserId, canViewAll, employeeIds, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
