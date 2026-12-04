using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Countries;
public sealed class CountryRepository(DbExecutor commands, IUtilLog? appLog = null)
    : ICountryRepository
{
    private const string Projection = "Id, IsoCode, Name, IsActive";
    // Read Operations

    public async Task<CountryDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CountryRepository), "Get");
        try
        {

            return MethodLogScope.Result<CountryDto?>(_methodLog, await commands.QuerySingleOrDefaultAsync<CountryDto>($"SELECT {Projection} FROM dbo.Country WHERE Id=@Id", new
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

    public async Task<CountryDto?> GetForUpdateAsync(int id, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        return await commands.QuerySingleOrDefaultAsync<CountryDto>($"SELECT {Projection} FROM dbo.Country WITH (UPDLOCK) WHERE Id=@Id", new { Id = id }, ct: ct);
    }

    public Task<CountryDto> CreateAsync(CountryWrite values, CancellationToken ct) =>
        Save(null, values, ct);

    public Task<CountryDto> PatchAsync(int id, CountryWrite values, CancellationToken ct) =>
        Save(id, values, ct);

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CountryRepository), "Delete");
        try
        {

            return MethodLogScope.Result<bool>(_methodLog, await commands.ExecuteAsync("DELETE dbo.Country WHERE Id=@Id", new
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

    private async Task<CountryDto> Save(int? id, CountryWrite values, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(CountryRepository), nameof(Save), ("Id", id), ("Operation", id.HasValue ? "Update" : "Insert"));
        try
        {
            commands.EnsureTransaction(masterData: true);
            var args = new
            {
                Id = id,
                values.IsoCode,
                values.Name,
                values.IsActive
            };
            const string output = "INSERTED.Id, " + "INSERTED.IsoCode, INSERTED.Name, INSERTED.IsActive";
            var sql = id.HasValue ? $"UPDATE dbo.Country SET IsoCode=@IsoCode, Name=@Name, IsActive=@IsActive OUTPUT {output} WHERE Id=@Id" : $"INSERT dbo.Country(IsoCode, Name, IsActive) OUTPUT {output} VALUES(@IsoCode, @Name, @IsActive)";
            var saved = await commands.QuerySingleAsync<CountryDto>(sql, args, ct: ct);
            _methodLog?.SetExitContext(("SavedId", saved.Id));
            return MethodLogScope.Result<CountryDto>(_methodLog, saved);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException, ("Id", id), ("Operation", id.HasValue ? "Update" : "Insert"));
            throw;
        }
    }

}
