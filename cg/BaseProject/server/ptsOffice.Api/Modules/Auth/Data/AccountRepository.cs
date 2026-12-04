using Dapper;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Auth;
public sealed class AccountRepository(DbExecutor commands, IUtilLog? appLog = null, IHttpContextAccessor? context = null, IConfiguration? configuration = null) : IAccountRepository, IAuthSessionStore
{
    Task<WebSession?> IAuthSessionStore.FindSession(int userId, Guid sessionId, CancellationToken ct, bool recordActivity)
        => FindSession(userId, sessionId, ct, recordActivity);

    Task<DateTime?> IAuthSessionStore.TryRenewSession(WebSession session, DateTime renewalThresholdUtc,
        DateTime candidateUtc, CancellationToken ct)
        => TryRenewSession(session, renewalThresholdUtc, candidateUtc, ct);

    private const string AccountColumns = "u.UserId, u.UserCode, u.DisplayName, u.PasswordHash";
    private const string ActiveAccount = """
        u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
        AND u.IsSignInAllowed=1
        """;
    private const string SignInAccount = ActiveAccount + " AND (u.LockedUntilUtc IS NULL OR u.LockedUntilUtc<=SYSUTCDATETIME())";
    private async Task<IReadOnlyList<AccountRoleDto>> LoadActiveRoles(int userId, CancellationToken ct)
    {
        var roles = await commands.QueryAsync<AccountRoleDto>("""
            SELECT r.Id AS RoleId, r.Code AS RoleCode, r.Name AS RoleName
            FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.Id=ur.RoleId
            WHERE ur.UserId=@userId AND r.IsActive=1 ORDER BY r.Id;
            """, new { userId }, ct);
        return roles.ToArray();
    }

    // Read Operations

