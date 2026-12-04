using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Cities;
public sealed class CityRepository(DbExecutor commands, IUtilLog? appLog = null)
    : ICityRepository
{
    private const string Projection = "Id, Code, Name, IsActive, StateId";
    // Read Operations

    public async Task<CityDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CityRepository), "Get");
        try
        {

            return MethodLogScope.Result<CityDto?>(_methodLog, await commands.QuerySingleOrDefaultAsync<CityDto>($"SELECT {Projection} FROM dbo.City WHERE Id=@Id", new
            {
                Id = id
            }, ct: ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    public async Task<CityDto?> GetForUpdateAsync(int id, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        return await commands.QuerySingleOrDefaultAsync<CityDto>($"SELECT {Projection} FROM dbo.City WITH (UPDLOCK) WHERE Id=@Id", new { Id = id }, ct: ct);
    }

    public Task<CityDto> CreateAsync(CityWrite values, CancellationToken ct) =>
        Save(null, values, ct);

    public Task<CityDto> PatchAsync(int id, CityWrite values, CancellationToken ct) =>
        Save(id, values, ct);

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CityRepository), "Delete");
        try
        {

            return MethodLogScope.Result<bool>(_methodLog, await commands.ExecuteAsync("DELETE dbo.City WHERE Id=@Id", new
            {
                Id = id
            }, ct: ct) != 0);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Validation Operations

    public async Task<bool> ParentAllowedAsync(int parentId, int? currentParentId,
        CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        return await commands.ExecuteScalarAsync<bool>("SELECT CONVERT(bit, CASE WHEN EXISTS(SELECT 1 FROM dbo.State WITH (HOLDLOCK) WHERE Id=@Id AND (IsActive=1 OR Id=@CurrentParent)) THEN 1 ELSE 0 END)", new { Id = parentId, CurrentParent = currentParentId }, ct: ct);
    }

    private async Task<CityDto> Save(int? id, CityWrite values, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CityRepository), nameof(Save));
        try
        {
            commands.EnsureTransaction(masterData: true);
            var args = new
            {
                Id = id,
                values.Code,
                values.Name,
                values.IsActive,
                values.StateId
            };
            const string output = "INSERTED.Id, " + "INSERTED.Code, INSERTED.Name, INSERTED.IsActive, INSERTED.StateId";
            var sql = id.HasValue ? $"UPDATE dbo.City SET Code=@Code, Name=@Name, IsActive=@IsActive, StateId=@StateId OUTPUT {output} WHERE Id=@Id" : $"INSERT dbo.City(Code, Name, IsActive, StateId) OUTPUT {output} VALUES(@Code, @Name, @IsActive, @StateId)";
            var saved = await commands.QuerySingleAsync<CityDto>(sql, args, ct: ct);
            return MethodLogScope.Result<CityDto>(_methodLog, saved);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
