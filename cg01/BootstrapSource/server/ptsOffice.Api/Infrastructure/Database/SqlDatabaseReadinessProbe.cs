using Microsoft.Data.SqlClient;

namespace ptsOffice.Api.Infrastructure.Database;

public sealed class SqlDatabaseReadinessProbe(SqlConnectionFactory connections) : IDatabaseReadinessProbe
{
    public async Task ProbeAsync(CancellationToken ct)
    {
        await using var db = connections.Create();
        // Probe a fresh physical connection. A business pool can contain broken
        // sockets or be in its login-failure blocking period during an outage.
        db.ConnectionString = new SqlConnectionStringBuilder(db.ConnectionString)
        {
            ConnectTimeout = 3,
            ConnectRetryCount = 0,
            Pooling = false
        }.ConnectionString;
        // Only the readiness probe has this deadline; business SQL timeouts are unchanged.
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(4));
        await db.OpenAsync(deadline.Token);
    }
}
