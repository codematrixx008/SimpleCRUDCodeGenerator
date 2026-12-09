namespace ptsOffice.Api.Modules.Employees;

/// <summary>Profile-file business use cases. Caller identity derives from HTTP claims,
/// never from client-supplied upload metadata.</summary>
public interface IEmployeeFileService
{
    Task<bool> CanUploadAsync(int authenticatedUserId, CancellationToken ct);
    Task<EmployeeFileAsset> RegisterAsync(EmployeeFileRegistration file, int authenticatedUserId, CancellationToken ct);
    Task<EmployeeFileAsset?> FindVisibleAsync(
        int id, int authenticatedUserId, bool canViewAll, int[] employeeIds, CancellationToken ct);
}
