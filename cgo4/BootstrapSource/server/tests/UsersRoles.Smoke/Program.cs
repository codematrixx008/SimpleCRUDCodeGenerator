using System.Data;
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Shared.Application;
using ptsOffice.Api.Modules.Grids;
using ptsOffice.Api.Modules.Roles;
using ptsOffice.Api.Modules.Users;

if(Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL")!="1") throw new Exception("Use an explicitly disposable SQL environment.");
var root=Path.GetFullPath(args.Length>0?args[0]:".");
var output=Environment.GetEnvironmentVariable("PTS_TEST_OUTPUT")??throw new Exception("PTS_TEST_OUTPUT is required outside source.");
Directory.CreateDirectory(output);
var masterConnection=Environment.GetEnvironmentVariable("PTS_TEST_MASTER_SQL")??throw new Exception("PTS_TEST_MASTER_SQL is required.");
await using var master=new SqlConnection(masterConnection);await master.OpenAsync();
var databaseName="BTSUsersRoles_"+Guid.NewGuid().ToString("N");
await master.ExecuteAsync($"CREATE DATABASE [{databaseName}]; ALTER DATABASE [{databaseName}] SET COMPATIBILITY_LEVEL = 150");
var connectionString=new SqlConnectionStringBuilder(masterConnection){InitialCatalog=databaseName}.ConnectionString;
await File.WriteAllTextAsync(Path.Combine(output,"connection-string"),connectionString);
await using var db=new SqlConnection(connectionString);await db.OpenAsync();
int checks=0;void Check(bool value,string title){if(!value)throw new Exception("FAIL: "+title);checks++;Console.WriteLine("PASS: "+title);}
async Task Apply(string s){foreach(var b in Regex.Split(s,@"^\s*GO\s*(?:--.*)?$",RegexOptions.Multiline|RegexOptions.IgnoreCase))if(!string.IsNullOrWhiteSpace(b))await db.ExecuteAsync(Regex.Replace(b,@"(?m)^:ON ERROR EXIT\s*$", ""),commandTimeout:120);}
// Current fresh-only workflow; historical upgrade/reapply assertions are superseded.
var combined = await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Combined_Setup.sql"));
await Apply(combined);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users") == 0 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee") == 0, "canonical fresh setup has no business accounts");
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Initialize_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Verify_Fresh_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/01_Install_Optional_Demo_Data.sql")));
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTables WHERE TableId IN(8470,8480)")==2,"both physical roots are registered once");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE TableId IN(8470,8480)")==16,"safe account and Role column identities registered");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN(1024,1025)")==2&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGridSources WHERE GridId IN(1024,1025)")==2,"GridIds and single root sources registered once");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGridColumns WHERE GridId IN(1024,1025)")==13,"all default/chooser columns registered");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppPages WHERE PageId IN(2100,2200)")==2&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTabs WHERE TabId IN(2101,2102,2201,2202)")==4,"two separate modules with four List/Detail tabs");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppSections WHERE SectionId IN(210201,220201)")==2&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppLayoutMappings WHERE LayoutId IN(900012,900013,910025,910026,910027,910028,930029,930030)")==8,"form section and layout hierarchy registered without orphan nodes");
Check(await db.ExecuteScalarAsync<string>("SELECT TYPE_NAME(user_type_id) FROM sys.columns WHERE object_id=OBJECT_ID('dbo.Roles') AND name='Id'")=="int","new Role primary key is INT");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE TableId=8470 AND ColumnName IN('PasswordHash','TokenHash','SessionId')")==0,"credential columns are not registered");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables WHERE name IN('Permissions','RolePermissions')")==0,"deferred permission tables remain absent");
var activation=await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/02_Activate_Demo_Users.sql"));
await Apply(activation.Replace("= N'EMP-001';","= N'ALL';").Replace("@ActivatePendingUsers BIT = 0","@ActivatePendingUsers BIT = 1"));
var userId=await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode=N'EMP-001'");
var otherId=await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode=N'EMP-002'");
var configuration=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{["ConnectionStrings:DefaultConnection"]=connectionString,["UserManagement:Enabled"]="true",["UserManagement:AllowedUserIds:0"]=userId.ToString()}).Build();
var access=new UserManagementAccess(configuration);
ClaimsPrincipal Actor(int id)=>new(new ClaimsIdentity(new[]{new Claim("pts_user_id",id.ToString())},"EmployeeSession"));
Check(access.CanManage(Actor(userId))&&!access.CanManage(Actor(otherId))&&!new UserManagementAccess(new ConfigurationBuilder().Build()).CanManage(Actor(userId)),"operator gate requires local identity and explicit enabled user/role authorization");
var users=new UserRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(new SqlConnectionFactory(configuration)));
var user=await users.GetAsync(userId,CancellationToken.None);
Check(user?.Email is not null && user.UserCode=="EMP-001"&&user.CreatedUtc.Kind==DateTimeKind.Utc&&user.ActivatedUtc?.Kind==DateTimeKind.Utc,"read-only User DTO returns the existing linked account and explicit UTC");
var serialized=JsonSerializer.Serialize(user);
Check(!serialized.Contains("PasswordHash")&&!serialized.Contains("TokenHash"),"safe DTO excludes account credentials");
Check(await users.GetAsync(int.MaxValue,CancellationToken.None) is null,"unknown account does not fabricate a record");
var roleConnections=new SqlConnectionFactory(configuration);
var roleDb = new DbExecutor(roleConnections);
var roles=new RoleRepository(roleDb);
var roleService=new RoleService(roleDb,roles);
JsonElement Input(object o)=>JsonSerializer.SerializeToElement(o);
async Task<RoleDto?> SaveRole(int? id,JsonElement body,CancellationToken ct) => id.HasValue
    ? await roleService.PatchAsync(id.Value,RoleHttpRequestReader.Patch(body),ct)
    : await roleService.CreateAsync(RoleHttpRequestReader.Create(body),ct);
