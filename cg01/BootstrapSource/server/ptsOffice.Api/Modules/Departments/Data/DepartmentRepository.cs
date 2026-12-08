using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Departments;

/// <summary>Department SQL projection and persistence; no HTTP request parsing.</summary>
public sealed class DepartmentRepository(DbExecutor db, IUtilLog? appLog = null)
    : IDepartmentRepository
{
    private const string Projection = "Id, Code, Name, IsActive, CityName, CreatedUtc, RowVersion, Category";

    // Read Operations

    public async Task<DepartmentDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentRepository), "Get");
        try
        {
            return MethodLogScope.Result<DepartmentDto?>(scope,
                await db.QuerySingleOrDefaultAsync<DepartmentDto>($"SELECT {Projection} FROM dbo.Department WHERE Id=@Id", new { Id = id }, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Write Operations

    public async Task<DepartmentDto?> GetForUpdateAsync(int id, CancellationToken ct)
    {
        db.EnsureTransaction(masterData: true);
        return await db.QuerySingleOrDefaultAsync<DepartmentDto>($"SELECT {Projection} FROM dbo.Department WITH (UPDLOCK) WHERE Id=@Id", new { Id = id }, ct);
    }

    public Task<DepartmentDto> CreateAsync(DepartmentWrite values, CancellationToken ct) =>
        Save(null, values, ct);

    public Task<DepartmentDto> PatchAsync(int id, DepartmentWrite values, CancellationToken ct) =>
        Save(id, values, ct);

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentRepository), "Delete");
        try
        {
            return MethodLogScope.Result<bool>(scope, await db.ExecuteAsync("DELETE dbo.Department WHERE Id=@Id", new { Id = id }, ct) != 0);
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    private async Task<DepartmentDto> Save(int? id, DepartmentWrite values,
        CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(DepartmentRepository), nameof(Save));
        try
        {
            db.EnsureTransaction(masterData: true);
            var args = new
            {
                Id = id,
                values.Code,
                values.Name,
                values.IsActive,
                values.CityName,
                values.Category
            };
            const string output = "INSERTED.Id, " +
                "INSERTED.Code, INSERTED.Name, INSERTED.IsActive, INSERTED.CityName, INSERTED.CreatedUtc, INSERTED.RowVersion, INSERTED.Category";
            var sql = id.HasValue
                ? $"UPDATE dbo.Department SET Code=@Code, Name=@Name, IsActive=@IsActive, CityName=@CityName, Category=@Category OUTPUT {output} WHERE Id=@Id"
                : $"INSERT dbo.Department(Code, Name, IsActive, CityName, Category) OUTPUT {output} VALUES(@Code, @Name, @IsActive, @CityName, @Category)";
            return MethodLogScope.Result<DepartmentDto>(scope,
                await db.QuerySingleAsync<DepartmentDto>(sql, args, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

}
