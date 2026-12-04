using System.Data;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.AppChoices;

// Deliberately minimal disposable fixture. Never point this at a real application database.
if (Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL") != "1" || args.Length != 1)
    throw new InvalidOperationException("Set PTS_TEST_DISPOSABLE_SQL=1 and pass the database folder.");
var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
    ?? throw new InvalidOperationException("Set the isolated test connection string.");
var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
{
    ["ConnectionStrings:DefaultConnection"] = connectionString
}).Build();
var root = Path.GetFullPath(args[0]);
var repository = new AppChoiceRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(new SqlConnectionFactory(configuration)));
await using var db = new SqlConnection(connectionString);
await db.OpenAsync();
var checks = 0;
void Check(bool condition, string description)
{
    if (!condition) throw new InvalidOperationException(description);
    Console.WriteLine("PASS: " + description);
    checks++;
}
async Task Install(string file)
{
    foreach (var batch in Regex.Split(await File.ReadAllTextAsync(Path.Combine(root, file)),
        @"^\s*GO\s*(?:--.*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase))
        if (!string.IsNullOrWhiteSpace(batch)) await db.ExecuteAsync(batch);
}
async Task<bool?> Usage(int? group, string? name, IDbTransaction? tx = null) =>
    await db.ExecuteScalarAsync<bool?>("dbo.USP_AppChoice_IsUsed", new { GroupId = group, Name = name },
        transaction: tx, commandType: CommandType.StoredProcedure);
async Task<string?> Status(int? group, string? name)
{
    var json = JsonSerializer.SerializeToElement(await repository.UsageAsync(group, name, default));
    var status = json.GetProperty("status").GetString();
    Check(json.GetProperty("complete").GetBoolean() == (status != "unknown"), "usage response completeness");
    return status;
}
async Task ExpectBlocked(int id)
{
    try { await repository.DeleteAsync(id, default); }
    catch (ApiProblem ex) when (ex.Status == 409)
    {
        Check(!await db.ExecuteScalarAsync<bool>("SELECT IsDeleted FROM dbo.AppChoices WHERE Id=@Id", new { Id = id }), "blocked deletion leaves choice unchanged");
        return;
    }
    throw new InvalidOperationException("Expected 409 for referenced or unknown usage.");
}
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.objects WHERE is_ms_shipped=0 AND type IN ('U','V','P','FN','IF','TF');") == 0, "database is empty");
await Install("Tables/001_AppChoicesGroups.sql");
await Install("Tables/019_AppChoices.sql");
await db.ExecuteAsync("""
    CREATE TABLE dbo.Employee (
        GenderChoiceId INT NULL REFERENCES dbo.AppChoices(Id),
        StatusChoiceId INT NOT NULL REFERENCES dbo.AppChoices(Id),
        EmploymentTypeChoiceId INT NULL REFERENCES dbo.AppChoices(Id),
        SourceChoiceId INT NULL REFERENCES dbo.AppChoices(Id));
    CREATE TABLE dbo.Documents (DocumentTypeChoiceId INT NULL REFERENCES dbo.AppChoices(Id), IsDeleted BIT NOT NULL);
    INSERT dbo.AppChoicesGroups(GroupKey,GroupName) VALUES (N'fixture',N'Fixture'),(N'other',N'Other');
    INSERT dbo.AppChoices(GroupId,ChoiceCode,ChoiceName) VALUES
        (1,N'gender',N'Gender'),(1,N'status',N'Status'),(1,N'employment',N'Employment'),(1,N'source',N'Source'),
        (1,N'doc',N'Doc'),(1,N'deleted-doc',N'Deleted Doc'),(1,N'unused',N'Unused'),(2,N'gender',N'Gender'),
        (1,N'quote',N'O''Brien');
    INSERT dbo.Employee VALUES (1,2,3,4);
    INSERT dbo.Documents VALUES (5,0),(6,1),(9,0);
    UPDATE dbo.AppChoices SET IsActive=0 WHERE Id=1;
    """);
await Install("StoredProcedures/USP_AppChoice_IsUsed.sql");
foreach (var name in new[] { "Gender", "Status", "Employment", "Source", "Doc" })
    Check(await Usage(1, name) == true, "referenced choice: " + name);
Check(await Usage(1, "Deleted Doc") == false, "deleted document ignored");
Check(await Usage(1, "Unused") == false, "unused choice");
Check(await Usage(2, "Gender") == false, "group isolation");
Check(await Usage(1, "Gender" + new string('x', 5000)) == false, "long name not truncated");
Check(await Usage(1, "O'Brien") == true, "quoted name parameterized");
Check(await Usage(null, "Gender") is null && await Usage(1, " ") is null, "invalid SQL input unknown");
Check(await Status(1, "Gender") == "used", "repository used");
Check(await Status(1, "Unused") == "unused", "repository unused");
Check(await Status(0, "Gender") == "unknown", "repository invalid ID unknown");
await ExpectBlocked(1);
await ExpectBlocked(5);
Check(await repository.DeleteAsync(6, default) && await repository.DeleteAsync(7, default), "unused choices soft-deleted");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppChoices WHERE Id IN (6,7) AND IsDeleted=1") == 2, "soft delete persisted");
Check(!await repository.DeleteAsync(999, default), "missing choice not deleted");
await using (var tx = await db.BeginTransactionAsync())
{
    await db.ExecuteAsync("INSERT dbo.Documents VALUES (8,0)", transaction: tx);
    Check(await Usage(2, "Gender", tx) == true, "SP sees caller transaction");
    await tx.RollbackAsync();
}
Check(await Usage(2, "Gender") == false, "caller rollback preserved");
await db.ExecuteAsync("UPDATE dbo.AppChoices SET IsDeleted=1 WHERE Id=1");
Check(await Usage(1, "Gender") == true, "historical choice reference preserved");
// Simulate an unknown result from an invalid deployment without changing production SQL.
await db.ExecuteAsync("ALTER PROCEDURE dbo.USP_AppChoice_IsUsed @GroupId INT, @Name NVARCHAR(MAX) AS SELECT CAST(NULL AS BIT);");
await ExpectBlocked(8);
await db.ExecuteAsync("DROP PROCEDURE dbo.USP_AppChoice_IsUsed;");
try { await repository.DeleteAsync(8, default); throw new InvalidOperationException("Missing SP allowed deletion."); }
catch (SqlException) { Check(!await db.ExecuteScalarAsync<bool>("SELECT IsDeleted FROM dbo.AppChoices WHERE Id=8"), "missing SP fails closed"); }
await Install("StoredProcedures/USP_AppChoice_IsUsed.sql");
await db.ExecuteAsync("DROP TABLE dbo.Employee;");
try { await repository.DeleteAsync(8, default); throw new InvalidOperationException("Missing schema allowed deletion."); }
catch (SqlException) { Check(!await db.ExecuteScalarAsync<bool>("SELECT IsDeleted FROM dbo.AppChoices WHERE Id=8"), "missing schema fails closed"); }
Console.WriteLine($"PASS: {checks} checks. Dispose of this fixture database manually.");
