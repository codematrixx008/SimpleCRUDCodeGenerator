using System.Security.Claims;
using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.DataProtection;
using ptsOffice.Api.Modules.ApplicationLogs;
using ptsOffice.Api.Infrastructure.Http;
using System.Data;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Dapper;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Services.Logging;
using ptsOffice.Api.Modules.Grids;
using ptsOffice.Api.Configuration;

if (Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL") != "1") throw new Exception("Requires PTS_TEST_DISPOSABLE_SQL=1 and a disposable SQL server.");
var root = Path.GetFullPath(args.Length > 0 ? args[0] : ".");
var output = Path.GetFullPath(Environment.GetEnvironmentVariable("PTS_TEST_OUTPUT") ?? Path.Combine(Path.GetTempPath(), "BTS-Log-Viewer-Test"));
Directory.CreateDirectory(output);
var masterConnection = Environment.GetEnvironmentVariable("PTS_TEST_MASTER_SQL") ?? throw new Exception("PTS_TEST_MASTER_SQL is required.");
var databaseName = "BTSLogViewer_" + Guid.NewGuid().ToString("N");
await using var master = new SqlConnection(masterConnection);
await master.OpenAsync();
await master.ExecuteAsync($"CREATE DATABASE [{databaseName}];");
var connectionString = new SqlConnectionStringBuilder(masterConnection) { InitialCatalog = databaseName }.ConnectionString;
await File.WriteAllTextAsync(Path.Combine(output,"connection-string"), connectionString);
await using var db = new SqlConnection(connectionString);
await db.OpenAsync();
var checks = 0;
void Check(bool condition, string name) { if (!condition) throw new Exception("FAIL: " + name); checks++; Console.WriteLine("PASS: " + name); }
var actor = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("pts_user_id", "101") }, "EmployeeSession"));
var secondActor = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("pts_user_id", "102") }, "EmployeeSession"));
var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> {
  ["Application:Code"]="PTS_OFFICE_EMPLOYEE",["Application:Name"]="PTS Office Employee",
  ["ApplicationLogViewer:Enabled"]="true",["ApplicationLogViewer:AllowedUserIds:0"]="101",["ApplicationLogViewer:AllowedUserIds:1"]="102" }).Build();
