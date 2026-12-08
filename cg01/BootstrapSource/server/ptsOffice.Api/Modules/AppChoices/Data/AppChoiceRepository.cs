using System.Data;
using System.Data.Common;
using Microsoft.Data.SqlClient;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.AppChoices;
public sealed class AppChoiceRepository(DbExecutor commands, IUtilLog? appLog = null)
    : IAppChoiceRepository
{
    private const string Projection = "c.Id, c.GroupId, g.GroupKey, c.ChoiceCode, " + "c.ChoiceName, c.Notes, c.IsActive, c.IsDeleted, c.CreatedDate, c.ModifiedDT";
    private const string Join = " FROM dbo.AppChoices c " + "JOIN dbo.AppChoicesGroups g ON g.Id = c.GroupId ";
    // Read Operations

    public async Task<AppChoiceDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceRepository), "Get");
        try
        {

            var choice = await commands.QuerySingleOrDefaultAsync<AppChoiceDto>("SELECT " + Projection + Join + "WHERE c.Id = @Id AND c.IsDeleted = 0", new
            {
                Id = id
            }, ct: ct);
            if (choice is not null)
                await ReadLabels([choice], ct);
            return MethodLogScope.Result<AppChoiceDto?>(_methodLog, choice);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> ListAsync(int? groupId, string? search, int page, int pageSize, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceRepository), "List");
        try
        {
            var pattern = $"%{search?.Trim() ?? string.Empty}%";
            page = Math.Max(0, page);
            pageSize = Math.Clamp(pageSize, 1, 250);
            const string scope = " WHERE c.IsDeleted = 0 " + "AND (@GroupId IS NULL OR c.GroupId = @GroupId) " + "AND (c.ChoiceName LIKE @Pattern OR c.ChoiceCode LIKE @Pattern) ";
            var args = new
            {
                GroupId = groupId,
                Pattern = pattern,
                Skip = page * pageSize,
                Take = pageSize
            };

            var rows = (await commands.QueryAsync<AppChoiceDto>("SELECT " + Projection + Join + scope + "ORDER BY c.ChoiceName OFFSET @Skip ROWS FETCH NEXT @Take ROWS ONLY", args, ct: ct)).AsList();
            await ReadLabels(rows, ct);
            var count = await commands.ExecuteScalarAsync<int>("SELECT COUNT(*)" + Join + scope, args, ct: ct);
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

    public async Task<AppChoiceOptionsResult> OptionsAsync(AppChoiceOptionsRequest request, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceRepository), "Options");
        try
        {
            var (groupId, currentValue, valueMode) = request;
            if (groupId <= 0)
                throw new ApiProblem(400, "groupId must be a positive integer");
            if (valueMode is not ("name" or "id" or "code"))
                throw new ApiProblem(400, "valueMode must be name, id or code");

            var group = await commands.QuerySingleOrDefaultAsync<int?>("SELECT Id FROM dbo.AppChoicesGroups " + "WHERE Id = @GroupId AND IsDeleted = 0 AND IsActive = 1", new
            {
                GroupId = groupId
            }, ct: ct);
            if (group is null)
                throw new ApiProblem(404, "Choice group not found");
            var choices = (await commands.QueryAsync<AppChoiceDto>("SELECT " + Projection + Join + "WHERE c.GroupId = @GroupId AND g.IsDeleted = 0 AND c.IsDeleted = 0 " + "ORDER BY c.ChoiceName", new
            {
                GroupId = groupId
            }, ct: ct)).AsList();
            await ReadLabels(choices, ct);
            var items = choices.Where(choice => choice.IsActive || (valueMode == "id" ? choice.Id.ToString() : valueMode == "code" ? choice.ChoiceCode : choice.ChoiceName) == currentValue).Select(choice => AppChoiceOptionDto.FromChoice(choice, valueMode));
            return MethodLogScope.Result<AppChoiceOptionsResult>(_methodLog, new AppChoiceOptionsResult(groupId, items));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<object> UsageAsync(int? groupId, string? name, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceRepository), "Usage");
        try
        {

            var used = await IsUsed(groupId, name, ct);
            return MethodLogScope.Result<object>(_methodLog, new
            {
                status = used is null ? "unknown" : used.Value ? "used" : "unused",
                complete = used.HasValue
            });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    public async Task<AppChoiceDto> CreateAsync(CreateAppChoiceCommand input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceRepository), "Create");
        try
        {

            var group = await ResolveGroup(input.GroupId, ct);
            AppChoiceWriteValidator.Validate(input.ChoiceName, input.ChoiceCode, input.Notes);
            var id = await commands.ExecuteScalarAsync<int>("INSERT dbo.AppChoices (GroupId, ChoiceCode, ChoiceName, Notes, IsActive) " + "OUTPUT INSERTED.Id VALUES (@GroupId, @Code, @Name, @Notes, @Active)", new
            {
                GroupId = group.Id,
                Code = input.ChoiceCode!.Trim(),
                Name = input.ChoiceName!.Trim(),
                input.Notes,
                Active = input.IsActive ?? true
            }, ct: ct);
            return MethodLogScope.Result<AppChoiceDto>(_methodLog, (await GetAsync(id, ct))!);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<AppChoiceDto?> PatchAsync(int id, PatchAppChoiceCommand input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceRepository), "Patch");
        try
        {
            return await commands.ExecuteMasterDataAsync<AppChoiceDto?>(async token =>
            {
                var current = await Read(id, ct);
                if (current is null)
                    return MethodLogScope.Result<AppChoiceDto?>(_methodLog, null);
                if (input.GroupId is not null && input.GroupId != current.GroupId)
                    throw ApiProblemFactory.Field("groupId", "Choice group cannot be changed", "VALIDATION_FAILED");
                if (input.ChoiceCode is not null && input.ChoiceCode != current.ChoiceCode)
                    throw ApiProblemFactory.Field("choiceCode", "ChoiceCode is immutable", "VALIDATION_FAILED");
                var name = (input.ChoiceName ?? current.ChoiceName).Trim();
                AppChoiceWriteValidator.Validate(name, current.ChoiceCode, input.Notes);
                await commands.ExecuteAsync("""
                UPDATE dbo.AppChoices SET ChoiceName=@Name,Notes=@Notes,IsActive=@Active,ModifiedDT=SYSUTCDATETIME()
                WHERE Id=@Id AND IsDeleted=0;
                """, new
                {
                    Id = id,
                    Name = name,
                    Notes = input.Notes ?? current.Notes,
                    Active = input.IsActive ?? current.IsActive
                }, ct: ct);
                var saved = await Read(id, ct);
                return MethodLogScope.Result<AppChoiceDto?>(_methodLog, saved);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceRepository), "Delete");
        try
        {
            return await commands.ExecuteMasterDataAsync<bool>(async token =>
            {
                var current = await Read(id, ct);
                if (current is null)
                    return MethodLogScope.Result<bool>(_methodLog, false);
                await RequireUnused(current, ct);
                await commands.ExecuteAsync("""
                UPDATE dbo.AppChoices SET IsDeleted=1,ModifiedDT=SYSUTCDATETIME() WHERE Id=@Id;
                """, new
                {
                    Id = id
                }, ct: ct);
                return MethodLogScope.Result<bool>(_methodLog, true);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private sealed record TranslationRow(int AppChoiceId, string LanguageCode, string DisplayLabel);
    private async Task ReadLabels(IReadOnlyList<AppChoiceDto> choices, CancellationToken ct)
    {
        if (choices.Count == 0)
            return;
        var exists = await commands.ExecuteScalarAsync<int?>("SELECT OBJECT_ID(N'dbo.AppChoiceTranslations', N'U')", ct: ct);
        if (exists is null)
            return;
        var byId = choices.ToDictionary(choice => choice.Id);
        foreach (var choice in choices)
            choice.Labels = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var ids in byId.Keys.Chunk(1000))
        {
            var labels = await commands.QueryAsync<TranslationRow>("""
                SELECT AppChoiceId, LanguageCode, DisplayLabel FROM dbo.AppChoiceTranslations WHERE AppChoiceId IN @Ids
                """, new
            {
                Ids = ids
            }, ct: ct);
            foreach (var label in labels)
                byId[label.AppChoiceId].Labels![label.LanguageCode] = label.DisplayLabel;
        }
    }

    private Task<AppChoiceDto?> Read(int id, CancellationToken ct) => commands.QuerySingleOrDefaultAsync<AppChoiceDto>("SELECT " + Projection + Join + "WHERE c.Id=@Id AND c.IsDeleted=0", new { Id = id }, ct: ct);
    private async Task RequireUnused(AppChoiceDto current, CancellationToken ct)
    {
        if (await IsUsed(current.GroupId, current.ChoiceName, ct) != false)
            throw new ApiProblem(409, "Choice is referenced or usage could not be verified. Deactivate it instead.");
    }

    private async Task<bool?> IsUsed(int? groupId, string? name, CancellationToken ct)
    {
        if (groupId is null or <= 0 || string.IsNullOrWhiteSpace(name))
            return null;
        return await commands.ExecuteScalarAsync<bool?>(
            "dbo.USP_AppChoice_IsUsed",
            new { GroupId = groupId, Name = name },
            commandType: CommandType.StoredProcedure, ct: ct);
    }

    private sealed class ResolvedGroup
    {
        public int Id
        {
            get; set;
        }
    }

    private async Task<ResolvedGroup> ResolveGroup(int? groupId, CancellationToken ct)
    {
        var group = await commands.QuerySingleOrDefaultAsync<ResolvedGroup>("SELECT Id FROM dbo.AppChoicesGroups " + "WHERE IsDeleted = 0 AND IsActive = 1 " + "AND Id = @Id", new
        {
            Id = groupId
        }, ct: ct);
        if (group is null)
            throw new ApiProblem(422, "Valid active choice group required");
        if (groupId is not null && groupId != group.Id)
            throw ApiProblemFactory.Field("groupId", "Choice group identity mismatch", "VALIDATION_FAILED");
        return group;
    }



}
