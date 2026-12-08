// Uses ONLY a disposable SQL Server connection. Never run against production.
// Run: PTS_OFFICE_DISPOSABLE_SQL="Server=...;Database=...;..." dotnet run --project server/tests/DbExecutor.SqlSmoke
using System.Data;
using Microsoft.Extensions.Configuration;
using Dapper;
using Microsoft.Data.SqlClient;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Modules.Departments;
using ptsOffice.Api.Shared.Application;
using Microsoft.Extensions.DependencyInjection;

var connectionString = Environment.GetEnvironmentVariable("PTS_OFFICE_DISPOSABLE_SQL");
if (string.IsNullOrWhiteSpace(connectionString))
{
    Console.Error.WriteLine("BLOCKED: set PTS_OFFICE_DISPOSABLE_SQL to a disposable SQL Server database. No SQL was executed.");
    return 2;
}

var pass = 0;
void Check(bool correct, string label)
{
    if (!correct) throw new InvalidOperationException($"FAIL: {label}");
    Console.WriteLine($"PASS: {label}");
    Interlocked.Increment(ref pass);
}

await using var connection = new SqlConnection(connectionString);
await connection.OpenAsync();
var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:DefaultConnection"] = connectionString }).Build();
var executor = new DbExecutor(new SqlConnectionFactory(config));
var scope = DbCommandAdapter.ForOwnedConnection(connection, null, CancellationToken.None, timeoutSeconds: 8);
Check(await scope.ScalarAsync<int>("SELECT @Value", new { Value = 42 }) == 42,
    "parameterized scalar and int result");
Check(await scope.ScalarAsync<int?>("SELECT CAST(NULL AS int)") is null,
    "SQL NULL typed scalar");
var dangerous = "';DROP TABLE dbo.Users;--";
Check(await scope.ScalarAsync<string>("SELECT @Value", new { Value = dangerous }) == dangerous,
    "parameters remain parameterized (no SQL interpolation)");
Check(await scope.ScalarAsync<string>("SELECT CAST(NULL AS nvarchar(10))") is null,
    "scalar SQL NULL preserves the nullable reference contract");
Check(await scope.ScalarAsync<int?>("SELECT CAST(NULL AS int)") is null,
    "scalar SQL NULL preserves the nullable value contract");
Check(await scope.SingleAsync<int>("SELECT 13") == 13, "single row");
Check(await scope.SingleOrDefaultAsync<string>("SELECT CAST('x' AS varchar(5)) WHERE 1=0") is null,
    "single or default for empty reference result");
Check(await scope.FirstOrDefaultAsync<string>("SELECT CAST('x' AS varchar(5)) WHERE 1=0") is null,
    "first or default for empty reference result");
Check(await scope.FirstAsync<int>("SELECT 7 UNION ALL SELECT 8 ORDER BY 1") == 7,
    "first row with multiple results");
Check((await scope.QueryAsync<int>("SELECT 1 UNION ALL SELECT 2")).Count() == 2,
    "buffered multirow mapping");
// GridId stored procedures use DynamicParameters output values and a request-specific timeout.
// Verify the shared scope preserves both before replacing their direct ExecuteAsync call.
var outputParameters = new DynamicParameters();
outputParameters.Add("Value", 31, DbType.Int32);
outputParameters.Add("Result", dbType: DbType.Int32, direction: ParameterDirection.Output);
var affected = await DbCommandAdapter.ForOwnedConnection(connection, null, CancellationToken.None, timeoutSeconds: 8)
    .ExecuteAsync("SET @Result = @Value + 11;", outputParameters, CommandType.Text);
Check(outputParameters.Get<int>("Result") == 42,
    "DynamicParameters output round-trip is preserved");
var directOutput = new DynamicParameters();
directOutput.Add("Value", 31, DbType.Int32);
directOutput.Add("Result", dbType: DbType.Int32, direction: ParameterDirection.Output);
var directAffected = await connection.ExecuteAsync(new CommandDefinition(
    "SET @Result = @Value + 11;", directOutput, commandTimeout: 8));
