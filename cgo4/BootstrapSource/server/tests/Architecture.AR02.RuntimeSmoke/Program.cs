using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;

if (Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL") != "1" || args.Length < 2)
    throw new InvalidOperationException("Disposable opt-in and <repository-root> <setup|empty|query|employee|catalog|di> required.");
var root = Path.GetFullPath(args[0]);
var mode = args[1];
if (mode == "di") { await HostChecks.Run(root); return; }
var output = Environment.GetEnvironmentVariable("PTS_TEST_OUTPUT") ?? throw new InvalidOperationException("Private output required.");
Directory.CreateDirectory(output);
var masterString = Environment.GetEnvironmentVariable("PTS_TEST_MASTER_SQL") ?? throw new InvalidOperationException("Private master connection required.");
var masterBuilder = new SqlConnectionStringBuilder(masterString);
if (masterBuilder.InitialCatalog != "master" || !masterBuilder.DataSource.StartsWith("127.0.0.1,", StringComparison.Ordinal))
    throw new InvalidOperationException("Only the explicitly provisioned local disposable instance is accepted.");
if (mode is "setup" or "empty")
{
    await using var master = new SqlConnection(masterString);
    await master.OpenAsync();
    var name = "AR02_Runtime_" + Guid.NewGuid().ToString("N");
    await master.ExecuteAsync($"CREATE DATABASE [{name}]; ALTER DATABASE [{name}] SET COMPATIBILITY_LEVEL = 150;");
    var connection = new SqlConnectionStringBuilder(masterString) { InitialCatalog = name }.ConnectionString;
    await using var db = new SqlConnection(connection);
    await db.OpenAsync();
    Console.WriteLine("PASS: SQL Server " + await db.ExecuteScalarAsync<string>("SELECT CONVERT(varchar(40),SERVERPROPERTY('ProductVersion'))"));
    Console.WriteLine("PASS: compatibility " + await db.ExecuteScalarAsync<int>("SELECT compatibility_level FROM sys.databases WHERE database_id=DB_ID()"));
    var password = "AR02!" + Guid.NewGuid().ToString("N") + "aZ9";
    if (mode == "setup")
    {
        await Apply(db, await File.ReadAllTextAsync(Path.Combine(root, "database/Utilities/Combined_Setup.sql")));
        if (await db.ExecuteScalarAsync<int>("SELECT (SELECT COUNT(*) FROM dbo.Users)+(SELECT COUNT(*) FROM dbo.Employee)") != 0)
            throw new InvalidOperationException("Fresh setup contains business accounts.");
        Console.WriteLine("PASS: Combined SQL installed; zero Employee/User rows before bootstrap");
        var hash = new PasswordHasher<string>().HashPassword("ADMIN", password);
        var bootstrap = await File.ReadAllTextAsync(Path.Combine(root, "database/Utilities/Initialize_Administrator.sql"));
        bootstrap = Regex.Replace(bootstrap, @"(@PasswordHash NVARCHAR\(400\) = N')[^']*(')", m => m.Groups[1].Value + hash + m.Groups[2].Value);
        await Apply(db, bootstrap);
        await Apply(db, await File.ReadAllTextAsync(Path.Combine(root, "database/Utilities/Verify_Fresh_Administrator.sql")));
        Console.WriteLine("PASS: SQL-only ADMIN bootstrap and verification");
        try { await Apply(db, bootstrap); throw new InvalidOperationException("Existing ADMIN overwritten."); }
        catch (SqlException error) when (error.Number == 51956) { Console.WriteLine("PASS: repeated bootstrap refused (51956)"); }
    }
    await File.WriteAllTextAsync(Path.Combine(output, "fixture.json"), JsonSerializer.Serialize(new { connectionString = connection, database = name, password }));
    Console.WriteLine("PASS: private disposable fixture prepared");
    return;
}
using var fixture = JsonDocument.Parse(await File.ReadAllTextAsync(Path.Combine(output, "fixture.json")));
var cs = fixture.RootElement.GetProperty("connectionString").GetString()!;
if (!Regex.IsMatch(new SqlConnectionStringBuilder(cs).InitialCatalog, "^AR02_Runtime_[a-f0-9]{32}$"))
    throw new InvalidOperationException("Expected this harness's disposable fixture.");
await using var assertions = new SqlConnection(cs);
await assertions.OpenAsync();
if (mode == "query") Console.WriteLine(JsonSerializer.Serialize(await assertions.QueryAsync(await File.ReadAllTextAsync(args[2]), commandTimeout: 120)));
else if (mode == "employee") await EmployeeChecks.Run(assertions, cs);
else if (mode == "catalog") await CatalogChecks.Run(assertions, cs);
else if (mode == "specialized") await SpecializedChecks.Run(assertions, cs);
else if (mode == "log-outage") await LogOutageChecks.Run(cs, output);
else throw new InvalidOperationException("Unknown mode.");

static async Task Apply(SqlConnection db, string sql)
{
    sql = Regex.Replace(sql.TrimStart('\uFEFF'), @"(?im)^:ON ERROR EXIT\s*$", "");
    foreach (var batch in Regex.Split(sql, @"^\s*GO\s*(?:--.*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase))
        if (!string.IsNullOrWhiteSpace(batch)) await db.ExecuteAsync(batch, commandTimeout: 180);
}
