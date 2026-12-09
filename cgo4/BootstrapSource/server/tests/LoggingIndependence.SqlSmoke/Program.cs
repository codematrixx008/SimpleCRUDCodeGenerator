using System.Data;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.ApplicationLogs;
using ptsOffice.Api.Services.Logging;

// A new, empty disposable database is mandatory. Never use production.
if (Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL") != "1" || args.Length != 1)
    throw new InvalidOperationException("Set PTS_TEST_DISPOSABLE_SQL=1 and pass the database folder.");
var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
    ?? throw new InvalidOperationException("Set the isolated test connection string.");
var root = Path.GetFullPath(args[0]);
var checks = 0;
void Check(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
    checks++;
    Console.WriteLine("PASS: " + message);
}
IConfiguration Config(string code, string name) => new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
{
    ["ConnectionStrings:DefaultConnection"] = connectionString,
    ["Application:Code"] = code,
    ["Application:Name"] = name
}).Build();
var configA = Config("PTS_TEST_A", "Application A");
var configB = Config("PTS_TEST_B", "Application B");
var a = ApplicationIdentity.FromConfiguration(configA);
var b = ApplicationIdentity.FromConfiguration(configB);
await using var db = new SqlConnection(connectionString);
await db.OpenAsync();
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.objects WHERE is_ms_shipped=0 AND type IN ('U','V','P','FN','IF','TF');") == 0,
    "database is empty");
foreach (var path in new[] { "Tables/ApplicationLogs.sql", "TableFunctions/001_fn_ApplicationLogViewerRows.sql", "StoredProcedures/USP_ApplicationLogs_Purge.sql" })
{
    var sql = await File.ReadAllTextAsync(Path.Combine(root, path));
    foreach (var batch in Regex.Split(sql, @"^\s*GO\s*(?:--.*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase))
        if (!string.IsNullOrWhiteSpace(batch)) await db.ExecuteAsync(batch, commandTimeout: 30);
}
var options = Options.Create(new UtilLogOptions());
var writerA = new SqlApplicationLogWriter(configA, options, a);
var writerB = new SqlApplicationLogWriter(configB, options, b);
var logger = new UtilLog(writerA, new UnexpectedFallback(), new HttpContextAccessor(), options, a);
var repository = new ApplicationLogRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(new SqlConnectionFactory(configA)), new SqlConnectionFactory(configA), logger);
var old = DateTime.UtcNow.AddDays(-45);
var now = DateTime.UtcNow;
ApplicationLog Entry(DateTime time, string kind, string app) => new()
{
    Application = app, CreatedUtc = time, EventKind = kind, UserId = 41, RequestId = "shared-request", Message = "Isolated fixture"
};
writerA.Write(Entry(old, "Exception", b.Code));
await writerA.WriteAsync(Entry(now, "ApiRequest", b.Code));
await writerB.WriteAsync(Entry(old, "Exception", a.Code));
await writerB.WriteAsync(Entry(now, "ApiRequest", a.Code));
await logger.InformationAsync("Fixture", "Background", "No business entity required");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.ApplicationLogs WHERE Application=@Code;", a) == 3,
    "sync, async and no-user logging use configured application code");
await writerB.WriteAsync(Entry(now, "ApiRequest", a.Code));
var maxA = await repository.HighWatermark(a.Code, default);
Check(maxA < await db.ExecuteScalarAsync<long>("SELECT MAX(ApplicationLogId) FROM dbo.ApplicationLogs;"), "watermark is application scoped");
var selectedId = await db.ExecuteScalarAsync<long>("SELECT MIN(ApplicationLogId) FROM dbo.ApplicationLogs WHERE Application=@Code;", a);
var selected = await repository.Detail(selectedId, a.Code, default);
var related = await repository.Related(selected, default);
Check(related.Count == 1 && related.Row?.Application == a.Code, "same request ID across applications does not leak related request");
var foreignId = await db.ExecuteScalarAsync<long>("SELECT MIN(ApplicationLogId) FROM dbo.ApplicationLogs WHERE Application=@Code;", b);
try { await repository.Detail(foreignId, a.Code, default); throw new InvalidOperationException("foreign log visible"); }
catch (ApiProblem ex) { Check(ex.Status == 404, "foreign log denied"); }
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.fn_ApplicationLogViewerRows(@Code,@From,@To,@MaxId,NULL,NULL,NULL,NULL,NULL,NULL,NULL);",
    new { a.Code, From = old.AddDays(-1), To = now.AddMinutes(10), MaxId = maxA }) == 3, "viewer SQL partition includes own events only");