Check(directOutput.Get<int>("Result") == outputParameters.Get<int>("Result")
      && affected == directAffected,
    "DbExecutionScope output parameters and affected rows match direct Dapper");

var missingThrows = false;
try { _ = await scope.SingleAsync<int>("SELECT 1 WHERE 1=0"); }
catch (InvalidOperationException) { missingThrows = true; }
Check(missingThrows, "single missing row propagates Dapper exception");

await scope.ExecuteAsync("CREATE TABLE #PtsDbExecutorSmoke (Value int NOT NULL)");
await using (var tx = await connection.BeginTransactionAsync())
{
    var borrowed = DbCommandAdapter.ForOwnedConnection(connection, tx, CancellationToken.None, timeoutSeconds: 8);
    Check(await borrowed.ExecuteAsync("INSERT #PtsDbExecutorSmoke(Value) VALUES(@Value)", new { Value = 1 }) == 1,
        "transactional execute affected-row count");
    Check(await borrowed.ScalarAsync<int>("SELECT COUNT(*) FROM #PtsDbExecutorSmoke") == 1,
        "borrowed transaction sees uncommitted row");
    await tx.RollbackAsync();
}
Check(await scope.ScalarAsync<int>("SELECT COUNT(*) FROM #PtsDbExecutorSmoke") == 0,
    "caller rollback rolls back borrowed command");
await using (var tx = await connection.BeginTransactionAsync())
{
    var borrowed = DbCommandAdapter.ForOwnedConnection(connection, tx, CancellationToken.None);
    await borrowed.ExecuteAsync("INSERT #PtsDbExecutorSmoke(Value) VALUES(@Value)", new { Value = 2 });
    await tx.CommitAsync();
}
Check(await scope.ScalarAsync<int>("SELECT SUM(Value) FROM #PtsDbExecutorSmoke") == 2,
    "caller commit persists borrowed command");
Check(connection.State == ConnectionState.Open, "borrowed scope never closes/owns connection");

var sqlThrown = false;
try { _ = await scope.ScalarAsync<int>("SELECT 1 / 0"); }
catch (SqlException) { sqlThrown = true; }
Check(sqlThrown, "SqlException preserves provider type");

var canceled = new CancellationTokenSource();
canceled.Cancel();
var canceledThrown = false;
try { _ = await DbCommandAdapter.ForOwnedConnection(connection, null, canceled.Token).ScalarAsync<int>("SELECT 5"); }
catch (OperationCanceledException) { canceledThrown = true; }
Check(canceledThrown, "cancellation token reaches SqlClient");

var invalidTimeoutThrown = false;
try { _ = DbCommandAdapter.ForOwnedConnection(connection, null, CancellationToken.None, 0); }
catch (ArgumentOutOfRangeException) { invalidTimeoutThrown = true; }
Check(invalidTimeoutThrown, "invalid timeout rejected");

