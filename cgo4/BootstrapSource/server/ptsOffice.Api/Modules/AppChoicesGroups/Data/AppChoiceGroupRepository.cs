using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.AppChoicesGroups;
public sealed class AppChoiceGroupRepository(DbExecutor commands, IUtilLog? appLog = null)
    : IAppChoiceGroupRepository
{
    private const string Projection = "Id, GroupKey, GroupName, Notes, IsActive, IsDeleted, CreatedDate, ModifiedDT";
    // Read Operations

    public async Task<AppChoiceGroupDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupRepository), "Get");
        try
        {
            return MethodLogScope.Result<AppChoiceGroupDto?>(_methodLog, await commands.QuerySingleOrDefaultAsync<AppChoiceGroupDto>($"SELECT {Projection} FROM dbo.AppChoicesGroups WHERE Id = @Id AND IsDeleted = 0", new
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

    public async Task<object> ListAsync(string? search, int page, int pageSize, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupRepository), "List");
        try
        {
            page = Math.Max(0, page);
            pageSize = Math.Clamp(pageSize, 1, 250);
            var pattern = $"%{search?.Trim() ?? string.Empty}%";

            var rows = (await commands.QueryAsync<AppChoiceGroupDto>($"SELECT {Projection} FROM dbo.AppChoicesGroups " + "WHERE IsDeleted = 0 AND (GroupName LIKE @Pattern OR GroupKey LIKE @Pattern) " + "ORDER BY GroupName OFFSET @Skip ROWS FETCH NEXT @Take ROWS ONLY", new
            {
                Pattern = pattern,
                Skip = page * pageSize,
                Take = pageSize
            }, ct: ct)).AsList();
            var count = await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppChoicesGroups " + "WHERE IsDeleted = 0 AND (GroupName LIKE @Pattern OR GroupKey LIKE @Pattern)", new
            {
                Pattern = pattern
            }, ct: ct);
            return MethodLogScope.Result<object>(_methodLog, new
            {
                rows,
                totalCount = count,
                hasMore = (page + 1) * pageSize < count
            });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<IReadOnlyList<AppChoiceGroupDto>> AllAsync(CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupRepository), "All");
        try
        {
            return MethodLogScope.Result<IReadOnlyList<AppChoiceGroupDto>>(_methodLog, (await commands.QueryAsync<AppChoiceGroupDto>($"SELECT {Projection} FROM dbo.AppChoicesGroups WHERE IsDeleted = 0 ORDER BY GroupName", ct: ct)).AsList());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<AppChoiceGroupDto?> ByKeyAsync(string key, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupRepository), "ByKey");
        try
        {
            return MethodLogScope.Result<AppChoiceGroupDto?>(_methodLog, await commands.QuerySingleOrDefaultAsync<AppChoiceGroupDto>($"SELECT {Projection} FROM dbo.AppChoicesGroups WHERE GroupKey = @Key AND IsDeleted = 0", new
            {
                Key = key.Trim().ToLowerInvariant()
            }, ct: ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    public async Task<AppChoiceGroupDto> CreateAsync(CreateAppChoiceGroupCommand input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupRepository), "Create");
        try
        {
            var key = input.GroupKey?.Trim().ToLowerInvariant() ?? string.Empty;
            AppChoiceGroupWriteValidator.Validate(input.GroupName, key, input.Notes);
            var id = await commands.ExecuteScalarAsync<int>("INSERT dbo.AppChoicesGroups(GroupKey, GroupName, Notes, IsActive) " + "OUTPUT INSERTED.Id VALUES (@Key, @Name, @Notes, @Active)", new
            {
                Key = key,
                Name = input.GroupName!.Trim(),
                input.Notes,
                Active = input.IsActive ?? true
            }, ct: ct);
            return MethodLogScope.Result<AppChoiceGroupDto>(_methodLog, (await GetAsync(id, ct))!);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<AppChoiceGroupDto?> PatchAsync(int id, PatchAppChoiceGroupCommand input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupRepository), "Patch");
        try
        {
            var current = await GetAsync(id, ct);
            if (current is null)
                return MethodLogScope.Result<AppChoiceGroupDto?>(_methodLog, null);
            if (input.GroupKey is not null && input.GroupKey != current.GroupKey)
                throw ApiProblemFactory.Field("groupKey", "GroupKey is immutable", "VALIDATION_FAILED");
            var name = input.GroupName ?? current.GroupName;
            AppChoiceGroupWriteValidator.Validate(name, current.GroupKey, input.Notes);
            await commands.ExecuteAsync("UPDATE dbo.AppChoicesGroups " + "SET GroupName = @Name, Notes = @Notes, IsActive = @Active, ModifiedDT = SYSUTCDATETIME() " + "WHERE Id = @Id AND IsDeleted = 0", new
            {
                Id = id,
                Name = name.Trim(),
                Notes = input.Notes ?? current.Notes,
                Active = input.IsActive ?? current.IsActive
            }, ct: ct);
            return MethodLogScope.Result<AppChoiceGroupDto?>(_methodLog, await GetAsync(id, ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceGroupRepository), "Delete");
        try
        {

            var children = await commands.ExecuteScalarAsync<int>("SELECT (SELECT COUNT(*) FROM dbo.AppChoices WHERE GroupId = @Id AND IsDeleted = 0) + (SELECT COUNT(*) FROM dbo.AppColumns WHERE ChoiceGroupId = @Id)", new
            {
                Id = id
            }, ct: ct);
            if (children != 0)
                throw new ApiProblem(409, "Group still has Choices or field metadata references");
            return MethodLogScope.Result<bool>(_methodLog, await commands.ExecuteAsync("UPDATE dbo.AppChoicesGroups SET IsDeleted = 1, ModifiedDT = SYSUTCDATETIME() " + "WHERE Id = @Id AND IsDeleted = 0", new
            {
                Id = id
            }, ct: ct) > 0);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
