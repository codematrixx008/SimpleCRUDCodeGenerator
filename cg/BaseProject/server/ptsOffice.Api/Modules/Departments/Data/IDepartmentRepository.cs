namespace ptsOffice.Api.Modules.Departments;

/// <summary>Persistence contract for Department.</summary>
/// <remarks>Coordinated writes require the active DbExecutor transaction.</remarks>
public interface IDepartmentRepository
{
    // Read Operations

    Task<DepartmentDto?> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task<DepartmentDto?> GetForUpdateAsync(int id, CancellationToken ct);

    Task<DepartmentDto> CreateAsync(DepartmentWrite values, CancellationToken ct);

    Task<DepartmentDto> PatchAsync(int id, DepartmentWrite values, CancellationToken ct);

    Task<bool> DeleteAsync(int id, CancellationToken ct);
}
