using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Users;

internal static class UserAccountWriter
{
    public static Task<int> CreateAsync(DbExecutor db, string userCode, string displayName, string? email, bool isActive, bool isSignInAllowed, CancellationToken ct)
        => db.ExecuteScalarAsync<int>("""
            IF EXISTS (SELECT 1 FROM dbo.Users WITH (UPDLOCK,HOLDLOCK) WHERE UserCode=@userCode)
                THROW 51812, 'The login ID is already in use.', 1;
            INSERT dbo.Users(UserCode,DisplayName,Email,IsActive,IsSignInAllowed)
            OUTPUT INSERTED.UserId VALUES(@userCode,@displayName,@email,@isActive,@isSignInAllowed);
            """, new { userCode, displayName, email, isActive, isSignInAllowed }, ct);

    public static Task<int> SynchronizeAsync(DbExecutor db, int userId, string displayName, bool isSignInAllowed, CancellationToken ct)
        => db.ExecuteAsync("""
            UPDATE dbo.Users SET DisplayName=@displayName, IsSignInAllowed=@isSignInAllowed WHERE UserId=@userId AND IsSystemAccount=0;
            IF @@ROWCOUNT=1 AND @isSignInAllowed=0
            BEGIN
                UPDATE dbo.UserSessions SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@userId AND RevokedUtc IS NULL;
                UPDATE dbo.UserAccountActivations SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@userId AND RevokedUtc IS NULL AND ConsumedUtc IS NULL;
                UPDATE dbo.UserPasswordResets SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=@userId AND RevokedUtc IS NULL AND ConsumedUtc IS NULL;
                UPDATE dbo.UserRecoveryRequests SET CompletedUtc=SYSUTCDATETIME() WHERE UserId=@userId AND CompletedUtc IS NULL;
            END;
            """, new { userId, displayName, isSignInAllowed }, ct);
}