foreach (var invalid in new string?[] { null, "", "../OTHER", "lower", "CON" })
{
    try
    {
        await db.ExecuteAsync("dbo.USP_ApplicationLogs_Purge", new { Application = invalid }, commandType: CommandType.StoredProcedure);
        throw new InvalidOperationException("invalid purge accepted");
    }
    catch (SqlException ex) when (ex.Number == 51900) { Check(true, "invalid purge code rejected"); }
}
await db.ExecuteAsync("dbo.USP_ApplicationLogs_Purge", new { Application = a.Code, RetentionDays = 30, BatchSize = 1, MaxBatches = 1 }, commandType: CommandType.StoredProcedure);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.ApplicationLogs WHERE Application=@Code;", a) == 2 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.ApplicationLogs WHERE Application=@Code;", b) == 3,
    "purge deletes old local rows and preserves foreign and recent rows");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables WHERE name IN ('Employee','Department','Skill');") == 0,
    "logging repository fixture has no business tables");
// LG-01: an actual SQL failure on an independent business transaction, not a fabricated SqlException.
var failureOptions = Options.Create(new UtilLogOptions { MinimumLogLevel = ELogType.Information, EnableMethodTracking = false });
var lg01 = new UtilLog(writerA, new UnexpectedFallback(), new HttpContextAccessor(), failureOptions, a);
using (lg01.BeginOperation())
{
    await using var tx = (SqlTransaction)await db.BeginTransactionAsync();
    try
    {
        await using var trace = await lg01.TrackAsync("CountryRepository", "Save", ("EntryOnly", "must-not-copy"));
        try { await db.ExecuteAsync("SELECT @IsoCode;", transaction: tx); }
        catch (SqlException exception)
        {
            trace.Failed(exception, ("Id", 10), ("Operation", "Update"));
            throw;
        }
        throw new InvalidOperationException("Expected SQL 137 was not thrown.");
    }
    catch (SqlException exception) when (exception.Number == 137)
    {
        await tx.RollbackAsync();
        await lg01.WriteFailureAsync("ApiExceptionHandler", "TryHandleAsync", exception, 500);
        await lg01.WriteFailureAsync("ApiExceptionHandler", "TryHandleAsync", exception, 500);
    }
}
var lg01Rows = (await db.QueryAsync<ApplicationLog>("SELECT * FROM dbo.ApplicationLogs WHERE Application=@Code AND Source='CountryRepository.Save' AND EventKind='Exception';", a)).ToArray();
Check(lg01Rows.Length == 1 && lg01Rows[0].Module == "Country" && lg01Rows[0].StatusCode == 500 &&
    lg01Rows[0].Exception?.Contains("Microsoft.Data.SqlClient.SqlException") == true && lg01Rows[0].Exception?.Contains("@IsoCode") == true,
    "LG01 actual SQL 137 persisted once after rollback with namespace and origin");
using (var context = System.Text.Json.JsonDocument.Parse(lg01Rows[0].OtherInfo!))
    Check(context.RootElement.GetProperty("SqlErrorNumber").GetInt32() == 137 && context.RootElement.GetProperty("FailureContext").GetProperty("Id").GetInt32() == 10 &&
        !lg01Rows[0].OtherInfo!.Contains("must-not-copy"), "LG01 native SQL diagnostic JSON types and explicit context");
Console.WriteLine($"PASS: {checks} isolated SQL checks. Dispose of this test database manually.");

sealed class UnexpectedFallback : IFallbackFileLogWriter
{
    public void Write(ApplicationLog entry, string reason) => throw new InvalidOperationException("Unexpected fallback.");
    public Task WriteAsync(ApplicationLog entry, string reason) => throw new InvalidOperationException("Unexpected fallback.");
    public void Cleanup() { }
}
