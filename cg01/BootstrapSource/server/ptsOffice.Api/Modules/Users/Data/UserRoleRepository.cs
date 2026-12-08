using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
namespace ptsOffice.Api.Modules.Users;
public sealed class UserRoleRepository(DbExecutor commands, IUtilLog? appLog = null) : IUserRoleRepository
{
    // Relationship Operations

    public async Task<UserRoleDto> Assign(int userId, int roleId, int actor, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserRoleRepository), nameof(Assign));
        try
        {
            if (userId <= 0 || roleId <= 0)
                throw new ApiProblem(422, "Select a valid User and Role.");
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                if (await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users WHERE UserId=@userId", new
                {
                    userId
                }, ct: token) != 1)
                    throw new ApiProblem(404, "User not found.");
                var active = await commands.QuerySingleOrDefaultAsync<bool?>("SELECT IsActive FROM dbo.Roles WHERE Id=@roleId", new
                {
                    roleId
                }, ct: token);
                if (active is null)
                    throw new ApiProblem(404, "Role not found.");
                if (active != true)
                    throw new ApiProblem(422, "Only active Roles can be newly assigned.", new Dictionary<string, string> { { "roleId", "Choose an active Role." } });
                if (await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserRoles WHERE UserId=@userId AND RoleId=@roleId", new
                {
                    userId,
                    roleId
                }, ct: token) != 0)
                    throw new ApiProblem(409, "This Role is already assigned to this User.", new Dictionary<string, string> { { "roleId", "This Role is already assigned." } });
                var saved = await commands.QuerySingleAsync<UserRoleDto>("""
        INSERT dbo.UserRoles(UserId,RoleId,AssignedByUserId) OUTPUT INSERTED.UserRoleId AS Id,INSERTED.UserId,INSERTED.RoleId,INSERTED.AssignedByUserId,INSERTED.AssignedUtc VALUES(@userId,@roleId,@actor);
        INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result,RelatedRoleId,RelatedRoleCode,RelatedRoleName)
        SELECT @userId,@actor,N'RoleAssigned',N'Succeeded',Id,Code,Name FROM dbo.Roles WHERE Id=@roleId;
        """, new
                {
                    userId,
                    roleId,
                    actor
                }, ct: token);
                return saved with
                {
                    AssignedUtc = DateTime.SpecifyKind(saved.AssignedUtc, DateTimeKind.Utc)
                };
            }, ct);
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

    public async Task<int> Remove(int userId, int[] ids, int actor, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserRoleRepository), nameof(Remove));
        try
        {
            if (userId <= 0 || ids is null || ids.Length is < 1 or > 100 || ids.Any(x => x <= 0) || ids.Distinct().Count() != ids.Length)
                throw new ApiProblem(422, "Select between 1 and 100 distinct assignments.");
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                if (await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users WHERE UserId=@userId", new
                {
                    userId
                }, ct: token) != 1)
                    throw new ApiProblem(404, "User not found.");
                if (await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserRoles WHERE UserId=@userId AND UserRoleId IN @ids", new
                {
                    userId,
                    ids
                }, ct: token) != ids.Length)
                    throw new ApiProblem(404, "An assignment was removed or belongs to another User. Refresh the list.");
                if (await commands.ExecuteScalarAsync<int>("""
                    SELECT COUNT(*) FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.Id=ur.RoleId JOIN dbo.Users u ON u.UserId=ur.UserId
                    WHERE ur.UserId=@userId AND ur.UserRoleId IN @ids AND r.Code=N'ADMIN' AND r.IsActive=1
                      AND u.IsSystemAccount=1 AND u.IsSignInAllowed=1 AND u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM dbo.UserRoles other JOIN dbo.Users admin ON admin.UserId=other.UserId
                        WHERE other.RoleId=r.Id AND admin.UserId<>u.UserId AND admin.IsSystemAccount=1 AND admin.IsSignInAllowed=1 AND admin.IsActive=1
                          AND admin.ActivatedUtc IS NOT NULL AND admin.PasswordHash IS NOT NULL);
                    """, new { userId, ids }, ct: token) > 0)
                    throw new ApiProblem(409, "Keep at least one active standalone administrator.");
                await commands.ExecuteAsync("""
        INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result,RelatedRoleId,RelatedRoleCode,RelatedRoleName)
        SELECT @userId,@actor,N'RoleRemoved',N'Succeeded',r.Id,r.Code,r.Name FROM dbo.UserRoles m JOIN dbo.Roles r ON r.Id=m.RoleId WHERE m.UserId=@userId AND m.UserRoleId IN @ids;
        DELETE dbo.UserRoles WHERE UserId=@userId AND UserRoleId IN @ids;
        """, new
                {
                    userId,
                    ids,
                    actor
                }, ct: token);
                return ids.Length;
            }, ct);
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

}
