using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Employees;

/// <summary>
/// Account writes are atomic with Employee writes in the caller's SQL session.
/// Activation delivery deliberately remains AFTER successful commit.
/// </summary>
public interface IEmployeeAccountProvisioning
{
    Task SynchronizeAsync(EmployeeDto? prior, EmployeeDto saved, CancellationToken ct);
}
