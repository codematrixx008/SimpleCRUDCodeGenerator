using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Modules.Users;

namespace ptsOffice.Api.Modules.Auth;

/// <summary>Host-owned background poller. Existing lease, retry and cleanup SQL is unchanged.</summary>
public sealed class AccountRecoveryWorker(IServiceScopeFactory scopes, IUtilLog log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopes.CreateScope();
                var connections = scope.ServiceProvider.GetRequiredService<SqlConnectionFactory>();
                await using var db = connections.Create();
                await DbCommandAdapter.ForOwnedConnection(db, null, stoppingToken).ExecuteAsync("DELETE TOP(100) dbo.UserSignInEvents WHERE CreatedUtc<DATEADD(day,-30,SYSUTCDATETIME());");
                var work = await DbCommandAdapter.ForOwnedConnection(db, null, stoppingToken).SingleOrDefaultAsync<RecoveryWork>("""
                    ;WITH work AS(SELECT TOP(1) * FROM dbo.UserRecoveryRequests WITH(UPDLOCK,READPAST,ROWLOCK)
                    WHERE CompletedUtc IS NULL AND Attempts<3 AND (LeaseUntilUtc IS NULL OR LeaseUntilUtc<SYSUTCDATETIME()) ORDER BY Id)
                    UPDATE work SET LeaseUntilUtc=DATEADD(minute,2,SYSUTCDATETIME()),Attempts=Attempts+1 OUTPUT INSERTED.Id,INSERTED.UserId;
                    """);
                if (work is not null)
                {
                    var delivered = false;
                    try
                    {
                        delivered = await scope.ServiceProvider.GetRequiredService<IUserSecurityService>().Send(work.UserId, work.UserId, "send-password-reset", stoppingToken);
                    }
                    catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { throw; }
                    catch { await log.WarningAsync(nameof(AccountRecoveryWorker), "Delivery", "Account recovery delivery needs attention."); }
                    await DbCommandAdapter.ForOwnedConnection(db, null, stoppingToken).ExecuteAsync("""
                        UPDATE dbo.UserRecoveryRequests SET CompletedUtc=CASE WHEN @delivered=1 OR Attempts>=3 THEN SYSUTCDATETIME() ELSE NULL END,
                        Delivered=@delivered,LeaseUntilUtc=DATEADD(minute,2,SYSUTCDATETIME()) WHERE Id=@id;
                        DELETE TOP(100) dbo.UserRecoveryRequests WHERE CompletedUtc<DATEADD(day,-7,SYSUTCDATETIME());
                        """, new
                    {
                        work.Id,
                        delivered
                    });
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch { await log.WarningAsync(nameof(AccountRecoveryWorker), "Poll", "Account recovery queue is temporarily unavailable."); }
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }
    private sealed record RecoveryWork(int Id, int UserId);
}
