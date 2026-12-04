using Dapper;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.EntityTypes;
public sealed class EntityTypeRepository(DbExecutor commands, IUtilLog? appLog = null) : IEntityTypeRepository
{
    private const string Projection = "entityTypeId, entityTypeCode, entityTypeName, isActive, createdAtUtc, updatedAtUtc";
    // Read Operations

    public async Task<EntityTypeDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EntityTypeRepository), "Get");
        try
        {
            return MethodLogScope.Result<EntityTypeDto?>(_methodLog, await commands.QuerySingleOrDefaultAsync<EntityTypeDto>($"SELECT {Projection} FROM dbo.EntityTypes WHERE entityTypeId = @Id", new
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

    public async Task<IReadOnlyList<EntityTypeDto>> ListAsync(bool activeOnly, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EntityTypeRepository), "List");
        try
        {
            return MethodLogScope.Result<IReadOnlyList<EntityTypeDto>>(_methodLog, (await commands.QueryAsync<EntityTypeDto>($"SELECT {Projection} FROM dbo.EntityTypes WHERE @ActiveOnly = 0 OR isActive = 1 ORDER BY entityTypeId", new
            {
                ActiveOnly = activeOnly
            }, ct: ct)).AsList());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
