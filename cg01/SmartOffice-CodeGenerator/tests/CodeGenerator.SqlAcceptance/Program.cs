using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;

// Explicit operator test harness, separate from production Generator. Runtime secrets are environment-only.
if (args.Length < 2 || !Regex.IsMatch(args[0], "^[A-Za-z][A-Za-z0-9_]*$")) throw new ArgumentException("Supply an isolated database and SQL source.");
var connectionString = Environment.GetEnvironmentVariable("AC01_TEST_SQL") ?? throw new InvalidOperationException("Private isolated test connection required.");
var configuration = new SqlConnectionStringBuilder(connectionString) { InitialCatalog = args[0] };
await using var connection = new SqlConnection(configuration.ConnectionString);
await connection.OpenAsync();
var sql = File.Exists(args[1]) ? File.ReadAllText(args[1]) : args[1];
string? passwordHash = null;
if (args.Contains("--bootstrap"))
{
    var password = Environment.GetEnvironmentVariable("AC01_TEST_LOGIN_PASSWORD") ?? throw new InvalidOperationException("Unique test bootstrap credential required.");
    passwordHash = new PasswordHasher<object>().HashPassword(new object(), password);
    const string declaration = @"DECLARE\s+@PasswordHash\s+NVARCHAR\(400\)\s*=\s*N'[^']*';";
    if (Regex.Matches(sql, declaration, RegexOptions.IgnoreCase).Count != 1) throw new InvalidOperationException("Unexpected administrator SQL contract.");
    sql = Regex.Replace(sql, declaration, "DECLARE @PasswordHash NVARCHAR(400) = @BootstrapPasswordHash;", RegexOptions.IgnoreCase);
}
sql = Regex.Replace(sql, @"^\s*:ON\s+ERROR\s+EXIT\s*$", "", RegexOptions.Multiline | RegexOptions.IgnoreCase);
var batches = Regex.Split(sql, @"^\s*GO\s*(?:--[^\r\n]*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase);
var count = 0;
try
{
    foreach (var batch in batches.Where(b => !string.IsNullOrWhiteSpace(b)))
    {
        await using var command = new SqlCommand(batch, connection) { CommandTimeout = 180 };
        if (passwordHash is not null) command.Parameters.Add("@BootstrapPasswordHash", System.Data.SqlDbType.NVarChar, 400).Value = passwordHash;
        if (args.Contains("--query"))
        {
            await using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync()) Console.WriteLine(JsonSerializer.Serialize(
                Enumerable.Range(0, reader.FieldCount).ToDictionary(reader.GetName, i => reader.IsDBNull(i) ? null : reader.GetValue(i))));
        }
        else await command.ExecuteNonQueryAsync();
        count++;
    }
    Console.WriteLine($"PASS isolated SQL {args[0]}: {count} batch(es)");
}
catch (SqlException error)
{
    Console.Error.WriteLine($"SQL batch {count + 1}, error {error.Number}: {error.Message}");
    Environment.ExitCode = 1;
}
