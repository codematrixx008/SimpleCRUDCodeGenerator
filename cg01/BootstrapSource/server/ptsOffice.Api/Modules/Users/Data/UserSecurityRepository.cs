using System.Data;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
namespace ptsOffice.Api.Modules.Users;
public sealed class UserSecurityRepository(DbExecutor commands, IUtilLog? appLog = null, Microsoft.Extensions.Options.IOptions<ptsOffice.Api.Configuration.AuthLockoutOptions>? lockout = null, IHttpContextAccessor? context = null) : IUserSecurityRepository
{
    // Read Operations

    public async Task<UserSecurityDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityRepository), "Get");
        try
        {
            var r = await commands.QuerySingleOrDefaultAsync<UserSecurityDto>("""
    SELECT UserId AS Id,IsActive,IsSignInAllowed,Email,
    CAST(CASE WHEN ActivatedUtc IS NULL THEN 0 ELSE 1 END AS bit) IsActivated,ActivatedUtc,CAST(CASE WHEN PasswordHash IS NULL THEN 0 ELSE 1 END AS bit) PasswordSet,
    PasswordChangedUtc,FailedLoginCount,LockedUntilUtc,SecurityVersion AS RowVersion FROM dbo.Users u WHERE UserId=@id
    """, new
            {
                id
            }, ct: ct);
            DateTime? Utc(DateTime? d) => d is null ? null : DateTime.SpecifyKind(d.Value, DateTimeKind.Utc);
            return r is null ? null : r with
            {
                ActivatedUtc = Utc(r.ActivatedUtc),
                PasswordChangedUtc = Utc(r.PasswordChangedUtc),
                LockedUntilUtc = Utc(r.LockedUntilUtc)
            };
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

    // Write Operations

    public async Task<int> Apply(int id, int actor, UserSecurityAction input, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityRepository), nameof(Apply));
        try
        {
            if (input.Action is not ("enable" or "disable" or "unlock" or "revoke-selected" or "revoke-all" or "change-email"))
                throw new ApiProblem(422, "Unsupported security action.");
            if (id == actor && input.Action == "disable")
                throw new ApiProblem(422, "You cannot disable your own operator account.");
            byte[]? version = null;
            if (input.Action is "enable" or "disable" or "change-email")
            {
                try
                {
                    version = Convert.FromBase64String(input.RowVersion ?? "");
                }
                catch (FormatException) { throw new ApiProblem(422, "A valid rowVersion is required."); }
                if (version.Length != 8)
                    throw new ApiProblem(422, "A valid rowVersion is required.");
            }
            var ids = input.SessionIds ?? [];
            if (input.Action == "revoke-selected" && (ids.Length is < 1 or > 100 || ids.Any(x => x <= 0) || ids.Distinct().Count() != ids.Length))
                throw new ApiProblem(422, "Select between1 and100 distinct sessions.");
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                var exists = await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users WHERE UserId=@id", new
                {
                    id
                }, ct: token);
                if (exists == 0)
                    throw new ApiProblem(404, "User not found.");
                if (version is not null && await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users WHERE UserId=@id AND SecurityVersion=@version", new
                {
                    id,
                    version
                }, ct: token) != 1)
                    throw new ApiProblem(409, "This account changed. Refresh before trying again.");
                if (input.Action == "disable" && await commands.ExecuteScalarAsync<int>("""
                    SELECT COUNT(*) FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.Id=ur.RoleId JOIN dbo.Users u ON u.UserId=ur.UserId
                    WHERE u.UserId=@id AND r.Code=N'ADMIN' AND r.IsActive=1 AND u.IsSystemAccount=1 AND u.IsSignInAllowed=1 AND u.IsActive=1
                      AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM dbo.UserRoles other JOIN dbo.Users admin ON admin.UserId=other.UserId
                        WHERE other.RoleId=r.Id AND admin.UserId<>u.UserId AND admin.IsSystemAccount=1 AND admin.IsSignInAllowed=1 AND admin.IsActive=1
                          AND admin.ActivatedUtc IS NOT NULL AND admin.PasswordHash IS NOT NULL);
                    """, new { id }, ct: token) > 0)
                    throw new ApiProblem(409, "Keep at least one active standalone administrator.");
                int changed = 0;
                if (input.Action == "change-email")
                {
                    var email = UserService.NormalizeEmail(input.Email) ?? throw new ApiProblem(422, "Enter the verified account email address.");
                    changed = await commands.ExecuteAsync("UPDATE dbo.Users SET Email=@email WHERE UserId=@id AND (Email IS NULL OR Email COLLATE Latin1_General_100_BIN2<>@email COLLATE Latin1_General_100_BIN2)", new { id, email }, ct: token);
                    if (changed > 0)
                        await commands.ExecuteAsync("""
                            UPDATE dbo.UserSessions SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND RevokedUtc IS NULL;
                            UPDATE dbo.UserPasswordResets SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND ConsumedUtc IS NULL AND RevokedUtc IS NULL;
                            UPDATE dbo.UserAccountActivations SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND ConsumedUtc IS NULL AND RevokedUtc IS NULL;
                            UPDATE dbo.UserRecoveryRequests SET CompletedUtc=SYSUTCDATETIME() WHERE UserId=@id AND CompletedUtc IS NULL;
                            """, new { id }, ct: token);
                }
                else if (input.Action is "enable" or "disable")
                {
                    await commands.ExecuteAsync("UPDATE dbo.Users SET IsActive=@active WHERE UserId=@id", new
                    {
                        id,
                        active = input.Action == "enable"
                    }, ct: token);
                    changed = 1;
                    if (input.Action == "disable")
                        await commands.ExecuteAsync("UPDATE dbo.UserSessions SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND RevokedUtc IS NULL; UPDATE dbo.UserPasswordResets SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND ConsumedUtc IS NULL AND RevokedUtc IS NULL; UPDATE dbo.UserAccountActivations SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND ConsumedUtc IS NULL AND RevokedUtc IS NULL;", new
                        {
                            id
                        }, ct: token);
                }
                else if (input.Action == "unlock")
                {
                    changed = await commands.ExecuteAsync("UPDATE dbo.Users SET FailedLoginCount=0,LockedUntilUtc=NULL WHERE UserId=@id", new
                    {
                        id
                    }, ct: token);
                }
                else
                {
                    if (input.Action == "revoke-selected" && await commands.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserSessions WHERE UserId=@id AND RecordId IN @ids", new
                    {
                        id,
                        ids
                    }, ct: token) != ids.Length)
                        throw new ApiProblem(404, "A selected session is not owned by this user.");
                    changed = await commands.ExecuteAsync("UPDATE dbo.UserSessions SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND RevokedUtc IS NULL AND ExpiresUtc>SYSUTCDATETIME() AND AbsoluteExpiresUtc>SYSUTCDATETIME()" + (input.Action == "revoke-selected" ? " AND RecordId IN @ids" : ""), new
                    {
                        id,
                        ids
                    }, ct: token);
                }
                await commands.ExecuteAsync("INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result) VALUES(@id,@actor,@action,@result)", new
                {
                    id,
                    actor,
                    action = input.Action,
                    result = changed > 0 ? "Succeeded" : "NoChange"
                }, ct: token);
                return changed;
            }, ct);
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

    // Specialized Operations

    public async Task Record(int id, int? actor, string action, string result, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityRepository), nameof(Record));
        try
        {
            await commands.ExecuteAsync("INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result) VALUES(@id,@actor,@action,@result)", new
            {
                id,
                actor,
                action,
                result
            }, ct: ct);
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

    public async Task LoginFailed(string code, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityRepository), nameof(LoginFailed));
        try
        {
            await commands.ExecuteMasterDataAsync(async token =>
            {
                await commands.ExecuteAsync("""
        DECLARE @id int,@outcome nvarchar(20)=N'Failed';
        SELECT @id=UserId,@outcome=CASE WHEN IsActive=0 OR IsSignInAllowed=0 THEN N'Disabled' WHEN ActivatedUtc IS NULL OR PasswordHash IS NULL THEN N'PendingActivation' WHEN LockedUntilUtc>SYSUTCDATETIME() THEN N'Locked' ELSE N'Failed' END FROM dbo.Users WHERE UserCode=@code;
        UPDATE dbo.Users SET FailedLoginCount=CASE WHEN LockedUntilUtc IS NOT NULL THEN 1 ELSE FailedLoginCount+1 END,
          LockedUntilUtc=CASE WHEN (CASE WHEN LockedUntilUtc IS NOT NULL THEN 1 ELSE FailedLoginCount+1 END)>=@threshold THEN DATEADD(minute,@minutes,SYSUTCDATETIME()) ELSE NULL END
        WHERE UserId=@id AND IsActive=1 AND IsSignInAllowed=1 AND ActivatedUtc IS NOT NULL AND PasswordHash IS NOT NULL AND (LockedUntilUtc IS NULL OR LockedUntilUtc<=SYSUTCDATETIME());
        IF @id IS NOT NULL INSERT dbo.UserAccountActivity(TargetUserId,Action,Result,CorrelationId) VALUES(@id,N'Login',@outcome,@correlation);
        INSERT dbo.UserSignInEvents(UserId,Outcome,CorrelationId) VALUES(@id,@outcome,@correlation);
        """, new
                {
                    code,
                    threshold = (lockout?.Value ?? new ptsOffice.Api.Configuration.AuthLockoutOptions()).FailedAttempts,
                    minutes = (lockout?.Value ?? new ptsOffice.Api.Configuration.AuthLockoutOptions()).Minutes,
                    correlation = context?.HttpContext?.TraceIdentifier ?? Guid.NewGuid().ToString("N")
                }, ct: token);
                return true;
            }, ct);
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

    public async Task<PasswordResetIssue> IssueReset(int id, int actor, byte[] hash, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityRepository), nameof(IssueReset));
        try
        {
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                var email = await commands.QuerySingleOrDefaultAsync<string>("SELECT u.Email FROM dbo.Users u WHERE u.UserId=@id AND u.IsActive=1 AND u.IsSignInAllowed=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL", new
                {
                    id
                }, ct: token);
                if (string.IsNullOrWhiteSpace(email))
                    throw new ApiProblem(422, "Password reset requires an active, activated account with an email address.");
                await commands.ExecuteAsync("UPDATE dbo.UserPasswordResets SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND ConsumedUtc IS NULL AND RevokedUtc IS NULL", new
                {
                    id
                }, ct: token);
                var reset = await commands.QuerySingleAsync<PasswordResetIssue>("INSERT dbo.UserPasswordResets(UserId,RecipientEmail,TokenHash,ExpiresUtc) OUTPUT INSERTED.Id,INSERTED.UserId,INSERTED.RecipientEmail VALUES(@id,@email,@hash,DATEADD(minute,30,SYSUTCDATETIME()))", new
                {
                    id,
                    email,
                    hash
                }, ct: token);
                await commands.ExecuteAsync("INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result) VALUES(@id,@actor,N'PasswordResetRequested',N'PendingDelivery')", new
                {
                    id,
                    actor
                }, ct: token);
                return reset;
            }, ct);
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

    public async Task ResetDelivery(int resetId, int id, int actor, bool delivered, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityRepository), nameof(ResetDelivery));
        try
        {
            await commands.ExecuteAsync(async token =>
            {
                await commands.ExecuteAsync("UPDATE dbo.UserPasswordResets SET DeliveryStatus=@status,RevokedUtc=CASE WHEN @status=2 THEN SYSUTCDATETIME() ELSE RevokedUtc END WHERE Id=@resetId; INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result) VALUES(@id,@actor,N'PasswordResetDelivery',@result)", new
                {
                    resetId,
                    id,
                    actor,
                    status = delivered ? 1 : 2,
                    result = delivered ? "Succeeded" : "Failed"
                }, ct: token);
                return true;
            }, ct);
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

    public async Task<bool> ConsumeReset(byte[] hash, string passwordHash, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityRepository), nameof(ConsumeReset));
        try
        {
            return await commands.ExecuteMasterDataAsync<bool>(async token =>
            {
                var id = await commands.QuerySingleOrDefaultAsync<int?>("""
        SELECT r.UserId FROM dbo.UserPasswordResets r WITH(UPDLOCK,HOLDLOCK) JOIN dbo.Users u ON u.UserId=r.UserId 
        WHERE r.TokenHash=@hash AND r.ConsumedUtc IS NULL AND r.RevokedUtc IS NULL AND r.ExpiresUtc>SYSUTCDATETIME() AND r.DeliveryStatus=1
        AND r.RecipientEmail=u.Email AND u.IsActive=1 AND u.IsSignInAllowed=1 AND u.ActivatedUtc IS NOT NULL
        """, new
                {
                    hash
                }, ct: ct);
                if (id is null)
                    return false;
                await commands.ExecuteAsync("""
        UPDATE dbo.Users SET PasswordHash=@passwordHash,PasswordChangedUtc=SYSUTCDATETIME(),FailedLoginCount=0,LockedUntilUtc=NULL WHERE UserId=@id;
        UPDATE dbo.UserPasswordResets SET ConsumedUtc=CASE WHEN TokenHash=@hash THEN SYSUTCDATETIME() ELSE ConsumedUtc END,RevokedUtc=CASE WHEN TokenHash<>@hash THEN SYSUTCDATETIME() ELSE RevokedUtc END WHERE UserId=@id AND ConsumedUtc IS NULL AND RevokedUtc IS NULL;
        UPDATE dbo.UserSessions SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@id AND RevokedUtc IS NULL;
        INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result) VALUES(@id,@id,N'PasswordReset',N'Succeeded');
        """, new
                {
                    id,
                    passwordHash,
                    hash
                }, ct: ct);
                return true;
            }, ct);
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

}
