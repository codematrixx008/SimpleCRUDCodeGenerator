using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Diagnostics;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.FileProviders;
using Microsoft.AspNetCore.Hosting;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Files;

if(Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL")!="1")throw new Exception("Disposable SQL opt-in required.");
if(args[0]=="--lease-probe")
{
    try{using var handle=new FileStream(args[1],FileMode.Open,FileAccess.ReadWrite,FileShare.None);Environment.ExitCode=2;}
    catch(IOException){Environment.ExitCode=0;}return;
}
if(args[0]=="--openapi")
{
 var builder=Microsoft.AspNetCore.Builder.WebApplication.CreateBuilder();
 builder.Services.AddControllers().AddApplicationPart(typeof(FileAssetStorage).Assembly);
 ptsOffice.Api.Infrastructure.OpenApi.OpenApiConfiguration.AddApplicationDocumentation(builder);
 await using var app=builder.Build();var swagger=app.Services.GetRequiredService<Swashbuckle.AspNetCore.Swagger.ISwaggerProvider>().GetSwagger("v1");
 Console.WriteLine("OpenAPI paths: "+swagger.Paths.Count);return;
}
if(args[0]=="--docs-host")
{
 var builder=WebApplication.CreateBuilder(new WebApplicationOptions{ContentRootPath=Path.GetFullPath(args[1])});
 builder.Services.AddControllers().AddApplicationPart(typeof(FileAssetStorage).Assembly);
 ptsOffice.Api.Infrastructure.OpenApi.OpenApiConfiguration.AddApplicationDocumentation(builder);
 await using var app=builder.Build();app.UsePathBase("/office");
 ptsOffice.Api.Infrastructure.OpenApi.OpenApiConfiguration.UseApplicationDocumentation(app);
 app.MapGet("/api/auth/antiforgery",()=>Results.Json(new{token="documentation-path-base-probe"})).ExcludeFromDescription();
 await app.RunAsync();return;
}
using var fixture=JsonDocument.Parse(await File.ReadAllTextAsync(args[1]));var f=fixture.RootElement;
var connection=f.GetProperty("connectionString").GetString()!;
if(!Regex.IsMatch(new SqlConnectionStringBuilder(connection).InitialCatalog,@"^PTSSelected_[a-f0-9]{32}$"))throw new Exception("Private disposable fixture required.");
await using var db=new SqlConnection(connection);await db.OpenAsync();var root=Path.GetFullPath(args[2]);
var output=Path.GetDirectoryName(Path.GetFullPath(args[1]))!;var checks=new List<string>();
void Check(bool ok,string name){if(!ok)throw new Exception("FAIL: "+name);checks.Add(name);Console.WriteLine("PASS: "+name);}
if(args[0]=="--fresh")
{
 var name="PTSSelected_"+Guid.NewGuid().ToString("N");await db.ExecuteAsync($"CREATE DATABASE [{name}]");
 var freshConnection=new SqlConnectionStringBuilder(connection){InitialCatalog=name}.ConnectionString;await using var fresh=new SqlConnection(freshConnection);await fresh.OpenAsync();
 var text=await File.ReadAllTextAsync(Path.Combine(root,"database/Utilities/Combined_Setup.sql"));
 foreach(var batch in Regex.Split(text,@"^\s*GO\s*(?:--.*)?$",RegexOptions.Multiline|RegexOptions.IgnoreCase))if(!string.IsNullOrWhiteSpace(batch))await fresh.ExecuteAsync(Regex.Replace(batch,@"(?m)^:ON ERROR EXIT\s*$", ""),commandTimeout:180);
 Check(await fresh.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppSections")==59&&await fresh.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTabs")==49,"fresh current preserves full application hierarchy");
 Check(await fresh.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.columns WHERE object_id=OBJECT_ID('dbo.FileAsset') AND name IN('CleanupClaimId','CleanupClaimedUtc','ContentPurgedUtc','CleanupAttempts')")==4,"fresh installation includes cleanup lifecycle columns");
 Check(await fresh.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables")==await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables"),"schema52 adds no business table");
 await File.WriteAllTextAsync(Path.Combine(output,"fresh52-results.json"),JsonSerializer.Serialize(new{checks,passed=checks.Count},new JsonSerializerOptions{WriteIndented=true}));return;
}
// The fixture is created by the current fresh-only SelectedPending harness.
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppSections")==59&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTabs")==49,"current fresh section/tab hierarchy");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE TableId=8600 AND ColumnId IN(86001,86011,86012,86013,86014)")==5,"cleanup internal metadata allocated exactly once");
var storageRoot=Path.Combine(output,"cleanup-files");Directory.CreateDirectory(storageRoot);
var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{{"ConnectionStrings:DefaultConnection",connection},{"EmployeeFiles:Directory",storageRoot}}).Build();
var factory=new SqlConnectionFactory(config);var environment=new TestEnvironment{ContentRootPath=output};
var storage=new FileAssetStorage(config,environment,factory,NullLogger<FileAssetStorage>.Instance);
var repository=new FileAssetCleanupRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(factory));
var policy=new FileCleanupOptions{DryRun=true,BatchSize=1000};
FileAssetCleanupService Service()=>new(repository,storage,Options.Create(policy));
var user=f.GetProperty("userId").GetInt32();var employee=f.GetProperty("employeeId").GetInt32();var entityType=f.GetProperty("entityTypeId").GetInt32();
async Task<(int Id,string Key)> Asset(string purpose="Document",bool old=true)
{
 var key=Guid.NewGuid().ToString("N");var id=await db.ExecuteScalarAsync<int>("INSERT dbo.FileAsset(StorageKey,OriginalName,MimeType,ByteLength,Sha256,UploadedByUserId,AssetPurpose,CreatedUtc) OUTPUT INSERTED.Id VALUES(@key,'cleanup-probe.pdf','application/pdf',10,@hash,@user,@purpose,DATEADD(hour,@age,SYSUTCDATETIME()))",new{key,hash=new byte[32],user,purpose,age=old?-48:0});
 await File.WriteAllTextAsync(Path.Combine(storageRoot,key),"%PDF-probe");File.SetLastWriteTimeUtc(Path.Combine(storageRoot,key),DateTime.UtcNow.AddDays(-2));return(id,key);
}
var orphan=await Asset();var recent=await Asset(old:false);var profile=await Asset("EmployeeProfile");var resume=await Asset("EmployeeProfile");
await db.ExecuteAsync("UPDATE dbo.Employee SET PhotoFileId=@photo,ResumeFileId=@resume WHERE EmployeeId=@employee",new{photo=profile.Id,resume=resume.Id,employee});
var retained=await Asset();
var document=await db.ExecuteScalarAsync<int>("DECLARE @ids TABLE(Id int);INSERT dbo.Documents(EntityTypeId,EntityId,FileAssetId,Title,CreatedByUserId) OUTPUT INSERTED.DocumentId INTO @ids VALUES(@entityType,@owner,@asset,'Cleanup retained',@user);SELECT Id FROM @ids",new{entityType,owner=employee.ToString(),asset=retained.Id,user});
var deleted=await Asset();var deletedDocument=await db.ExecuteScalarAsync<int>("DECLARE @ids TABLE(Id int);INSERT dbo.Documents(EntityTypeId,EntityId,FileAssetId,Title,CreatedByUserId) OUTPUT INSERTED.DocumentId INTO @ids VALUES(@entityType,@owner,@asset,'Cleanup deleted',@user);SELECT Id FROM @ids",new{entityType,owner=employee.ToString(),asset=deleted.Id,user});
await db.ExecuteAsync("UPDATE dbo.Documents SET IsDeleted=1,DeletedUtc=DATEADD(day,-90,SYSUTCDATETIME()),RestoreUntilUtc=DATEADD(day,-60,SYSUTCDATETIME()) WHERE DocumentId=@deletedDocument",new{deletedDocument});
var historical=retained;var replacement=await Asset();await db.ExecuteAsync("UPDATE dbo.Documents SET FileAssetId=@asset WHERE DocumentId=@document",new{asset=replacement.Id,document});
// Remove the current photo reference; its immutable ProfileFileVersions entry still protects it.
await db.ExecuteAsync("UPDATE dbo.Employee SET PhotoFileId=NULL WHERE EmployeeId=@employee",new{employee});
var noRow=Guid.NewGuid().ToString("N");await File.WriteAllTextAsync(Path.Combine(storageRoot,noRow),"orphan");File.SetLastWriteTimeUtc(Path.Combine(storageRoot,noRow),DateTime.UtcNow.AddDays(-2));
var youngNoRow=Guid.NewGuid().ToString("N");await File.WriteAllTextAsync(Path.Combine(storageRoot,youngNoRow),"young");
await File.WriteAllTextAsync(Path.Combine(storageRoot,"not-a-storage-key"),"unknown");
await using var active=await storage.Stage(new MemoryStream("%PDF-probe"u8.ToArray()),"active.pdf",FileAssetKind.Document,default);
File.SetLastWriteTimeUtc(Path.Combine(storageRoot,active.StorageKey),DateTime.UtcNow.AddDays(-2));
var orphanPath=Path.Combine(storageRoot,orphan.Key);
var before=await db.ExecuteScalarAsync<int>("SELECT SUM(CleanupAttempts) FROM dbo.FileAsset");
var dry=await Service().Run(default);
Check(dry.DryRun&&!dry.Blocked&&dry.Candidates>=2&&dry.Purged==0&&File.Exists(orphanPath)&&File.Exists(Path.Combine(storageRoot,noRow)),"dry run observes eligible SQL and no-row orphans without deleting");
Check(await db.ExecuteScalarAsync<int>("SELECT SUM(CleanupAttempts) FROM dbo.FileAsset")==before,"dry run leaves SQL claims/tombstones unchanged");
policy.DryRun=false;var real=await Service().Run(default);
Check(!real.Blocked&&real.Failed==0&&!File.Exists(orphanPath)&&!File.Exists(Path.Combine(storageRoot,noRow)),"unlinked SQL and proven no-row files are purged");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.FileAsset WHERE Id=@id AND IsDeleted=1 AND CleanupClaimId IS NOT NULL AND ContentPurgedUtc IS NOT NULL AND CleanupAttempts=1",new{id=orphan.Id})==1,"purge records claim/tombstone/attempt and completion");
Check(new[]{recent,profile,resume,deleted,historical,replacement}.All(x=>File.Exists(Path.Combine(storageRoot,x.Key))),"grace/current/resume/deleted/retained-document/profile references are all protected");
Check(File.Exists(Path.Combine(storageRoot,youngNoRow))&&File.Exists(Path.Combine(storageRoot,"not-a-storage-key")),"young and malformed-name files are skipped");
Check(File.Exists(Path.Combine(storageRoot,active.StorageKey))&&real.Skipped>0,"active staged upload lease protects old no-row content");
var childInfo=new ProcessStartInfo(Environment.ProcessPath!){UseShellExecute=false};if (Path.GetFileNameWithoutExtension(Environment.ProcessPath).Equals("dotnet", StringComparison.OrdinalIgnoreCase)) childInfo.ArgumentList.Add(typeof(TestEnvironment).Assembly.Location);childInfo.ArgumentList.Add("--lease-probe");childInfo.ArgumentList.Add(Path.Combine(storageRoot,".leases",active.StorageKey+".lease"));
using(var child=Process.Start(childInfo)!){await child.WaitForExitAsync();Check(child.ExitCode==0,"storage lease excludes a second OS process");}
var crash=await Asset();var claim=await repository.Claim(crash.Id,DateTime.UtcNow.AddDays(-1),5,default);File.Delete(Path.Combine(storageRoot,crash.Key));
await db.ExecuteAsync("UPDATE dbo.FileAsset SET CleanupClaimedUtc=DATEADD(minute,-10,SYSUTCDATETIME()) WHERE Id=@id",new{id=crash.Id});
await Service().Run(default);
Check(claim.HasValue&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.FileAsset WHERE Id=@id AND CleanupAttempts=2 AND ContentPurgedUtc IS NOT NULL",new{id=crash.Id})==1,"crash after physical delete is reconciled idempotently after lease backoff");
var unknown=await Asset();
await db.ExecuteAsync("CREATE TABLE dbo.TestUnknownAssetReference(Id int PRIMARY KEY,FileAssetId int REFERENCES dbo.FileAsset(Id))");
var blocked=await Service().Run(default);Check(blocked.Blocked&&File.Exists(Path.Combine(storageRoot,unknown.Key)),"unknown FK inventory fails closed before deleting");
await db.ExecuteAsync("DROP TABLE dbo.TestUnknownAssetReference");
var missingConfig=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{{"ConnectionStrings:DefaultConnection",new SqlConnectionStringBuilder(connection){InitialCatalog="PTSSelected_"+Guid.NewGuid().ToString("N"),ConnectTimeout=1}.ConnectionString}}).Build();
var unavailable=new FileAssetCleanupService(new FileAssetCleanupRepository(new DbExecutor(new SqlConnectionFactory(missingConfig))),storage,Options.Create(policy));
Check((await unavailable.Run(default)).Blocked&&File.Exists(Path.Combine(storageRoot,unknown.Key)),"unavailable authoritative SQL fails closed");
if(!OperatingSystem.IsWindows())
{
 var outside=Path.Combine(output,"outside-file");await File.WriteAllTextAsync(outside,"preserve");var link=Path.Combine(storageRoot,Guid.NewGuid().ToString("N"));File.CreateSymbolicLink(link,outside);
 await Service().Run(default);Check(File.Exists(outside)&&File.Exists(link),"symlink content is never followed/deleted");
}
// Two workers must never double-claim the same physical asset.
var concurrent=await Asset();await Task.WhenAll(Service().Run(default),Service().Run(default));
Check(!File.Exists(Path.Combine(storageRoot,concurrent.Key))&&await db.ExecuteScalarAsync<int>("SELECT CleanupAttempts FROM dbo.FileAsset WHERE Id=@id",new{id=concurrent.Id})==1,"concurrent workers claim/purge a storage key exactly once");
// A non-file deletion failure is recorded, not falsely marked purged; retry is bounded.
var denied=await Asset();File.Delete(Path.Combine(storageRoot,denied.Key));Directory.CreateDirectory(Path.Combine(storageRoot,denied.Key));
var deniedRun=await Service().Run(default);
Check(deniedRun.Failed>0&&await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.FileAsset WHERE Id=@id AND IsDeleted=1 AND ContentPurgedUtc IS NULL AND CleanupAttempts=1",new{id=denied.Id})==1,"denied/non-file deletion keeps a retryable claim without false completion");
Directory.Delete(Path.Combine(storageRoot,denied.Key));await db.ExecuteAsync("UPDATE dbo.FileAsset SET CleanupClaimedUtc=DATEADD(minute,-10,SYSUTCDATETIME()) WHERE Id=@id",new{id=denied.Id});await Service().Run(default);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.FileAsset WHERE Id=@id AND ContentPurgedUtc IS NOT NULL AND CleanupAttempts=2",new{id=denied.Id})==1,"retry treats a missing orphan blob as idempotent completion");
using(var cancel=new CancellationTokenSource()){cancel.Cancel();var cancelled=false;try{await Service().Run(cancel.Token);}catch(OperationCanceledException){cancelled=true;}Check(cancelled,"worker cancellation propagates without claiming success");}
var employeeDbExecutor = new DbExecutor(factory);
var employees = new ptsOffice.Api.Modules.Employees.EmployeeRepository(
    new ptsOffice.Api.Modules.Notifications.NotificationActions(
        employeeDbExecutor, factory, config, new ptsOffice.Api.Modules.Notifications.NotificationModuleScope(config)),
    employeeDbExecutor,
    new ptsOffice.Api.Modules.AppChoices.AppChoiceReferenceValidator(),
    new ptsOffice.Api.Modules.Employees.EmployeeProfileFileReferenceValidator(),
    new ptsOffice.Api.Shared.Application.ReferenceValidation.LocationHierarchyValidator());
var employeeService=new ptsOffice.Api.Modules.Employees.EmployeeService(
    employeeDbExecutor, employees,
    new ptsOffice.Api.Modules.Employees.EmployeeAccountProvisioning(employeeDbExecutor));
for(var attempt=0;attempt<4;attempt++)
{
 var raced=await Asset("EmployeeProfile");var current=await employees.GetAsync(employee,default);Guid? winningClaim=null;bool saved=false;
 async Task ParentSave(){try{var body=JsonSerializer.SerializeToElement(new{rowVersion=Convert.ToBase64String(current!.RowVersion),resumeFileId=raced.Id});saved=await employeeService.PatchAsync(employee,ptsOffice.Api.Modules.Employees.EmployeeHttpRequestReader.Patch(body),user,default) is not null;}catch(ptsOffice.Api.Infrastructure.Http.ApiProblem error)when(error.Status==422){}}
 await Task.WhenAll(Task.Run(ParentSave),Task.Run(async()=>winningClaim=await repository.Claim(raced.Id,DateTime.UtcNow.AddDays(-1),5,default)));
 Check(saved!=winningClaim.HasValue,"parent Save versus cleanup claim has exactly one winner "+attempt);
 if(saved)Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee WHERE EmployeeId=@employee AND ResumeFileId=@asset",new{employee,asset=raced.Id})==1&&File.Exists(Path.Combine(storageRoot,raced.Key)),"successful parent Save retains its linked bytes "+attempt);
 else Check(await db.ExecuteScalarAsync<int>("SELECT IsDeleted FROM dbo.FileAsset WHERE Id=@id",new{id=raced.Id})==1,"claimed upload is rejected by the normal Employee validation "+attempt);
}
var retry=await Service().Run(default);Check(retry.Failed==0&&await db.ExecuteScalarAsync<int>("SELECT CleanupAttempts FROM dbo.FileAsset WHERE Id=@id",new{id=orphan.Id})==1,"completed purge never repeats its mutation");
await Save();
async Task Save()=>await File.WriteAllTextAsync(Path.Combine(output,"cleanup-results.json"),JsonSerializer.Serialize(new{checks,passed=checks.Count},new JsonSerializerOptions{WriteIndented=true}));
sealed class TestEnvironment:IWebHostEnvironment
{
 public string ApplicationName{get;set;}="SixItems.Smoke";public string EnvironmentName{get;set;}="Test";public string ContentRootPath{get;set;}="";public string WebRootPath{get;set;}="";public IFileProvider ContentRootFileProvider{get;set;}=new NullFileProvider();public IFileProvider WebRootFileProvider{get;set;}=new NullFileProvider();
}
