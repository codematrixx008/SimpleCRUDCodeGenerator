using Dapper;
using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.Auth;

/// <summary>Durable, bounded recovery queue insert, preserving the original SQL applock and deduplication.</summary>
public sealed class AccountRecoveryRepository(DbExecutor commands) : IAccountRecoveryRepository
{
    // Specialized Operations

    public async Task EnqueueAsync(string identifier, CancellationToken ct)
    {
        await commands.ExecuteAsync("""
            BEGIN TRANSACTION;
            DECLARE @lock int;
            EXEC @lock=sys.sp_getapplock @Resource=N'PTSOfficeEmployee.AccountRecovery',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;
            IF @lock<0 BEGIN ROLLBACK; THROW 51050,'Recovery is temporarily unavailable.',1; END;
            INSERT dbo.UserRecoveryRequests(UserId)
            SELECT TOP(1) u.UserId FROM dbo.Users u
            WHERE u.UserCode=@identifier AND u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL AND u.IsSignInAllowed=1 AND NULLIF(LTRIM(RTRIM(u.Email)),N'') IS NOT NULL
              AND NOT EXISTS(SELECT 1 FROM dbo.UserRecoveryRequests r WHERE r.UserId=u.UserId AND r.CreatedUtc>DATEADD(minute,-2,SYSUTCDATETIME()))
              AND (SELECT COUNT(*) FROM dbo.UserRecoveryRequests WHERE CompletedUtc IS NULL AND Attempts<3)<500;
            COMMIT;
            """, new
        {
            identifier
        }, ct: ct, timeoutSeconds: 15);
    }

}
