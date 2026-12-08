using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Dapper;
if(Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL")!="1")throw new Exception("Disposable SQL required.");
var root=Path.GetFullPath(args[0]);var output=Environment.GetEnvironmentVariable("PTS_TEST_OUTPUT")!;Directory.CreateDirectory(output);
var masterString=Environment.GetEnvironmentVariable("PTS_TEST_MASTER_SQL")!;
await using var master=new SqlConnection(masterString);await master.OpenAsync();
var name="BTSControls_"+Guid.NewGuid().ToString("N");await master.ExecuteAsync($"CREATE DATABASE [{name}]; ALTER DATABASE [{name}] SET COMPATIBILITY_LEVEL = 150");
var connection=new SqlConnectionStringBuilder(masterString){InitialCatalog=name}.ConnectionString;
await using var db=new SqlConnection(connection);await db.OpenAsync();
async Task Apply(string sql){foreach(var batch in Regex.Split(sql,@"^\s*GO\s*$",RegexOptions.Multiline|RegexOptions.IgnoreCase))if(!string.IsNullOrWhiteSpace(batch))await db.ExecuteAsync(Regex.Replace(batch,@"(?m)^:ON ERROR EXIT\s*$", ""),commandTimeout:120);}
int checks=0;void Check(bool ok,string label){if(!ok)throw new Exception(label);checks++;Console.WriteLine("PASS: "+label);}
// Current fresh-only workflow; historical upgrade/reapply assertions are superseded.
var combined = await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Combined_Setup.sql"));
await Apply(combined);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users") == 0 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee") == 0, "canonical fresh setup has no business accounts");
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Initialize_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Verify_Fresh_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/01_Install_Optional_Demo_Data.sql")));
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE ColumnId IN(83750,83751,83807,83905)")==4,"four explicit AppColumns registered exactly once");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables")==56,"current canonical physical table inventory");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTabs")==49,"current canonical tabs retained");
await Apply((await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/02_Activate_Demo_Users.sql"))).Replace("= N'EMP-001';","= N'ALL';").Replace("@ActivatePendingUsers BIT = 0","@ActivatePendingUsers BIT = 1"));
var userId=await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='EMP-001'");var employeeId=await db.ExecuteScalarAsync<int>("SELECT EmployeeId FROM dbo.Employee WHERE EmployeeCode='EMP-001'");
await File.WriteAllTextAsync(Path.Combine(output,"connection-string"),connection);
await File.WriteAllTextAsync(Path.Combine(output,"fixture.json"),JsonSerializer.Serialize(new{userId,employeeId}));
try{await db.ExecuteAsync("UPDATE dbo.Department SET Category=N'invalid'");throw new Exception("Invalid category accepted");}catch(SqlException e)when(e.Number==547){Check(true,"SQL category constraint rejects invalid values");}
try{await db.ExecuteAsync("UPDATE dbo.Employee SET PreferredContactMethodsJson=N'{}'");throw new Exception("Non-array accepted");}catch(SqlException e)when(e.Number==547){Check(true,"SQL array constraint rejects objects");}
await File.WriteAllTextAsync(Path.Combine(output,"sql-controls-results.json"),JsonSerializer.Serialize(new{checks,upgrade=false,repeatMigration=false,freshCombined=true}));