var access = new ApplicationLogsAccess(settings);
Check(!new ApplicationLogsAccess(new ConfigurationBuilder().Build()).CanView(actor), "off or empty operator configuration denies access");
var identity = ApplicationIdentity.FromConfiguration(settings);
var protection = new EphemeralDataProtectionProvider();
var contexts = new ApplicationLogContexts(protection, access, identity);
var boundScope = new ApplicationLogScope { Application=identity.Code, UserId=101, ExpiresUtc=DateTime.UtcNow.AddHours(1) };
var boundToken = contexts.Protect(boundScope);
Check(contexts.Read(boundToken,actor,"list").UserId==101,"protected context accepts its authorized account");
foreach (var (token,principal,kind,label) in new[] {
 (boundToken,secondActor,"list","context cannot cross accounts even when both are operators"),
 (contexts.Protect(boundScope with { ExpiresUtc=DateTime.UtcNow.AddSeconds(-1) }),actor,"list","expired query context is rejected"),
 (boundToken,actor,"timeline","context kind cannot be changed") }) {
 try { contexts.Read(token,principal,kind);Check(false,label); }
 catch(ApiProblem ex) {Check(ex.Status==400,label);}
}
async Task Apply(string script)
{
    foreach (var batch in Regex.Split(script, @"^\s*GO\s*(?:--.*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase))
        if (!string.IsNullOrWhiteSpace(batch)) await db.ExecuteAsync(batch, commandTimeout:120);
}
var combined = await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Combined_Setup.sql"));
combined = Regex.Replace(combined, @"(?m)^:ON ERROR EXIT\s*$", "");
await Apply(combined);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN (1021,1022)")==2,"required diagnostic grids seeded");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId=1023")==0,"retired diagnostic grid absent");
Check(await db.ExecuteScalarAsync<string>("SELECT TabType FROM dbo.AppTabs WHERE TabId=2001")=="List","standard List navigation seeded");
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Initialize_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Verify_Fresh_Administrator.sql")));
await Apply(await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/01_Install_Optional_Demo_Data.sql")));
var activation = await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/OptionalDemo/02_Activate_Demo_Users.sql"));
await Apply(activation.Replace("= N'EMP-001';","= N'ALL';").Replace("@ActivatePendingUsers BIT = 0","@ActivatePendingUsers BIT = 1"));
var userId = await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode=N'EMP-001';");
var otherId = await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode=N'EMP-002';");
async Task<long> Add(string kind,string level,string? request,int? status,string? outcome="Failed",string? message="Fixture message",string? stack=null,string? module="ViewerFixture", int? actor=null)
{
    return await db.ExecuteScalarAsync<long>("""
       INSERT dbo.ApplicationLogs(EventId,CreatedUtc,Application,EventKind,LogType,Severity,Source,RequestId,UserId,Module,Message,Exception,OtherInfo,StatusCode,Outcome,DurationMs)
       OUTPUT INSERTED.ApplicationLogId VALUES(NEWID(),SYSUTCDATETIME(),N'PTS_OFFICE_EMPLOYEE',@kind,@level,'High','Fixture.Method',@request,@actor,@module,@message,@stack,N'{"name":"<literal>"}',@status,@outcome,12.5);
       """, new {kind,level,request,status,outcome,message,stack,module,actor=actor??userId});
}
var exception = await Add("Exception","Error","failed-1",null,stack:"System.InvalidOperationException: Fixture error\n at Fixture.Save()",message:"<img src=x onerror=alert(1)> literal exception");
await Add("ApiRequest","Error","failed-1",500);
await Add("ApplicationEvent","Warning","validation-1",null);
await Add("ApiRequest","Warning","validation-1",422);
await Add("ApiRequest","Warning","cancelled-1",499,"Cancelled");
await Add("ApiRequest","Error","partial-1",200);
await Add("FrontendError","Error","browser-report",null);
await Add("ApiRequest","Information","browser-report",202,"Succeeded",module:"Diagnostics");
await Add("ApiRequest","Information","viewer-read",200,"Succeeded",module:"ApplicationLogs");
await Add("ApplicationEvent","Error",null,null);
var noRequest = await db.ExecuteScalarAsync<long>("SELECT MAX(ApplicationLogId) FROM dbo.ApplicationLogs");
for(var i=0;i<31;i++) await Add("ApplicationEvent","Information","information-"+i,null,"Succeeded");
var max = await db.ExecuteScalarAsync<long>("SELECT MAX(ApplicationLogId) FROM dbo.ApplicationLogs");
var from=DateTime.UtcNow.AddDays(-1);var until=DateTime.UtcNow.AddMinutes(1);
var scope = new {application="PTS_OFFICE_EMPLOYEE",fromUtc=from.ToString("O"),toUtc=until.ToString("O"),maxId=max.ToString(),module=(string?)null,source=(string?)null,search=(string?)null,userId=(int?)null,level=(string?)null,eventKind=(string?)null,status=(int?)null,selectedId=(string?)null};
async Task<JsonElement> Query(object request, string op="Query")
{
 var p=new DynamicParameters();p.Add("Operation",op);p.Add("RequestJson",JsonSerializer.Serialize(request));p.Add("UserId",userId);p.Add("ResponseJson",dbType:DbType.String,direction:ParameterDirection.Output,size:-1);
 await db.ExecuteAsync("dbo.USP_ApplicationLogsGrid_Execute",p,commandType:CommandType.StoredProcedure,commandTimeout:10);
 return JsonDocument.Parse(p.Get<string>("ResponseJson")).RootElement.Clone();
}
object Request(int grid=1021,int page=1,object? context=null,object? filters=null,object? sort=null,int size=25) => new {GridId=grid,PageNumber=page,PageSize=size,IncludeSchema=true,ContextIds=context??scope, Filters=filters,Sort=sort};
var first=await Query(Request());
Check(first.GetProperty("Schema").GetProperty("RowIdColumnId").GetInt32()==84501,"GridId schema resolves the registered ApplicationLogs row key");
var data=first.GetProperty("Data");
Check(data.GetProperty("TotalCount").GetInt32()==40 && data.GetProperty("Rows").GetArrayLength()==25,"server page size/count excludes successful viewer self-noise");
var second=await Query(Request(page:2));
Check(second.GetProperty("Data").GetProperty("Rows").GetArrayLength()==15,"second bounded page returns remaining rows");
Check(!data.GetProperty("Rows")[0].TryGetProperty("Exception",out _) && !data.GetProperty("Rows")[0].TryGetProperty("OtherInfo",out _),"list projection excludes stack and context");
var ids = data.GetProperty("Rows").EnumerateArray().Select(row=>row.GetProperty("84501").GetString()).ToArray();
Check(ids.Distinct().Count()==25,"stable row keys are decimal strings");
await Add("Exception","Error","after-snapshot",500);
var frozen=await Query(Request());
Check(frozen.GetProperty("Data").GetProperty("TotalCount").GetInt32()==40,"new insert is excluded by fixed high-water mark");
var filtered=await Query(Request(filters:new {Advanced=new {Combinator="and",Rules=new[]{new {ColumnId=84505,Operator="equals",Value="Error"}}}}));
Check(filtered.GetProperty("Data").GetProperty("TotalCount").GetInt32()==5,"numeric ColumnId condition filters execute through the shared SP");
var selectedScope = new {scope.application,scope.fromUtc,scope.toUtc,scope.maxId,selectedId=exception.ToString()};
var timeline=await Query(Request(1022,context:selectedScope));
Check(timeline.GetProperty("Data").GetProperty("TotalCount").GetInt32()==2,"timeline includes exception plus request summary, regardless of list level filter");
var totalBefore=await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.ApplicationLogs");
try { await Query(Request(sort:new[]{new {ColumnId=999999,Direction="asc;DROP TABLE dbo.Users"}}));Check(false,"sort injection rejected"); }
catch(SqlException ex){Check(ex.Number==51234,"sort injection rejected");}
try { await Query(Request(),"Export");Check(false,"diagnostic exports rejected"); }
catch(SqlException ex){Check(ex.Number==51200,"diagnostic exports rejected");}
var summary=await db.QuerySingleAsync("""
 SELECT (SELECT COUNT(*) FROM (SELECT DISTINCT RequestId FROM dbo.fn_ApplicationLogViewerRows(@Application,@from,@until,@max,NULL,NULL,NULL,NULL,NULL,NULL,NULL)
 WHERE EventKind='ApiRequest' AND ISNULL(StatusCode,0)<>499 AND (StatusCode>=500 OR LogType IN ('Error','Critical'))) r) failed,
 (SELECT COUNT(*) FROM dbo.fn_ApplicationLogViewerRows(@Application,@from,@until,@max,NULL,NULL,NULL,NULL,NULL,NULL,NULL) WHERE EventKind='Exception' AND LogType IN ('Error','Critical')) exceptions;
 """,new {Application=scope.application,from,until,max});
Check((int)summary.failed==2 && (int)summary.exceptions==1,"one request failure is not double-counted with exception event; partial HTTP200 failure counted");
// Preserve exact keys beyond JavaScript's safe integer range.
await db.ExecuteAsync("DBCC CHECKIDENT ('dbo.ApplicationLogs', RESEED, 9007199254740993) WITH NO_INFOMSGS;");
var bigId=await Add("Exception","Error","big-id",null);
var bigRequest=new {GridId=1021,PageNumber=1,PageSize=25,IncludeSchema=true,ContextIds=new {scope.application,scope.fromUtc,scope.toUtc,maxId=bigId.ToString()}};
var bigRows=(await Query(bigRequest)).GetProperty("Data").GetProperty("Rows");
Check(bigRows[0].GetProperty("84501").GetString()==bigId.ToString(),"bigint keys beyond JS safe integer range survive SQL/JSON exactly");
try { await Query(Request(1023)); Check(false,"retired grid is rejected"); }
catch(SqlException ex) when(ex.Number==51202) { Check(true,"retired grid is rejected"); }
// Representative bounded read: 10,000 diagnostic events.
await db.ExecuteAsync("""
  ;WITH numbers AS (SELECT TOP (10000) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) n FROM sys.all_objects a CROSS JOIN sys.all_objects b)
  INSERT dbo.ApplicationLogs(EventId,CreatedUtc,Application,EventKind,LogType,Severity,Source,Module,Message,Exception,RequestId,UserId)
  SELECT NEWID(),SYSUTCDATETIME(),N'PTS_OFFICE_EMPLOYEE','Exception','Error','High','Perf.Method','PerformanceFixture',
    N'Error '+CONVERT(nvarchar(10),n%100),N'InvalidOperationException: perf '+CONVERT(nvarchar(10),n%100),N'perf-'+CONVERT(nvarchar(10),n),@userId
  FROM numbers;
  """,new {userId});
var perfMax=await db.ExecuteScalarAsync<long>("SELECT MAX(ApplicationLogId) FROM dbo.ApplicationLogs");
var perfScope=new {scope.application,scope.fromUtc,scope.toUtc,maxId=perfMax.ToString(),module="PerformanceFixture"};
var elapsed=System.Diagnostics.Stopwatch.StartNew();
var perfPage=await Query(Request(1021,context:perfScope));elapsed.Stop();
Check(perfPage.GetProperty("Data").GetProperty("TotalCount").GetInt32()==10000 && perfPage.GetProperty("Data").GetProperty("Rows").GetArrayLength()==25,
    "10,000 diagnostic events produce a correctly paged list");
var repository = new ApplicationLogRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(new SqlConnectionFactory(new ConfigurationBuilder()
    .AddInMemoryCollection(new Dictionary<string,string?> { ["ConnectionStrings:DefaultConnection"]=connectionString }).Build())), new SqlConnectionFactory(new ConfigurationBuilder()
    .AddInMemoryCollection(new Dictionary<string,string?> { ["ConnectionStrings:DefaultConnection"]=connectionString }).Build()),
    new UtilLog(new DiscardWriter(),new UnexpectedFallback(),new HttpContextAccessor(),Options.Create(new UtilLogOptions()), identity));