var role=await SaveRole(null,Input(new{code="HR_TEAM",name="HR Team",description="People team",isActive=true}),CancellationToken.None)??throw new Exception("Role save missing");
Check(role.Id>0&&role.Code=="HR_TEAM"&&role.CreatedUtc.Kind==DateTimeKind.Utc,"Role create follows reference repository with INT identity and UTC");
var originalVersion=Convert.ToBase64String(role.RowVersion);
var changed=await SaveRole(role.Id,Input(new{name="HR Team Updated",rowVersion=originalVersion}),CancellationToken.None)??throw new Exception("Role update missing");
Check(changed.Name=="HR Team Updated"&&Convert.ToBase64String(changed.RowVersion)!=originalVersion,"Role patch preserves other values and rotates rowVersion");
try{await SaveRole(role.Id,Input(new{name="Stale",rowVersion=originalVersion}),CancellationToken.None);Check(false,"stale update rejected");}catch(ApplicationFailure ex){Check(ex.Kind==ApplicationFailureKind.Conflict&&ex.Code=="ROW_VERSION_CONFLICT","stale Role update returns 409");}
foreach(var invalid in new[]{Input(new{code="",name="Bad"}),Input(new{code="XX",name=""}),Input(new{code="X",name="Bad",unexpected="field"}),Input(new{code="X",name="Bad",description=new string('x',501)})}){
 try{await SaveRole(null,invalid,CancellationToken.None);Check(false,"invalid Role rejected");}catch(ApplicationFailure ex){Check(ex.Kind==ApplicationFailureKind.Validation,"invalid Role write rejected by reference validation");}}
