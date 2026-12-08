namespace ptsOffice.Api.Modules.Employees;

/// <summary>Typed Employee use cases; never expose JSON or SQL provider types.</summary>
public interface IEmployeeService
{
    // Read Operations

    Task<EmployeePreviewRow?> GetPreviewAsync(int employeeId, CancellationToken ct);
    Task<EmployeeDto?> GetAsync(int id, CancellationToken ct);

    // Existing write / specialized operations

    Task<EmployeeDto> CreateAsync(CreateEmployeeCommand command, int? userId, CancellationToken ct);
    Task<EmployeeDto?> PatchAsync(int id, PatchEmployeeCommand command, int? userId, CancellationToken ct);
    Task<bool> DeleteAsync(int id, int? userId, CancellationToken ct);
}
