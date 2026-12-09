using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.AspNetCore.Identity;

if(Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL")!="1")throw new Exception("Disposable SQL opt-in required.");
if(args[0]=="--extended"){await ExtendedChecks.Run(args[1],args[2]);return;}
if(args[0]=="--sql")
{
    var probeFixture=JsonDocument.Parse(await File.ReadAllTextAsync(args[1]));
    var connectionString=probeFixture.RootElement.GetProperty("connectionString").GetString();
    var builder=new SqlConnectionStringBuilder(connectionString);
    if(!Regex.IsMatch(builder.InitialCatalog,@"^PTSSelected_[a-f0-9]{32}$"))throw new Exception("Only this fixture's database is allowed.");
    await using var probe=new SqlConnection(connectionString);await probe.OpenAsync();
    var rows=await probe.QueryAsync(await File.ReadAllTextAsync(args[2]));Console.WriteLine(JsonSerializer.Serialize(rows));return;
}
var root=Path.GetFullPath(args[0]);var output=Environment.GetEnvironmentVariable("PTS_TEST_OUTPUT")??throw new Exception("Private test output required.");Directory.CreateDirectory(output);
var masterConnection=Environment.GetEnvironmentVariable("PTS_TEST_MASTER_SQL")??throw new Exception("Private SQL connection required.");
await using var master=new SqlConnection(masterConnection);await master.OpenAsync();
var database="PTSSelected_"+Guid.NewGuid().ToString("N");await master.ExecuteAsync($"CREATE DATABASE [{database}]; ALTER DATABASE [{database}] SET COMPATIBILITY_LEVEL = 150");
var connection=new SqlConnectionStringBuilder(masterConnection){InitialCatalog=database}.ConnectionString;
await File.WriteAllTextAsync(Path.Combine(output,"connection-string"),connection);
await using var db=new SqlConnection(connection);await db.OpenAsync();var checks=new List<string>();
void Check(bool passed,string name){if(!passed)throw new Exception("FAIL: "+name);checks.Add(name);Console.WriteLine("PASS: "+name);}
async Task Apply(string sql){foreach(var batch in Regex.Split(sql,@"^\s*GO\s*(?:--.*)?$",RegexOptions.Multiline|RegexOptions.IgnoreCase))if(!string.IsNullOrWhiteSpace(batch))await db.ExecuteAsync(Regex.Replace(batch,@"(?m)^:ON ERROR EXIT\s*$", ""),commandTimeout:180);}
// Current fresh-only workflow; historical upgrade/reapply assertions are superseded.
var combined = await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Combined_Setup.sql"));
await Apply(combined);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users") == 0 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee") == 0, "canonical fresh setup has no business accounts");
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Initialize_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Verify_Fresh_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/01_Install_Optional_Demo_Data.sql")));
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN(1030,1031,1032)")==3,"all retained/deleted/profile grids registered");
var users=(await db.QueryAsync<TestUser>("SELECT TOP(2) u.UserId,u.UserCode,e.EmployeeId FROM dbo.Users u JOIN dbo.Employee e ON e.UserId=u.UserId ORDER BY u.UserId")).ToArray();
Check(users.Length==2,"two isolated employee-linked accounts");
var password="Closure!"+Guid.NewGuid().ToString("N");
var hasher=new PasswordHasher<string>();
foreach(var u in users)await db.ExecuteAsync("UPDATE dbo.Users SET IsActive=1,IsSignInAllowed=1,ActivatedUtc=COALESCE(ActivatedUtc,SYSUTCDATETIME()),PasswordHash=@hash,FailedLoginCount=0,LockedUntilUtc=NULL WHERE UserId=@id;UPDATE dbo.Employee SET IsActive=1 WHERE EmployeeId=@employeeId",new{hash=hasher.HashPassword(u.UserCode,password),id=u.UserId,employeeId=u.EmployeeId});
var entityType=await db.ExecuteScalarAsync<int>("SELECT entityTypeId FROM dbo.EntityTypes WHERE entityTypeCode='EMP'");
var owner=users[0];
var asset=await db.ExecuteScalarAsync<int>("INSERT dbo.FileAsset(StorageKey,OriginalName,MimeType,ByteLength,Sha256,UploadedByUserId,AssetPurpose) OUTPUT INSERTED.Id VALUES(@key,'retained.pdf','application/pdf',10,@hash,@user,'Document')",new{key=Guid.NewGuid().ToString("N"),hash=new byte[32],user=owner.UserId});
var doc=await db.ExecuteScalarAsync<int>("DECLARE @created TABLE(Id int); INSERT dbo.Documents(EntityTypeId,EntityId,FileAssetId,Title,CreatedByUserId) OUTPUT INSERTED.DocumentId INTO @created VALUES(@type,@entity,@asset,'Version probe',@user); SELECT Id FROM @created;",new{type=entityType,entity=owner.EmployeeId.ToString(),asset,user=owner.UserId});
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.DocumentFileVersions WHERE DocumentId=@doc",new{doc})==1,"document insert appends initial version");
await db.ExecuteAsync("UPDATE dbo.Documents SET Title='Metadata only' WHERE DocumentId=@doc",new{doc});
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.DocumentFileVersions WHERE DocumentId=@doc",new{doc})==1,"metadata-only edit does not invent file version");
var immutable=false;try{await db.ExecuteAsync("UPDATE dbo.DocumentFileVersions SET VersionNo=99 WHERE DocumentId=@doc",new{doc});}catch(SqlException){immutable=true;}
Check(immutable,"retained versions reject mutation");
var safeKeys=await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.columns WHERE object_id IN(OBJECT_ID('dbo.DocumentFileVersions'),OBJECT_ID('dbo.DocumentOperations'),OBJECT_ID('dbo.ProfileFileVersions'),OBJECT_ID('dbo.UserRecoveryRequests'),OBJECT_ID('dbo.UserSignInEvents')) AND is_identity=1 AND TYPE_NAME(user_type_id)='int'");
Check(safeKeys==5,"new business keys use INT");
await db.ExecuteAsync("UPDATE dbo.Documents SET IsDeleted=1 WHERE DocumentId=@doc",new{doc});
var fixture=new{connectionString=connection,password,userId=users[0].UserId,otherId=users[1].UserId,userCode=users[0].UserCode,otherCode=users[1].UserCode,employeeId=users[0].EmployeeId,otherEmployeeId=users[1].EmployeeId,entityTypeId=entityType};
await File.WriteAllTextAsync(Path.Combine(output,"fixture.json"),JsonSerializer.Serialize(fixture));
await File.WriteAllTextAsync(Path.Combine(output,"sql-results.json"),JsonSerializer.Serialize(new{checks,passed=checks.Count,database},new JsonSerializerOptions{WriteIndented=true}));
Console.WriteLine($"SQL checks passed: {checks.Count}. Private fixture written.");
record TestUser(int UserId,string UserCode,int EmployeeId);
