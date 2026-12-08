using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Employees;

/// <summary>Persistence contract for Employee.</summary>
/// <remarks>Coordinated writes require the MasterData transaction boundary.</remarks>
public interface IEmployeeRepository
{
    // Read Operations

    Task<EmployeePreviewRow?> GetPreviewAsync(int employeeId, CancellationToken ct);

    Task<EmployeeDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task AuthorizeAsync(int? userId, CancellationToken ct);

    Task<EmployeeDto?> GetForUpdateAsync(int id, CancellationToken ct);

    Task<EmployeeDto> CreateAsync(EmployeeChanges values, int? actor, CancellationToken ct);

    Task<EmployeeDto> PatchAsync(int id, EmployeeChanges values, int? actor, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);


    // Validation Operations

    Task ValidateReferencesAsync(int? id, EmployeeChanges changes, EmployeeDto? current,
        int? userId, CancellationToken ct);


    // Specialized Operations

    Task NotifyManagerAssignedAsync(EmployeeDto? prior, EmployeeDto saved, int? userId,
        CancellationToken ct);
}
