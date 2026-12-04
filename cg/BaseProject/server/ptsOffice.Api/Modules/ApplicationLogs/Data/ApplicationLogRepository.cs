using Dapper;
using Microsoft.Data.SqlClient;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Services.Logging;

namespace ptsOffice.Api.Modules.ApplicationLogs;

public sealed class ApplicationLogRepository(DbExecutor commands, SqlConnectionFactory connections, IUtilLog log) : IApplicationLogRepository
{
    // Read Operations

    public async Task<long> HighWatermark(string application, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogRepository), nameof(HighWatermark));
        try
        {
            return await commands.ExecuteScalarAsync<long>("SELECT ISNULL(MAX(ApplicationLogId),0) FROM dbo.ApplicationLogs WHERE Application=@application;", new { application }, ct: ct, timeoutSeconds: 10);
        }
        catch (SqlException ex) when (ct.IsCancellationRequested && ex.Number == 0)
        {
            var cancelled = new OperationCanceledException("Log read cancelled.", ex, ct);
            trace.Failed(cancelled);
            throw cancelled;
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    public async Task<object> Summary(ApplicationLogScope scope, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogRepository), nameof(Summary));
        try
        {
            await using var db = connections.Create();
            return await db.QuerySingleAsync(new CommandDefinition("""
                SELECT COUNT_BIG(DISTINCT CASE WHEN EventKind='ApiRequest' AND NULLIF(RequestId,'') IS NOT NULL
                    AND ISNULL(StatusCode,0)<>499 AND ISNULL(Outcome,'')<>'Cancelled'
                    AND (StatusCode>=500 OR LogType IN ('Error','Critical')) THEN RequestId END) AS failedRequests,
                  COALESCE(SUM(CONVERT(bigint,CASE WHEN EventKind='Exception' AND LogType IN ('Error','Critical') THEN 1 ELSE 0 END)),0) AS exceptionEvents,
                  COALESCE(SUM(CONVERT(bigint,CASE WHEN LogType='Warning' THEN 1 ELSE 0 END)),0) AS warnings,
                  COUNT(DISTINCT CASE WHEN LogType IN ('Error','Critical') THEN UserId END) AS affectedUsers,
                  COALESCE(SUM(CONVERT(bigint,CASE WHEN LogType IN ('Error','Critical') AND NULLIF(RequestId,'') IS NULL THEN 1 ELSE 0 END)),0) AS uncorrelatedErrors
                FROM dbo.fn_ApplicationLogViewerRows(@Application,@FromUtc,@ToUtc,@HighWatermark,@Module,@Source,@Search,@FilterUserId,NULL,NULL,NULL);
                """, scope, commandTimeout: 10, cancellationToken: ct));
        }
        catch (SqlException ex) when (ct.IsCancellationRequested && ex.Number == 0)
        {
            var cancelled = new OperationCanceledException("Log read cancelled.", ex, ct);
            trace.Failed(cancelled);
            throw cancelled;
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    public async Task<string> Reference(long id, string application, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogRepository), nameof(Reference));
        try
        {
            return await commands.QuerySingleOrDefaultAsync<string>("SELECT CONVERT(varchar(20),ApplicationLogId) FROM dbo.ApplicationLogs WHERE ApplicationLogId=@id AND Application=@application;", new
                {
                    id,
                    application
                }, ct: ct, timeoutSeconds: 10) ?? throw new ApiProblem(404, "The log event is no longer available.");
        }
        catch (SqlException ex) when (ct.IsCancellationRequested && ex.Number == 0)
        {
            var cancelled = new OperationCanceledException("Log read cancelled.", ex, ct);
            trace.Failed(cancelled);
            throw cancelled;
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    public async Task<ApplicationLogDetailRow> Detail(long id, string application, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogRepository), nameof(Detail));
        try
        {
            return await commands.QuerySingleOrDefaultAsync<ApplicationLogDetailRow>(DetailSql +
                " WHERE ApplicationLogId=@id AND Application=@application;", new
                {
                    id,
                    application
                }, ct: ct, timeoutSeconds: 10)
                ?? throw new ApiProblem(404, "The log event is no longer available.");
        }
        catch (SqlException ex) when (ct.IsCancellationRequested && ex.Number == 0)
        {
            var cancelled = new OperationCanceledException("Log read cancelled.", ex, ct);
            trace.Failed(cancelled);
            throw cancelled;
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    public async Task<(ApplicationLogDetailRow? Row, int Count)> Related(ApplicationLogDetailRow selected, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogRepository), nameof(Related));
        try
        {
            if (string.IsNullOrEmpty(selected.RequestId))
                return (null, 0);
            await using var db = connections.Create();
            var parameters = new
            {
                selected.Application,
                selected.RequestId
            };
            // Index-backed correlation, deterministic newest completion; detect ambiguity separately.
            using var rows = await db.QueryMultipleAsync(new CommandDefinition(DetailSql.Replace("SELECT ", "SELECT TOP (1) ") +
                " WHERE Application=@Application AND RequestId=@RequestId AND EventKind='ApiRequest' ORDER BY CreatedUtc DESC,ApplicationLogId DESC;" +
                " SELECT COUNT(*) FROM dbo.ApplicationLogs WHERE Application=@Application AND RequestId=@RequestId AND EventKind='ApiRequest';",
                parameters, commandTimeout: 10, cancellationToken: ct));
            return (await rows.ReadSingleOrDefaultAsync<ApplicationLogDetailRow>(), await rows.ReadSingleAsync<int>());
        }
        catch (SqlException ex) when (ct.IsCancellationRequested && ex.Number == 0)
        {
            var cancelled = new OperationCanceledException("Log read cancelled.", ex, ct);
            trace.Failed(cancelled);
            throw cancelled;
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    private const string DetailSql = """
        SELECT ApplicationLogId,EventId,CreatedUtc,Application,EventKind,LogType,Severity,Source,RequestId,UserId,Module,
          LEFT(Message,4000) Message,LEFT(Exception,65536) Exception,LEFT(OtherInfo,65536) OtherInfo,
          CAST(CASE WHEN LEN(Exception)>65536 THEN 1 ELSE 0 END AS bit) ExceptionTruncated,
          CAST(CASE WHEN LEN(OtherInfo)>65536 THEN 1 ELSE 0 END AS bit) ContextTruncated,
          DurationMs,Outcome,HttpMethod,Route,StatusCode FROM dbo.ApplicationLogs
        """;
}
