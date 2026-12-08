using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Roles;
public sealed class RoleRepository(DbExecutor commands, IUtilLog? appLog = null)
    : IRoleRepository
{
    private const string Projection = "Id, Code, Name, IsActive, Description, CreatedUtc, RowVersion";
    // Read Operations

    public async Task<RoleDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RoleRepository), "Get");
        try
        {

            var row = await commands.QuerySingleOrDefaultAsync<RoleDto>($"SELECT {Projection} FROM dbo.Roles WHERE Id=@Id", new
            {
                Id = id
            }, ct: ct);
            return MethodLogScope.Result<RoleDto?>(_methodLog, row is null ? null : row with
            {
                CreatedUtc = DateTime.SpecifyKind(row.CreatedUtc, DateTimeKind.Utc)
            });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    public async Task<RoleDto?> GetForUpdateAsync(int id, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        return await commands.QuerySingleOrDefaultAsync<RoleDto>($"SELECT {Projection} FROM dbo.Roles WITH (UPDLOCK) WHERE Id=@Id", new { Id = id }, ct: ct);
    }

    public Task<RoleDto> CreateAsync(RoleWrite values, CancellationToken ct) =>
        Save(null, values, ct);

    public Task<RoleDto> PatchAsync(int id, RoleWrite values, CancellationToken ct) =>
        Save(id, values, ct);

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RoleRepository), "Delete");
        try
        {
            var removed = await commands.ExecuteMasterDataAsync(async token =>
            {
                if (await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Roles WHERE Id=@id AND Code=N'ADMIN'", new { id }, ct: token) > 0)
                    throw new ApiProblem(409, "The ADMIN system role cannot be deleted.");
                if (await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserRoles WHERE RoleId=@id", new
                {
                    id
                }, ct: token) > 0)
                    throw new ApiProblem(409, "Remove existing User assignments before deleting this Role.");
                return await commands.ExecuteAsync("DELETE dbo.Roles WHERE Id=@Id", new
                {
                    Id = id
                }, ct: token) != 0;
            }, ct);
            return MethodLogScope.Result<bool>(_methodLog, removed);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private async Task<RoleDto> Save(int? id, RoleWrite values, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(RoleRepository), nameof(Save));
        try
        {
            commands.EnsureTransaction(masterData: true);
            if (id.HasValue && await commands.ExecuteScalarAsync<int>(
                "SELECT COUNT(*) FROM dbo.Roles WHERE Id=@id AND Code=N'ADMIN'", new { id }, ct: ct) > 0 &&
                (!string.Equals(values.Code, "ADMIN", StringComparison.Ordinal) || !values.IsActive))
                throw new ApiProblem(409, "The ADMIN system role cannot be renamed or deactivated.");
            var args = new
            {
                Id = id,
                values.Code,
                values.Name,
                values.IsActive,
                values.Description
            };
            const string output = "INSERTED.Id, " + "INSERTED.Code, INSERTED.Name, INSERTED.IsActive, INSERTED.Description, INSERTED.CreatedUtc, INSERTED.RowVersion";
            var sql = id.HasValue ? $"UPDATE dbo.Roles SET Code=@Code, Name=@Name, IsActive=@IsActive, Description=@Description OUTPUT {output} WHERE Id=@Id" : $"INSERT dbo.Roles(Code, Name, IsActive, Description) OUTPUT {output} VALUES(@Code, @Name, @IsActive, @Description)";
            var saved = await commands.QuerySingleAsync<RoleDto>(sql, args, ct: ct);
            return MethodLogScope.Result<RoleDto>(_methodLog, saved with
            {
                CreatedUtc = DateTime.SpecifyKind(saved.CreatedUtc, DateTimeKind.Utc)
            });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