if (Environment.GetEnvironmentVariable("PTS_OFFICE_RUN_TIMEOUT_TEST") == "1")
{
    var timedOut = false;
    try { _ = await DbCommandAdapter.ForOwnedConnection(connection, null, CancellationToken.None, timeoutSeconds: 1)
            .ScalarAsync<int>("WAITFOR DELAY '00:00:03'; SELECT 1"); }
    catch (SqlException ex) when (ex.Number == -2) { timedOut = true; }
    Check(timedOut, "command timeout reaches SQL Server and propagates");
}
await scope.ExecuteAsync("DROP TABLE #PtsDbExecutorSmoke");
// AR-02 staged owning API. All objects below are isolated to this disposable database.
var services = new ServiceCollection();
services.AddSingleton(new SqlConnectionFactory(config));
services.AddScoped<DbExecutor>();
services.AddScoped<IWriteExecutor>(sp => sp.GetRequiredService<DbExecutor>());
services.AddScoped<IDepartmentRepository, DepartmentRepository>();
services.AddScoped<IDepartmentService, DepartmentService>();
using (var provider = services.BuildServiceProvider(new ServiceProviderOptions { ValidateScopes = true, ValidateOnBuild = true }))
using (var diScope = provider.CreateScope())
using (var otherScope = provider.CreateScope())
{
    var data = diScope.ServiceProvider.GetRequiredService<DbExecutor>();
    var writes = diScope.ServiceProvider.GetRequiredService<IWriteExecutor>();
    Check(ReferenceEquals(data, writes), "DI aliases share one scoped executor");
    Check(!ReferenceEquals(data, otherScope.ServiceProvider.GetRequiredService<DbExecutor>()), "separate scopes have separate executors");
    Check(diScope.ServiceProvider.GetRequiredService<IDepartmentService>() is DepartmentService, "Department service resolves");
    var repository = diScope.ServiceProvider.GetRequiredService<IDepartmentRepository>();
    try { await repository.GetForUpdateAsync(-1, default); throw new Exception("Missing transaction guard"); }
    catch (InvalidOperationException e) when (e.Message.Contains("active coordinated")) { Check(true, "transaction-required repository operation rejects standalone call"); }
    await writes.ExecuteAsync(async token =>
    {
        try { await repository.GetForUpdateAsync(-1, token); throw new Exception("Missing MasterData guard"); }
        catch (InvalidOperationException e) when (e.Message.Contains("MasterData")) { Check(true, "generic transaction cannot bypass MasterData guard"); }
        return true;
    }, default);
}
Check(await executor.ExecuteScalarAsync<int>("SELECT @Value", new { Value = 42 }) == 42, "owning scalar and parameters");
Check(await executor.QuerySingleAsync<int>("SELECT 13") == 13, "owning single row");
Check(await executor.QuerySingleOrDefaultAsync<string>("SELECT 'x' WHERE 1=0") is null, "owning empty single default");
Check(await executor.QueryFirstAsync<int>("SELECT 7 UNION ALL SELECT 8 ORDER BY 1") == 7, "owning first row");
Check(await executor.QueryFirstOrDefaultAsync<string>("SELECT 'x' WHERE 1=0") is null, "owning empty first default");
Check((await executor.QueryAsync<int>("SELECT 1 UNION ALL SELECT 2")).Count() == 2, "owning buffered results survive disposal");
var table = "dbo.AR02Smoke_" + Guid.NewGuid().ToString("N");
await executor.ExecuteAsync($"CREATE TABLE {table} (Value int NOT NULL)");
try
{
    await executor.ExecuteMasterDataAsync(async token =>
    {
        Check(await executor.ExecuteScalarAsync<string>("SELECT APPLOCK_MODE('public', 'PTS.Office.MasterDataWrite', 'Transaction')", ct: token) == "Exclusive", "existing transaction-owned lock acquired");
        var spid = await executor.ExecuteScalarAsync<int>("SELECT @@SPID", ct: token);
        Check(await executor.ExecuteAsync($"INSERT {table} (Value) VALUES (@Value)", new { Value = 1 }, token) == 1, "owning write affected rows");
        Check(await executor.ExecuteScalarAsync<int>("SELECT @@SPID", ct: token) == spid, "transaction reuses connection");
        Check(await executor.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table}", ct: token) == 1, "transaction sees own write");
        try { await executor.ExecuteAsync(_ => Task.FromResult(true), token); throw new Exception("Nested transaction accepted"); }
        catch (InvalidOperationException e) when (e.Message.Contains("Nested")) { Check(true, "nested transaction rejected"); }
        return true;
    }, default);
    Check(await executor.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table}") == 1, "commit persists after boundary");
    try
    {
        await executor.ExecuteAsync(async token =>
        {
            await executor.ExecuteAsync($"INSERT {table} (Value) VALUES (2)", ct: token);
            return await executor.ExecuteScalarAsync<int>("SELECT 1/0", ct: token);
        }, default);
        throw new Exception("Expected SQL failure");
    }
    catch (SqlException) { Check(true, "original SQL exception propagated"); }
    Check(await executor.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table}") == 1, "failed transaction rolled back");
    await executor.ExecuteAsync(async token =>
    {
        var pending = executor.ExecuteScalarAsync<int>("WAITFOR DELAY '00:00:01'; SELECT 1", ct: token);
        try { await executor.ExecuteScalarAsync<int>("SELECT 2", ct: token); throw new Exception("Overlapping command accepted"); }
        catch (InvalidOperationException e) when (e.Message.Contains("Parallel")) { Check(true, "parallel command rejected"); }
        await pending;
        return true;
    }, default);
    var release = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
    Task<int>? stale = null;
    await executor.ExecuteAsync(token =>
    {
        stale = Task.Run(async () => { await release.Task; return await executor.ExecuteScalarAsync<int>("SELECT 1", ct: token); });
        return Task.FromResult(true);
    }, default);
    release.SetResult(true);
    try { await stale!; throw new Exception("Completed context accepted"); }
    catch (InvalidOperationException e) when (e.Message.Contains("completed")) { Check(true, "captured completed context rejected"); }
    await executor.ExecuteAsync(async token =>
    {
        var spid = await executor.ExecuteScalarAsync<int>("SELECT @@SPID", ct: token);
        await executor.UseTransactionAsync(async (db, tx, bridgeToken) =>
        {
            var adapter = DbCommandAdapter.ForOwnedConnection(db, tx, bridgeToken);
            Check(await adapter.ScalarAsync<int>("SELECT @@SPID") == spid, "provider bridge joins owning SPID");
            await adapter.ExecuteAsync($"INSERT {table} (Value) VALUES (3)");
        }, token);
        Check(await executor.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table} WHERE Value=3", ct: token) == 1,
            "owning command sees provider bridge write");
        return true;
    }, default);
    using (var during = new CancellationTokenSource())
    {
        try
        {
            await executor.ExecuteAsync(async token =>
            {
                await executor.ExecuteAsync($"INSERT {table} (Value) VALUES (4)", ct: token);
                during.Cancel();
                token.ThrowIfCancellationRequested();
                return true;
            }, during.Token);
            throw new Exception("Expected cancellation inside transaction");
        }
        catch (OperationCanceledException) { Check(true, "transaction cancellation propagates"); }
        Check(await executor.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table} WHERE Value=4") == 0,
            "canceled transaction rolled back");
    }
    // Independent async flows even when using the same executor object.
    var arrived = 0;
    var both = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
    async Task<int> ProbeConcurrent() => await executor.ExecuteAsync(async token =>
    {
        var spid = await executor.ExecuteScalarAsync<int>("SELECT @@SPID", ct: token);
        if (Interlocked.Increment(ref arrived) == 2) both.TrySetResult(true);
        await both.Task.WaitAsync(TimeSpan.FromSeconds(10), token);
        Check(await executor.ExecuteScalarAsync<int>("SELECT @@SPID", ct: token) == spid, "async flow keeps own connection");
        return spid;
    }, default);
    var spids = await Task.WhenAll(ProbeConcurrent(), ProbeConcurrent());
    Check(spids[0] != spids[1], "concurrent flows do not share a connection or transaction");
    using var cancellation = new CancellationTokenSource();
    cancellation.Cancel();
    try { await executor.ExecuteScalarAsync<int>("SELECT 1", ct: cancellation.Token); throw new Exception("Cancellation ignored"); }
    catch (OperationCanceledException) { Check(true, "owning command pre-cancellation"); }
}
finally { await executor.ExecuteAsync($"DROP TABLE {table}"); }
Console.WriteLine($"DbExecutor SQL integration checks: {pass} PASS (optional timeout test depends on flag).");
return 0;