var boundedId=await Add("Exception","Error",null,null,stack:new string('x',70000),module:"BoundsFixture");
await db.ExecuteAsync("UPDATE dbo.ApplicationLogs SET OtherInfo=REPLICATE(CONVERT(nvarchar(max),'y'),70000) WHERE ApplicationLogId=@boundedId",new {boundedId});
var bounded=await repository.Detail(boundedId,"PTS_OFFICE_EMPLOYEE",CancellationToken.None);
Check(bounded.Exception?.Length==65536 && bounded.OtherInfo?.Length==65536 && bounded.ExceptionTruncated && bounded.ContextTruncated,"actual detail repository bounds oversized stack and context with truncation flags");
await db.ExecuteAsync("DELETE dbo.ApplicationLogs WHERE ApplicationLogId=@boundedId",new {boundedId});
try {await repository.Detail(boundedId,"PTS_OFFICE_EMPLOYEE",CancellationToken.None);Check(false,"retained-away event is unavailable");}
catch(ApiProblem ex){Check(ex.Status==404,"retention deletion returns a safe 404 from the actual detail repository");}
await using(var blocker=new SqlConnection(connectionString)) {
    await blocker.OpenAsync();
    await using var transaction=await blocker.BeginTransactionAsync();
    try {
        await blocker.ExecuteAsync("SELECT TOP (1) ApplicationLogId FROM dbo.ApplicationLogs WITH (TABLOCKX,HOLDLOCK)",transaction:transaction);
        using var cancel=new CancellationTokenSource(TimeSpan.FromMilliseconds(150));
        var timer=System.Diagnostics.Stopwatch.StartNew();
        try {await repository.HighWatermark(identity.Code, cancel.Token);Check(false,"blocked log query honors cancellation");}
        catch(OperationCanceledException){Check(timer.Elapsed<TimeSpan.FromSeconds(5),"blocked log query honors caller cancellation before timeout");}
        using var gridCancel=new CancellationTokenSource(TimeSpan.FromMilliseconds(150));
        timer.Restart();
        try {await new GridRepository(new SqlConnectionFactory(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["ConnectionStrings:DefaultConnection"]=connectionString }).Build()))
            .Query(JsonSerializer.SerializeToElement(Request()),gridCancel.Token,userId);Check(false,"diagnostic GridId cancellation");}
        catch(OperationCanceledException){Check(timer.Elapsed<TimeSpan.FromSeconds(5),"actual diagnostic GridId query normalizes SQL caller cancellation");}
        timer.Restart();
        try {await repository.HighWatermark(identity.Code, CancellationToken.None);Check(false,"blocked log query has a bounded SQL timeout");}
        catch(SqlException ex) when(ex.Number==-2){Check(timer.Elapsed>=TimeSpan.FromSeconds(9) && timer.Elapsed<TimeSpan.FromSeconds(25),"blocked log query enforces its actual 10-second SQL timeout");}
    } finally {await transaction.RollbackAsync();}
}
await File.WriteAllTextAsync(Path.Combine(output,"performance.json"),JsonSerializer.Serialize(new {events=10000,pageSize=25,milliseconds=elapsed.Elapsed.TotalMilliseconds,queryTimeoutSeconds=10}));
await File.WriteAllTextAsync(Path.Combine(output,"fixture.json"),JsonSerializer.Serialize(new {databaseName,userId,otherId,exceptionId=exception.ToString(),noRequestId=noRequest.ToString(),bigId=bigId.ToString(),checks}));
var freshDatabase = "BTSLogFresh_" + Guid.NewGuid().ToString("N");
await master.ExecuteAsync($"CREATE DATABASE [{freshDatabase}];");
db.ChangeDatabase(freshDatabase);
await Apply(combined);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGrids WHERE GridId IN (1021,1022)")==2,
    "full combined fresh-install entry point includes both retained diagnostic grids");
db.ChangeDatabase(databaseName);
await File.WriteAllTextAsync(Path.Combine(output,"sql-results.json"),JsonSerializer.Serialize(new { checks, upgrade=false, repeatMigration=false, freshCombined=true }));
Console.WriteLine($"PASS: {checks} SQL/setup checks. Disposable fixture ready.");

sealed class DiscardWriter : IApplicationLogWriter {
    public void Write(ApplicationLog entry) { }
    public Task WriteAsync(ApplicationLog entry) => Task.CompletedTask;
}
sealed class UnexpectedFallback : IFallbackFileLogWriter {
    public void Write(ApplicationLog entry,string reason) => throw new Exception("Unexpected test logger fallback");
    public Task WriteAsync(ApplicationLog entry,string reason) => throw new Exception("Unexpected test logger fallback");
    public void Cleanup() { }
}