    public async Task<Account?> FindLogin(string code, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(FindLogin));
        try
        {

            var account = await commands.QuerySingleOrDefaultAsync<Account>($"SELECT {AccountColumns} FROM dbo.Users u WHERE u.UserCode=@Code AND {SignInAccount}", new
            {
                Code = code
            }, ct: ct);
            return MethodLogScope.Result<Account?>(_methodLog, account is null ? null : account with
            {
                Roles = await LoadActiveRoles(account.UserId, ct)
            });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<int?> FindUserId(string userCode, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(FindUserId));
        try
        {
            return MethodLogScope.Result<int?>(_methodLog, await commands.QuerySingleOrDefaultAsync<int?>("SELECT UserId FROM dbo.Users WHERE UserCode=@UserCode", new
            {
                userCode
            }, ct: ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Specialized Operations

    public async Task<bool> CreateSession(Account account, Guid sessionId, bool rememberMe, DateTime createdUtc, DateTime expiresUtc, DateTime absoluteExpiresUtc, CancellationToken ct, string? deviceLabel = null)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(CreateSession));
        try
        {
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                var inserted = await commands.ExecuteScalarAsync<int>($"""
                INSERT dbo.UserSessions(SessionId, UserId, RememberMe, CreatedUtc, ExpiresUtc, AbsoluteExpiresUtc,DeviceLabel,LastActivityUtc)
                SELECT @SessionId, u.UserId, @RememberMe, @CreatedUtc, @ExpiresUtc, @AbsoluteExpiresUtc,@DeviceLabel,@CreatedUtc FROM dbo.Users u
                WHERE u.UserId=@UserId AND u.PasswordHash=@PasswordHash AND {SignInAccount};
                IF @@ROWCOUNT=1
                BEGIN
                  UPDATE dbo.Users SET FailedLoginCount=0,LockedUntilUtc=NULL WHERE UserId=@UserId;
                  INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result,CorrelationId) VALUES(@UserId,@UserId,N'Login',N'Succeeded',@correlation);
                  INSERT dbo.UserSignInEvents(UserId,Outcome,CorrelationId) VALUES(@UserId,N'Succeeded',@correlation);
                  SELECT 1;
                END ELSE SELECT 0;
                """, new
                {
                    account.UserId,
                    account.PasswordHash,
                    sessionId,
                    rememberMe,
                    createdUtc,
                    expiresUtc,
                    absoluteExpiresUtc,
                    deviceLabel,
                    correlation = context?.HttpContext?.TraceIdentifier ?? Guid.NewGuid().ToString("N")
                }, ct: token);
                return MethodLogScope.Result<bool>(_methodLog, inserted == 1);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task RevokeSession(int userId, Guid sessionId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(RevokeSession));
        try
        {
            await commands.ExecuteMasterDataAsync(async token =>
            {
                await commands.ExecuteAsync("""
                UPDATE dbo.UserSessions SET RevokedUtc=SYSUTCDATETIME()
                WHERE UserId=@UserId AND SessionId=@SessionId AND RevokedUtc IS NULL;
                IF @@ROWCOUNT=1 INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result) VALUES(@UserId,@UserId,N'Logout',N'Succeeded');
                """, new
                {
                    userId,
                    sessionId
                }, ct: token);
                return true;
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<bool> Activate(byte[] hash, string passwordHash, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(Activate));
        try
        {
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                var activated = await commands.ExecuteScalarAsync<int>("""
                DECLARE @ActivationId BIGINT, @UserId INT;
                SELECT @ActivationId=a.ActivationId, @UserId=u.UserId
                FROM dbo.UserAccountActivations a WITH (UPDLOCK,HOLDLOCK)
                JOIN dbo.Users u ON u.UserId=a.UserId
                WHERE a.TokenHash=@Hash AND a.ConsumedUtc IS NULL AND a.RevokedUtc IS NULL
                    AND a.ExpiresUtc>SYSUTCDATETIME() AND a.RecipientEmail=u.Email
                    AND u.ActivatedUtc IS NULL AND u.IsActive=1 AND u.IsSignInAllowed=1;
                IF @ActivationId IS NOT NULL
                BEGIN
                    UPDATE dbo.Users SET PasswordHash=@PasswordHash, ActivatedUtc=SYSUTCDATETIME(),PasswordChangedUtc=SYSUTCDATETIME() WHERE UserId=@UserId;
                    INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result) VALUES(@UserId,@UserId,N'Activation',N'Succeeded');
                    UPDATE dbo.UserAccountActivations SET ConsumedUtc=SYSUTCDATETIME() WHERE ActivationId=@ActivationId;
                END;
                SELECT CASE WHEN @ActivationId IS NULL THEN 0 ELSE 1 END;
                """, new
                {
                    hash,
                    passwordHash
                }, ct: token);
                return MethodLogScope.Result<bool>(_methodLog, activated == 1);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<AccountActivation?> IssueActivation(int userId, byte[] hash, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(IssueActivation));
        try
        {
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                var activation = await commands.QuerySingleOrDefaultAsync<AccountActivation>("""
                DECLARE @TargetUserId INT, @Email NVARCHAR(254);
                SELECT @TargetUserId=u.UserId, @Email=u.Email
                FROM dbo.Users u
                WHERE u.UserId=@UserId AND u.IsSignInAllowed=1 AND u.IsActive=1 AND u.ActivatedUtc IS NULL AND NULLIF(LTRIM(RTRIM(u.Email)),N'') IS NOT NULL;
                IF @TargetUserId IS NOT NULL
                BEGIN
                    UPDATE dbo.UserAccountActivations SET RevokedUtc=SYSUTCDATETIME()
                    WHERE UserId=@TargetUserId AND ConsumedUtc IS NULL AND RevokedUtc IS NULL;
                    INSERT dbo.UserAccountActivations(UserId, RecipientEmail, TokenHash, ExpiresUtc)
                    OUTPUT INSERTED.ActivationId, INSERTED.UserId, INSERTED.RecipientEmail
                    VALUES (@TargetUserId,@Email,@Hash,DATEADD(day,1,SYSUTCDATETIME()));
                END;
                """, new
                {
                    userId,
                    hash
                }, ct: token);
                return MethodLogScope.Result<AccountActivation?>(_methodLog, activation);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task SetDeliveryStatus(long activationId, bool delivered, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(SetDeliveryStatus));
        try
        {
            await commands.ExecuteAsync("""
            UPDATE dbo.UserAccountActivations SET DeliveryStatus=@Status WHERE ActivationId=@ActivationId;
            """, new
            {
                activationId,
                Status = delivered ? 1 : 2
            }, ct: ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<string[]> ActivateDemoAccounts(string hash, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(ActivateDemoAccounts));
        try
        {
            var codes = configuration?.GetSection("Auth:DemoUserCodes").Get<string[]>() ?? [];
            if (codes.Length == 0) return [];
            var accounts = await commands.QueryAsync<string>("""
            UPDATE u SET PasswordHash=@Hash, ActivatedUtc=SYSUTCDATETIME()
            OUTPUT INSERTED.UserCode
            FROM dbo.Users u
            WHERE u.UserCode IN @codes
                AND u.Email=LOWER(u.UserCode)+N'@example.test' AND u.IsSignInAllowed=1 AND u.IsActive=1
                AND u.ActivatedUtc IS NULL AND u.PasswordHash IS NULL;
            """, new
            {
                hash,
                codes
            }, ct: ct);
            return MethodLogScope.Result<string[]>(_methodLog, accounts.ToArray());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task<bool> Bootstrap(string code, string hash, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(Bootstrap));
        try
        {
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                var inserted = await commands.ExecuteScalarAsync<int>("""
                DECLARE @RoleId int=(SELECT Id FROM dbo.Roles WHERE Code=N'ADMIN' AND IsActive=1);
                IF @RoleId IS NULL THROW 51950, 'Install the active ADMIN system role first.', 1;
                IF EXISTS (SELECT 1 FROM dbo.Users WITH (UPDLOCK,HOLDLOCK) WHERE PasswordHash IS NOT NULL OR UserCode=@Code)
                    SELECT 0;
                ELSE
                BEGIN
                    INSERT dbo.Users(UserCode, DisplayName, PasswordHash, ActivatedUtc, IsActive, IsSystemAccount)
                    VALUES(@Code, N'System Administrator', @Hash, SYSUTCDATETIME(), 1, 1);
                    DECLARE @UserId int=CONVERT(int,SCOPE_IDENTITY());
                    INSERT dbo.UserRoles(UserId,RoleId,AssignedByUserId) VALUES(@UserId,@RoleId,@UserId);
                    INSERT dbo.UserAccountActivity(TargetUserId,ActorUserId,Action,Result,RelatedRoleId,RelatedRoleCode,RelatedRoleName)
                    SELECT @UserId,@UserId,N'RoleAssigned',N'Succeeded',Id,Code,Name FROM dbo.Roles WHERE Id=@RoleId;
                    SELECT 1;
                END;
                """, new
                {
                    code,
                    hash
                }, ct: token);
                return MethodLogScope.Result<bool>(_methodLog, inserted == 1);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal async Task<WebSession?> FindSession(int userId, Guid sessionId, CancellationToken ct, bool recordActivity = true)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(FindSession));
        try
        {

            var session = await commands.QuerySingleOrDefaultAsync<WebSession>($"""
            UPDATE s SET LastActivityUtc=SYSUTCDATETIME() FROM dbo.UserSessions s JOIN dbo.Users u ON u.UserId=s.UserId
            WHERE @recordActivity=1 AND s.SessionId=@SessionId AND s.UserId=@UserId AND s.RevokedUtc IS NULL
                AND s.ExpiresUtc>SYSUTCDATETIME() AND s.AbsoluteExpiresUtc>SYSUTCDATETIME() AND {ActiveAccount}
                AND (s.LastActivityUtc IS NULL OR s.LastActivityUtc<DATEADD(second,-60,SYSUTCDATETIME()));
            SELECT s.SessionId, u.UserId, u.UserCode, u.DisplayName, s.RememberMe, s.ExpiresUtc, s.AbsoluteExpiresUtc
            FROM dbo.UserSessions s JOIN dbo.Users u ON u.UserId=s.UserId
            WHERE s.SessionId=@SessionId AND s.UserId=@UserId AND s.RevokedUtc IS NULL
                AND s.ExpiresUtc>SYSUTCDATETIME() AND s.AbsoluteExpiresUtc>SYSUTCDATETIME() AND {ActiveAccount};
            """, new
            {
                userId,
                sessionId,
                recordActivity
            }, ct: ct);
            return MethodLogScope.Result<WebSession?>(_methodLog, session is null ? null : session with
            {
                Roles = await LoadActiveRoles(userId, ct)
            });
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal async Task<DateTime?> TryRenewSession(WebSession session, DateTime renewalThresholdUtc, DateTime candidateUtc, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountRepository), nameof(TryRenewSession));
        try
        {
            return await commands.ExecuteMasterDataAsync(async token =>
            {
                var updatedExpiry = await commands.QuerySingleOrDefaultAsync<DateTime?>($"""
                UPDATE s
                SET ExpiresUtc=CASE WHEN @CandidateUtc < s.AbsoluteExpiresUtc THEN @CandidateUtc ELSE s.AbsoluteExpiresUtc END
                OUTPUT INSERTED.ExpiresUtc
                FROM dbo.UserSessions s JOIN dbo.Users u ON u.UserId=s.UserId
                WHERE s.SessionId=@SessionId AND s.UserId=@UserId AND s.RevokedUtc IS NULL
                    AND s.ExpiresUtc>SYSUTCDATETIME() AND s.ExpiresUtc<=@RenewalThresholdUtc
                    AND s.ExpiresUtc<s.AbsoluteExpiresUtc AND s.ExpiresUtc<@CandidateUtc
                    AND {ActiveAccount};
                """, new
                {
                    session.SessionId,
                    session.UserId,
                    renewalThresholdUtc,
                    candidateUtc
                }, ct: token);
                return MethodLogScope.Result<DateTime?>(_methodLog, updatedExpiry);
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
