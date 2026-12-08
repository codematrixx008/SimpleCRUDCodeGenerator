using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Skills;
public sealed class SkillRepository(DbExecutor commands, IUtilLog? appLog = null)
    : ISkillRepository
{
    private const string Projection = "Id, Code, Name, IsActive, ApplicationAreasJson";
    // Read Operations

    public async Task<SkillDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(SkillRepository), "Get");
        try
        {

            return MethodLogScope.Result<SkillDto?>(_methodLog, await commands.QuerySingleOrDefaultAsync<SkillDto>($"SELECT {Projection} FROM dbo.Skill WHERE Id=@Id", new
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

    public async Task<SkillDto?> GetForUpdateAsync(int id, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        return await commands.QuerySingleOrDefaultAsync<SkillDto>($"SELECT {Projection} FROM dbo.Skill WITH (UPDLOCK) WHERE Id=@Id", new { Id = id }, ct: ct);
    }

    public Task<SkillDto> CreateAsync(SkillWrite values, CancellationToken ct) =>
        Save(null, values, ct);

    public Task<SkillDto> PatchAsync(int id, SkillWrite values, CancellationToken ct) =>
        Save(id, values, ct);

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(SkillRepository), "Delete");
        try
        {

            return MethodLogScope.Result<bool>(_methodLog, await commands.ExecuteAsync("DELETE dbo.Skill WHERE Id=@Id", new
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

    private async Task<SkillDto> Save(int? id, SkillWrite values, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(SkillRepository), nameof(Save));
        try
        {
            commands.EnsureTransaction(masterData: true);
            var args = new
            {
                Id = id,
                values.Code,
                values.Name,
                values.IsActive,
                values.ApplicationAreasJson
            };
            const string output = "INSERTED.Id, " + "INSERTED.Code, INSERTED.Name, INSERTED.IsActive, INSERTED.ApplicationAreasJson";
            var sql = id.HasValue ? $"UPDATE dbo.Skill SET Code=@Code, Name=@Name, IsActive=@IsActive, ApplicationAreasJson=@ApplicationAreasJson OUTPUT {output} WHERE Id=@Id" : $"INSERT dbo.Skill(Code, Name, IsActive, ApplicationAreasJson) OUTPUT {output} VALUES(@Code, @Name, @IsActive, @ApplicationAreasJson)";
            var saved = await commands.QuerySingleAsync<SkillDto>(sql, args, ct: ct);
            return MethodLogScope.Result<SkillDto>(_methodLog, saved);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
