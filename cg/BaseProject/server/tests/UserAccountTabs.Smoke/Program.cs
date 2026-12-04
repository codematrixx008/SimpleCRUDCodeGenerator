using System.Data;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Users;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Modules.Grids;
using Microsoft.AspNetCore.Identity;

if(Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL")!="1")throw new Exception("Requires disposable SQL opt-in.");
var root=Path.GetFullPath(args[0]);var output=Environment.GetEnvironmentVariable("PTS_TEST_OUTPUT")!;Directory.CreateDirectory(output);
var masterConnection=Environment.GetEnvironmentVariable("PTS_TEST_MASTER_SQL")!;
await using var master=new SqlConnection(masterConnection);await master.OpenAsync();
var name="BTSUserTabs_"+Guid.NewGuid().ToString("N");await master.ExecuteAsync($"CREATE DATABASE [{name}]; ALTER DATABASE [{name}] SET COMPATIBILITY_LEVEL = 150");
var connection=new SqlConnectionStringBuilder(masterConnection){InitialCatalog=name}.ConnectionString;
await File.WriteAllTextAsync(Path.Combine(output,"connection-string"),connection);
await using var db=new SqlConnection(connection);await db.OpenAsync();
int checks=0;void Check(bool v,string title){if(!v)throw new Exception("FAIL: "+title);checks++;Console.WriteLine("PASS: "+title);}
async Task Apply(string text){foreach(var batch in Regex.Split(text,@"^\s*GO\s*(?:--.*)?$",RegexOptions.Multiline|RegexOptions.IgnoreCase))if(!string.IsNullOrWhiteSpace(batch))await db.ExecuteAsync(Regex.Replace(batch,@"(?m)^:ON ERROR EXIT\s*$", ""),commandTimeout:120);}
// Current fresh-only workflow; historical upgrade/reapply assertions are superseded.
var combined = await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Combined_Setup.sql"));
await Apply(combined);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users") == 0 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee") == 0, "canonical fresh setup has no business accounts");
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Initialize_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Verify_Fresh_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/01_Install_Optional_Demo_Data.sql")));
await Apply((await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/02_Activate_Demo_Users.sql"))).Replace("= N'EMP-001';","= N'ALL';").Replace("@ActivatePendingUsers BIT = 0","@ActivatePendingUsers BIT = 1"));
var actor=await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='EMP-001'");var target=await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='EMP-002'");
var originalGuid=Guid.NewGuid();await db.ExecuteAsync("INSERT dbo.UserSessions(SessionId,UserId,ExpiresUtc,AbsoluteExpiresUtc) VALUES(@originalGuid,@target,DATEADD(hour,1,SYSUTCDATETIME()),DATEADD(day,1,SYSUTCDATETIME()))",new{originalGuid,target});
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserSessions WHERE SessionId=@originalGuid AND RecordId>0",new{originalGuid})==1,"fresh sessions expose a safe INT reference");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTabs WHERE TabId IN(2103,2104,2105)")==3&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppSections WHERE SectionId BETWEEN 210301 AND 210501")==6,"three child tabs and six real sections registered exactly once");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppLayoutMappings")==125,"all125 current layout mappings installed");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserAccountActivity WHERE TargetUserId=@target",new{target})==0,"new demo account history is not fabricated");
Check(await db.ExecuteScalarAsync<string>("SELECT TYPE_NAME(user_type_id) FROM sys.columns WHERE object_id=OBJECT_ID('dbo.UserAccountActivity') AND name='Id'")=="int","new activity primary key uses INT");
var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{["ConnectionStrings:DefaultConnection"]=connection}).Build();var factory=new SqlConnectionFactory(config);var security=new UserSecurityRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(factory));var accounts=new AccountRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(factory));var grid=new GridRepository(factory);
var summary=await security.GetAsync(target,default)??throw new Exception();Check(summary.PasswordSet&&summary.IsSignInAllowed&&summary.PasswordChangedUtc is null,"summary reports real state without inventing historical password dates");
var raw=JsonSerializer.Serialize(summary);Check(!raw.Contains("PasswordHash")&&!raw.Contains("SessionId")&&!raw.Contains("TokenHash"),"security summary contains no secrets");
Check(await security.GetAsync(int.MaxValue,default) is null,"missing security summary returns missing");
async Task Problem(Func<Task> call,int status,string label){try{await call();Check(false,label);}catch(ApiProblem e){Check(e.Status==status,label);}}
await Problem(async()=>{await security.Apply(actor,actor,new("disable",Convert.ToBase64String((await security.GetAsync(actor,default))!.RowVersion)),default);},422,"self-disable prevented");
await security.Apply(target,actor,new("unlock"),default);
await Problem(async()=>{await security.Apply(target,actor,new("disable",Convert.ToBase64String(summary.RowVersion)),default);},409,"stale security change rejected by rowVersion");
for(int i=0;i<5;i++)await security.LoginFailed("EMP-002",default);
summary=(await security.GetAsync(target,default))!;Check(summary.FailedLoginCount==5&&summary.LockedUntilUtc>DateTime.UtcNow,"five failed passwords trigger15-minute account lock");
Check(await accounts.FindLogin("EMP-002",default) is null,"locked account cannot authenticate");
var until=summary.LockedUntilUtc;await security.LoginFailed("EMP-002",default);Check((await security.GetAsync(target,default))!.LockedUntilUtc==until,"attempt against locked account does not extend lock");
await security.Apply(target,actor,new("unlock"),default);var account=(await accounts.FindLogin("EMP-002",default))!;
for(int i=0;i<5;i++)await security.LoginFailed("EMP-002",default);
Check(!await accounts.CreateSession(account,Guid.NewGuid(),false,DateTime.UtcNow,DateTime.UtcNow.AddHours(1),DateTime.UtcNow.AddDays(1),default),"session creation rechecks concurrent lock under write lock");
await db.ExecuteAsync("UPDATE dbo.Users SET LockedUntilUtc=DATEADD(minute,-1,SYSUTCDATETIME()) WHERE UserId=@target",new{target});await security.LoginFailed("EMP-002",default);
Check((await security.GetAsync(target,default))!.FailedLoginCount==1,"expired lock starts a new failed-attempt window");
Check(await accounts.CreateSession(account,Guid.NewGuid(),true,DateTime.UtcNow,DateTime.UtcNow.AddHours(1),DateTime.UtcNow.AddDays(1),default),"normal Remember Me session creation preserved");
Check((await security.GetAsync(target,default))!.FailedLoginCount==0,"successful login clears failed count");
var foreignSession=Guid.NewGuid();await db.ExecuteAsync("INSERT dbo.UserSessions(SessionId,UserId,ExpiresUtc,AbsoluteExpiresUtc) VALUES(@foreignSession,@actor,DATEADD(hour,1,SYSUTCDATETIME()),DATEADD(day,1,SYSUTCDATETIME()))",new{foreignSession,actor});
var foreignId=await db.ExecuteScalarAsync<int>("SELECT RecordId FROM dbo.UserSessions WHERE SessionId=@foreignSession",new{foreignSession});
await Problem(async()=>{await security.Apply(target,actor,new("revoke-selected",SessionIds:[foreignId]),default);},404,"cross-user session reference rejected");
var ownId=await db.ExecuteScalarAsync<int>("SELECT RecordId FROM dbo.UserSessions WHERE SessionId=@originalGuid",new{originalGuid});
Check(await security.Apply(target,actor,new("revoke-selected",SessionIds:[ownId]),default)==1,"selected session revoked through scoped public reference");
Check(await security.Apply(target,actor,new("revoke-selected",SessionIds:[ownId]),default)==0,"repeat revoke is safe and records NoChange");
var hash1=System.Security.Cryptography.RandomNumberGenerator.GetBytes(32);var hash2=System.Security.Cryptography.RandomNumberGenerator.GetBytes(32);
var reset1=await security.IssueReset(target,actor,hash1,default);await security.ResetDelivery(reset1.Id,target,actor,true,default);
var reset2=await security.IssueReset(target,actor,hash2,default);await security.ResetDelivery(reset2.Id,target,actor,true,default);
var password=new PasswordHasher<string>().HashPassword("reset","Demo-Employee-2026!");
Check(!await security.ConsumeReset(hash1,password,default),"new reset invalidates prior token");
var email=await db.ExecuteScalarAsync<string>("SELECT Email FROM dbo.Users WHERE UserCode='EMP-002'");await db.ExecuteAsync("UPDATE dbo.Users SET Email='changed@example.test' WHERE UserCode='EMP-002'");
Check(!await security.ConsumeReset(hash2,password,default),"recipient change invalidates outstanding reset");await db.ExecuteAsync("UPDATE dbo.Users SET Email=@email WHERE UserCode='EMP-002'",new{email});
Check(await security.ConsumeReset(hash2,password,default),"valid delivered reset changes password");
Check(!await security.ConsumeReset(hash2,password,default),"reset token is one-use");
Check((await security.GetAsync(target,default))!.PasswordChangedUtc?.Kind==DateTimeKind.Utc&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserSessions WHERE UserId=@target AND RevokedUtc IS NULL",new{target})==0,"reset stores UTC change time and revokes all target sessions");
var hash3=System.Security.Cryptography.RandomNumberGenerator.GetBytes(32);var reset3=await security.IssueReset(target,actor,hash3,default);await security.ResetDelivery(reset3.Id,target,actor,false,default);Check(!await security.ConsumeReset(hash3,password,default),"failed delivery token cannot reset password");
var hash4=System.Security.Cryptography.RandomNumberGenerator.GetBytes(32);var reset4=await security.IssueReset(target,actor,hash4,default);await security.ResetDelivery(reset4.Id,target,actor,true,default);await db.ExecuteAsync("UPDATE dbo.UserPasswordResets SET ExpiresUtc=DATEADD(minute,-1,SYSUTCDATETIME()) WHERE Id=@id",new{id=reset4.Id});Check(!await security.ConsumeReset(hash4,password,default),"expired token rejected");
summary=(await security.GetAsync(target,default))!;await security.Apply(target,actor,new("disable",Convert.ToBase64String(summary.RowVersion)),default);Check(await accounts.FindLogin("EMP-002",default) is null,"disabled account cannot sign in");summary=(await security.GetAsync(target,default))!;await security.Apply(target,actor,new("enable",Convert.ToBase64String(summary.RowVersion)),default);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserAccountActivity WHERE TargetUserId=@target AND ActorUserId=@actor AND Action='disable' AND Result='Succeeded'",new{target,actor})==1,"activity retains target and different operator actor");
for(var i=0;i<14;i++)await security.Record(target,actor,"TestAction","Succeeded",default);
object Query(int gridId,int targetId,int page=1)=>new{GridId=gridId,PageNumber=page,PageSize=10,IncludeSchema=true,ColumnIds=new[]{gridId==1026?84902:85002},ContextIds=new{userId=targetId},Sort=new[]{new{ColumnId=gridId==1026?84901:85001,Direction="desc"}}};
foreach(var gid in new[]{1026,1027}){
 var q=await grid.Query(JsonSerializer.SerializeToElement(Query(gid,target)),default,actor);Check(q.GetProperty("Schema").GetProperty("RowIdColumnId").GetInt32()==(gid==1026?84901:85001),"same shared processor returns registered schema "+gid);
 Check(q.GetProperty("Data").GetProperty("Rows").EnumerateArray().All(x=>x.GetProperty(gid==1026?"84902":"85002").GetInt32()==target),"every returned row belongs to requested user "+gid);
 var other=await grid.Query(JsonSerializer.SerializeToElement(Query(gid,actor)),default,actor);Check(other.GetProperty("Data").GetProperty("Rows").EnumerateArray().All(x=>x.GetProperty(gid==1026?"84902":"85002").GetInt32()==actor),"switching target re-scopes rows "+gid);
 try{await grid.Query(JsonSerializer.SerializeToElement(new{GridId=gid,PageNumber=1,PageSize=10}),default,actor);Check(false,"missing user rejected");}catch(SqlException ex){Check(ex.Number==51740,"missing selected user rejected "+gid);}
 var chooser=await grid.Chooser(gid,default,actor);Check(!chooser.GetRawText().Contains("SessionId")&&!chooser.GetRawText().Contains("TokenHash"),"safe chooser "+gid);
}
Check((await grid.Query(JsonSerializer.SerializeToElement(Query(1027,target,2)),default,actor)).GetProperty("Data").GetProperty("Rows").GetArrayLength()==10,"activity server pagination spans multiple pages");
var raceHash=System.Security.Cryptography.RandomNumberGenerator.GetBytes(32);var race=await security.IssueReset(target,actor,raceHash,default);await security.ResetDelivery(race.Id,target,actor,true,default);
var winners=await Task.WhenAll(security.ConsumeReset(raceHash,password,default),security.ConsumeReset(raceHash,password,default));
Check(winners.Count(x=>x)==1,"concurrent reset consumption allows exactly one winner");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE TableId=8470 AND ColumnId IN(84708,84709,84710)")==3,"persisted security fields registered in AppColumns without exposing them in account grid");
// Fixture leaves fresh active sessions for HTTP/UI operations; no private raw token leaves this test.
await accounts.CreateSession((await accounts.FindLogin("EMP-002",default))!,Guid.NewGuid(),false,DateTime.UtcNow,DateTime.UtcNow.AddHours(1),DateTime.UtcNow.AddDays(1),default);
// Additional pending Employee/account for actual email activation acceptance.
var pendingEmployee=await db.ExecuteScalarAsync<int>("""
 DECLARE @InsertedEmployee TABLE(EmployeeId int);
 INSERT dbo.Employee(EmployeeCode,FullName,Description,Email,Quantity,SalaryAmount,SalaryCurrencyId,GrowthPercent,StatusChoiceId)
 OUTPUT INSERTED.EmployeeId INTO @InsertedEmployee
 SELECT 'TAB-PENDING','Pending Tab User','Fixture','pending@example.test',0,0,SalaryCurrencyId,0,StatusChoiceId FROM dbo.Employee WHERE EmployeeCode='EMP-001';
 SELECT EmployeeId FROM @InsertedEmployee;
 """);
var pendingId=await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Employee WHERE EmployeeId=@pendingEmployee;",new{pendingEmployee});
await File.WriteAllTextAsync(Path.Combine(output,"fixture.json"),JsonSerializer.Serialize(new{userId=actor,otherId=target,foreignSessionId=foreignId,pendingId}));
var fresh="BTSUserTabsFresh_"+Guid.NewGuid().ToString("N");await master.ExecuteAsync($"CREATE DATABASE [{fresh}]");db.ChangeDatabase(fresh);await Apply(combined);Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTabs")==49&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables")==56,"complete fresh setup creates49 tabs and56 physical tables");
await File.WriteAllTextAsync(Path.Combine(output,"sql-tabs-results.json"),JsonSerializer.Serialize(new{checks,upgrade=false,repeatMigration=false,freshCombined=true}));Console.WriteLine($"PASS: {checks} User child-tab SQL checks.");
