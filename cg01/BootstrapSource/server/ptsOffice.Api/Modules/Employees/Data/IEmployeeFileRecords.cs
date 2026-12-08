namespace ptsOffice.Api.Modules.Employees;

/// <summary>
/// Typed application-owned persistence contract for employee profile assets.
/// Ownership scope is derived by the HTTP boundary from authenticated claims.
/// </summary>
public interface IEmployeeFileRecords
{
    Task<bool> IsActiveAccountAsync(int userId, CancellationToken ct);
    Task<EmployeeFileAsset> RegisterAsync(EmployeeFileRegistration asset, int userId, CancellationToken ct);
    Task<EmployeeFileAsset?> FindVisibleAsync(
        int id, int userId, bool canViewAll, int[] employeeIds, CancellationToken ct);
}
