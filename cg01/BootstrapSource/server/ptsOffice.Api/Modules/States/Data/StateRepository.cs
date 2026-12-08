using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.States;
public sealed class StateRepository(DbExecutor commands, IUtilLog? appLog = null)
    : IStateRepository
{
    private const string Projection = "Id, Code, Name, IsActive, CountryId";
    // Read Operations

    public async Task<StateDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(StateRepository), "Get");
        try
        {

            return MethodLogScope.Result<StateDto?>(_methodLog, await commands.QuerySingleOrDefaultAsync<StateDto>($"SELECT {Projection} FROM dbo.State WHERE Id=@Id", new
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

    public async Task<StateDto?> GetForUpdateAsync(int id, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        return await commands.QuerySingleOrDefaultAsync<StateDto>($"SELECT {Projection} FROM dbo.State WITH (UPDLOCK) WHERE Id=@Id", new { Id = id }, ct: ct);
    }

    public Task<StateDto> CreateAsync(StateWrite values, CancellationToken ct) =>
        Save(null, values, ct);

    public Task<StateDto> PatchAsync(int id, StateWrite values, CancellationToken ct) =>
        Save(id, values, ct);

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(StateRepository), "Delete");
        try
        {

            return MethodLogScope.Result<bool>(_methodLog, await commands.ExecuteAsync("DELETE dbo.State WHERE Id=@Id", new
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
        return await commands.ExecuteScalarAsync<bool>("SELECT CONVERT(bit, CASE WHEN EXISTS(SELECT 1 FROM dbo.Country WITH (HOLDLOCK) WHERE Id=@Id AND (IsActive=1 OR Id=@CurrentParent)) THEN 1 ELSE 0 END)", new { Id = parentId, CurrentParent = currentParentId }, ct: ct);
    }

    private async Task<StateDto> Save(int? id, StateWrite values, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(StateRepository), nameof(Save));
        try
        {
            commands.EnsureTransaction(masterData: true);
            var args = new
            {
                Id = id,
                values.Code,
                values.Name,
                values.IsActive,
                values.CountryId
            };
            const string output = "INSERTED.Id, " + "INSERTED.Code, INSERTED.Name, INSERTED.IsActive, INSERTED.CountryId";
            var sql = id.HasValue ? $"UPDATE dbo.State SET Code=@Code, Name=@Name, IsActive=@IsActive, CountryId=@CountryId OUTPUT {output} WHERE Id=@Id" : $"INSERT dbo.State(Code, Name, IsActive, CountryId) OUTPUT {output} VALUES(@Code, @Name, @IsActive, @CountryId)";
            var saved = await commands.QuerySingleAsync<StateDto>(sql, args, ct: ct);
            return MethodLogScope.Result<StateDto>(_methodLog, saved);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
