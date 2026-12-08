using Dapper;
using ptsOffice.Api.Infrastructure.Database;
namespace ptsOffice.Api.Modules.Users;
public sealed class UserRepository(DbExecutor commands, IUtilLog? appLog = null) : IUserRepository
{
    // Read Operations

    public async Task<UserDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserRepository), "Get");
        try
        {
            var row = await commands.QuerySingleOrDefaultAsync<UserDto>("SELECT UserId AS Id,UserCode,DisplayName,Email,IsActive,ActivatedUtc,CreatedUtc FROM dbo.Users WHERE UserId=@id", new
                {
                    id
                }, ct: ct);
            return row is null ? null : row with
            {
                CreatedUtc = DateTime.SpecifyKind(row.CreatedUtc, DateTimeKind.Utc),
                ActivatedUtc = row.ActivatedUtc is { } activated ? DateTime.SpecifyKind(activated, DateTimeKind.Utc) : null
            };
        }
        catch (Exception ex) { trace?.Failed(ex); throw; }
    }

    // Write Operations

    public async Task<UserDto> CreateAsync(CreateUserRequest request, int actorUserId, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserRepository), nameof(CreateAsync));
        try
        {
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                var id = await UserAccountWriter.CreateAsync(commands, request.UserCode!, request.DisplayName!, request.Email, request.IsActive, true, token);
                await commands.ExecuteAsync("INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result) VALUES(@id,@actorUserId,N'UserCreated',N'Succeeded')", new { id, actorUserId }, token);
                var result = await commands.QuerySingleAsync<UserDto>("SELECT UserId AS Id,UserCode,DisplayName,Email,IsActive,ActivatedUtc,CreatedUtc FROM dbo.Users WHERE UserId=@id", new { id }, token);
                return result with { CreatedUtc = DateTime.SpecifyKind(result.CreatedUtc, DateTimeKind.Utc) };
            }, ct);
        }
        catch (Exception ex) { trace?.Failed(ex); throw; }
    }

    // Validation Operations

    public async Task<bool> IsActive(int userId, CancellationToken ct)
    {
        return await commands.ExecuteScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.Users WHERE UserId=@UserId AND IsActive=1;
            """, new
        {
            userId
        }, ct: ct) == 1;
    }

}
