using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Configuration;

namespace ptsOffice.Api.Services.Logging;

public interface IApplicationLogWriter
{
    void Write(ApplicationLog entry);
    Task WriteAsync(ApplicationLog entry);
}

public sealed class SqlApplicationLogWriter(IConfiguration configuration, IOptions<UtilLogOptions> options, ApplicationIdentity identity) : IApplicationLogWriter
{
    private SqlConnection Connection()
    {
        var settings = new SqlConnectionStringBuilder(configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Application log connection is not configured."))
        { ConnectTimeout = options.Value.ConnectionTimeoutSeconds, Enlist = false };
        return new SqlConnection(settings.ConnectionString);
    }
    public void Write(ApplicationLog entry)
    {
        using var connection = Connection();
        connection.Execute(Insert, entry with { Application = identity.Code }, commandTimeout: options.Value.CommandTimeoutSeconds);
    }
    public async Task WriteAsync(ApplicationLog entry)
    {
        await using var connection = Connection();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(
            options.Value.ConnectionTimeoutSeconds + options.Value.CommandTimeoutSeconds));
        await connection.OpenAsync(timeout.Token);
        await DbCommandAdapter.ForOwnedConnection(connection, null, timeout.Token, options.Value.CommandTimeoutSeconds).ExecuteAsync(Insert, entry with { Application = identity.Code });
    }
    private const string Insert = """
        INSERT dbo.ApplicationLogs
        (EventId,CreatedUtc,Application,EventKind,LogType,Severity,Source,RequestId,UserId,Module,Message,
         Exception,OtherInfo,DurationMs,Outcome,HttpMethod,Route,StatusCode)
        VALUES (@EventId,@CreatedUtc,@Application,@EventKind,@LogType,@Severity,@Source,@RequestId,@UserId,
                @Module,@Message,@Exception,@OtherInfo,@DurationMs,@Outcome,@HttpMethod,@Route,@StatusCode);
        """;
}