try{await SaveRole(null,Input(new{code="HR_TEAM",name="Duplicate"}),CancellationToken.None);Check(false,"duplicate code rejected");}catch(SqlException ex){Check(ex.Number is 2601 or 2627,"duplicate Role code rejected by SQL unique constraint");}
for(int i=0;i<29;i++)await SaveRole(null,Input(new{code="TEST_"+i,name="Test Role "+i.ToString("00"),isActive=i%2==0}),CancellationToken.None);
var grid=new GridRepository(new SqlConnectionFactory(configuration));
object Request(int id,int page=1,int size=25,object? filters=null)=>new{GridId=id,PageNumber=page,PageSize=size,IncludeSchema=true,ContextIds=new{},Sort=new[]{new{ColumnId=id==1024?84701:84801,Direction="asc"}},Filters=filters??new{Columns=new{},Advanced=new{Id="root",Combinator="and",Rules=Array.Empty<object>()}},Search=""};
var rolePage=await grid.Query(Input(Request(1025)),CancellationToken.None,userId);
Check(rolePage.GetProperty("Schema").GetProperty("RowIdColumnId").GetInt32()==84801&&rolePage.GetProperty("Data").GetProperty("TotalCount").GetInt32()==31&&rolePage.GetProperty("Data").GetProperty("Rows").GetArrayLength()==25,"Role GridId uses existing schema, total count and bounded first page");
Check((await grid.Query(Input(Request(1025,2)),CancellationToken.None,userId)).GetProperty("Data").GetProperty("Rows").GetArrayLength()==6,"Role second page returns remaining saved records");
var userPage=await grid.Query(Input(Request(1024)),CancellationToken.None,userId);
Check(userPage.GetProperty("Schema").GetProperty("RowIdColumnId").GetInt32()==84701&&userPage.GetProperty("Data").GetProperty("TotalCount").GetInt32()>=2,"Users GridId reads the existing account table");
var chooser=await grid.Chooser(1024,CancellationToken.None,userId);
Check(!chooser.GetRawText().Contains("PasswordHash")&&!chooser.GetRawText().Contains("TokenHash"),"Users chooser excludes secret metadata");
var filter=Input(Request(1025,filters:new{Columns=new{},Advanced=new{Id="active",Combinator="and",Rules=new[]{new{ColumnId=84805,Operator="isTrue"}}}}));
Check((await grid.Query(filter,CancellationToken.None,userId)).GetProperty("Data").GetProperty("TotalCount").GetInt32()==17,"existing numeric column filters execute server-side");
try{await grid.Query(Input(new{GridId=1024,PageNumber=1,PageSize=25,ColumnIds=new[]{84701,84799}}),CancellationToken.None,userId);Check(false,"unknown account column rejected");}catch(SqlException ex){Check(ex.Number is >=51200 and <=51399,"explicit unknown account projection rejected");}
// Prove a bad account metadata edit cannot expose a credential through the shared SQL engine.
await db.ExecuteAsync("INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType) VALUES(84799,8470,'PasswordHash','text'); INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable) VALUES(1024,84799,'Secret',8,0,0,'text',1)");
try{await grid.Chooser(1024,CancellationToken.None,userId);Check(false,"credential metadata rejected");}catch(SqlException ex){Check(ex.Number==51207,"SQL rejects accidental credential metadata expansion even in chooser");}
await db.ExecuteAsync("DELETE dbo.AppGridColumns WHERE GridId=1024 AND ColumnId=84799; DELETE dbo.AppColumns WHERE ColumnId=84799");
var temporary=await SaveRole(null,Input(new{code="DELETE_ME",name="Delete test"}),CancellationToken.None)??throw new Exception();
Check(await roles.DeleteAsync(temporary.Id,CancellationToken.None)&&await roles.GetAsync(temporary.Id,CancellationToken.None) is null,"Role delete uses the existing simple master pattern");
Check(!await roles.DeleteAsync(int.MaxValue,CancellationToken.None),"missing Role delete is a safe not-found result");
await File.WriteAllTextAsync(Path.Combine(output,"fixture.json"),JsonSerializer.Serialize(new{databaseName,userId,otherId,roleId=role.Id,roleCount=31,checks}));
var freshDatabase="BTSUsersRolesFresh_"+Guid.NewGuid().ToString("N");await master.ExecuteAsync($"CREATE DATABASE [{freshDatabase}]");db.ChangeDatabase(freshDatabase);await Apply(combined);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN(1024,1025)")==2&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppPages")==15,"full generated fresh setup includes the complete new module metadata");
await File.WriteAllTextAsync(Path.Combine(output,"sql-results.json"),JsonSerializer.Serialize(new{checks,upgrade=false,repeatMigration=false,freshCombined=true}));
Console.WriteLine($"PASS: {checks} disposable Users/Roles SQL/repository checks.");
