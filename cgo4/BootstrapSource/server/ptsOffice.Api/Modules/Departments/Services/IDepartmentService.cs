namespace ptsOffice.Api.Modules.Departments;

/// <summary>Typed Department read and write use cases; no HTTP/SQL types.</summary>
public interface IDepartmentService
{
    // Read Operations

    Task<DepartmentDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<DepartmentDto> CreateAsync(CreateDepartmentCommand command, CancellationToken ct);
    Task<DepartmentDto?> PatchAsync(int id, PatchDepartmentCommand command, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
