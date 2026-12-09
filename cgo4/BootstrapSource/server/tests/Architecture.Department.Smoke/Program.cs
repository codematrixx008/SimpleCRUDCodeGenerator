// SQL-free P05 Department vertical-slice contract smoke tests.
// Run: dotnet run --project server/tests/Architecture.Department.Smoke
// The transaction/SQL/HTTP gates remain separate and require an isolated SQL database.
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text.Json;
using ptsOffice.Api.Modules.Departments;
using ptsOffice.Api.Shared.Application;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.Database;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

var pass = 0;
void Check(bool yes, string label)
{
    if (!yes) throw new InvalidOperationException($"FAIL: {label}");
    pass++;
    Console.WriteLine($"PASS: {label}");
}

object Invoke(string name, string method, params object?[] args)
{
    var type = typeof(DepartmentDto).Assembly.GetType(name, throwOnError: true)!;
    var action = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Static)!;
    try { return action.Invoke(null, args)!; }
    catch (TargetInvocationException error) when (error.InnerException is not null)
    {
        ExceptionDispatchInfo.Capture(error.InnerException).Throw();
        throw;
    }
}

CreateDepartmentCommand Create(string body)
{
    using var json = JsonDocument.Parse(body);
    return (CreateDepartmentCommand)Invoke(
        "ptsOffice.Api.Modules.Departments.DepartmentHttpRequestReader", "Create", json.RootElement);
}
PatchDepartmentCommand Patch(string body)
{
    using var json = JsonDocument.Parse(body);
    return (PatchDepartmentCommand)Invoke(
        "ptsOffice.Api.Modules.Departments.DepartmentHttpRequestReader", "Patch", json.RootElement);
}
DepartmentWrite ResolveCreate(CreateDepartmentCommand command) =>
    (DepartmentWrite)Invoke("ptsOffice.Api.Modules.Departments.DepartmentWriteRules", "Create", command);
DepartmentWrite ResolvePatch(DepartmentDto current, PatchDepartmentCommand command) =>
    (DepartmentWrite)Invoke("ptsOffice.Api.Modules.Departments.DepartmentWriteRules", "Patch", current, command);

void Reject(string label, string field, string message, Func<object?> action)
{
    try { _ = action(); }
    catch (ApplicationFailure e)
    {
        Check(e.Kind == ApplicationFailureKind.Validation && e.Message == message &&
              e.Fields?.GetValueOrDefault(field) == message, label);
        return;
    }
    throw new InvalidOperationException($"FAIL: {label} was accepted");
}

const string version = "AQIDBAUGBwg=";
var current = new DepartmentDto(3, "DEP", "Existing", true, "Old City", DateTime.UtcNow,
    Convert.FromBase64String(version), "operations");
var created = ResolveCreate(Create("""{"code":" A1 ","name":" Support ","isActive":false,"category":"support"}"""));
Check(created.Code == "A1" && created.Name == "Support" && !created.IsActive &&
      created.Category == "support" && created.CityName is null, "Create typed parsing and normalization");
Check(ResolveCreate(Create("""{"code":"IT","name":"Information"}""")).IsActive,
    "Create default active true");
Reject("Required Create name", "name", "Enter a name of at most 150 characters.",
    () => ResolveCreate(Create("""{"code":"IT"}""")));
Reject("Unknown field", "x", "Unexpected or duplicate field.",
    () => ResolveCreate(Create("""{"code":"IT","name":"IT","x":3}""")));
Reject("Duplicate field", "code", "Unexpected or duplicate field.",
    () => ResolveCreate(Create("""{"code":"IT","code":"HR","name":"IT"}""")));
Reject("Invalid bool token", "isActive", "Choose true or false.",
    () => ResolveCreate(Create("""{"code":"IT","name":"IT","isActive":0}""")));
Reject("Invalid optional category", "category", "Choose a valid department category.",
    () => ResolveCreate(Create("""{"code":"IT","name":"IT","category":"hr"}""")));
Reject("Code null is a type failure", "code", "Enter text.",
    () => ResolveCreate(Create("""{"code":null,"name":"IT"}""")));
Reject("City maximum", "cityName", "Enter a city name of at most 150 characters.",
    () => ResolveCreate(Create(JsonSerializer.Serialize(new { code = "IT", name = "IT", cityName = new string('c', 151) }))));

var changes = Patch("""{"rowVersion":"AQIDBAUGBwg=","cityName":null,"isActive":false,"category":null}""");
var merged = ResolvePatch(current, changes);
Check(merged.Code == "DEP" && merged.Name == "Existing" && merged.CityName is null &&
      !merged.IsActive && merged.Category is null, "PATCH preserves absent and explicit null/false");
Check(ResolvePatch(current, Patch("""{"rowVersion":"AQIDBAUGBwg="}""")).CityName == "Old City",
    "PATCH no-op retains existing optional fields");
Reject("PATCH supplied invalid type", "cityName", "Enter text.",
    () => ResolvePatch(current, Patch("""{"rowVersion":"AQIDBAUGBwg=","cityName":false}""")));
Reject("PATCH null non-nullable", "name", "Enter text.",
    () => ResolvePatch(current, Patch("""{"rowVersion":"AQIDBAUGBwg=","name":null}""")));

var fake = new FakeWrites { Current = current };
var executor = new FakeExecutor(fake);
var service = new DepartmentService(executor, fake);
Check(await service.GetAsync(3, default) == current, "Service forwards GET to repository");
var saved = await service.CreateAsync(Create("""{"code":"IT","name":"Information"}"""), CancellationToken.None);
Check(saved.Code == "IT" && fake.SavedCount == 1 && fake.LockCount == 1,
    "Service uses one write transaction and typed persistence");
var stale = Patch("""{"rowVersion":"BAD","category":"invalid"}""");
try { _ = await service.PatchAsync(3, stale, CancellationToken.None); throw new Exception("Expected conflict"); }
catch (ApplicationFailure e)
{
    Check(e.Kind == ApplicationFailureKind.Conflict && e.Code == "ROW_VERSION_CONFLICT",
        "RowVersion conflict precedes invalid field validation");
}
var absent = await service.PatchAsync(999, Patch("""{"rowVersion":"BAD","category":"invalid"}"""), CancellationToken.None);
Check(absent is null, "Missing record precedes patch field validation");
var changed = await service.PatchAsync(3, changes, CancellationToken.None);
Check(changed?.CityName is null && changed?.IsActive == false, "Typed patch persists merged values");
Check(fake.LockCount == 4, "MasterData boundary requested before every Create/Patch operation");
Check(await service.DeleteAsync(3, default), "Delete remains a direct repository operation");
Check(fake.LockCount == 4, "Read/delete did not create a master-data boundary");
var services = new ServiceCollection();
services.AddSingleton<IConfiguration>(new ConfigurationBuilder().Build());
services.AddSingleton<SqlConnectionFactory>();
services.AddScoped<DbExecutor>();
services.AddScoped<IWriteExecutor>(sp => sp.GetRequiredService<DbExecutor>());
services.AddScoped<IDepartmentRepository, DepartmentRepository>();
services.AddScoped<IDepartmentService, DepartmentService>();
services.AddScoped<DepartmentsController>();
using (var provider = services.BuildServiceProvider(new ServiceProviderOptions { ValidateScopes = true, ValidateOnBuild = true }))
using (var first = provider.CreateScope())
using (var second = provider.CreateScope())
{
    var data = first.ServiceProvider.GetRequiredService<DbExecutor>();
    Check(ReferenceEquals(data, first.ServiceProvider.GetRequiredService<IWriteExecutor>()), "Same scoped owning executor alias");
    Check(!ReferenceEquals(data, second.ServiceProvider.GetRequiredService<DbExecutor>()), "Separate executor instances across scopes");
    Check(first.ServiceProvider.GetRequiredService<DepartmentsController>() is not null, "Controller resolves via service only");
    var repo = first.ServiceProvider.GetRequiredService<IDepartmentRepository>();
    try { await repo.GetForUpdateAsync(1, default); throw new Exception("Required transaction was not enforced"); }
    catch (InvalidOperationException error) when (error.Message.Contains("active coordinated"))
    { Check(true, "Required transaction guard runs before connection creation"); }
}
Console.WriteLine($"P05 pure smoke checks: {pass} passed. SQL/HTTP tests still required.");

sealed class FakeExecutor(FakeWrites repository) : IWriteExecutor
{
    public Task<T> ExecuteAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct,
        System.Data.IsolationLevel isolation = System.Data.IsolationLevel.ReadCommitted) =>
        throw new NotSupportedException("Department writes require the MasterData boundary.");
    public async Task<T> ExecuteMasterDataAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct)
    {
        repository.LockCount++;
        repository.InTransaction = true;
        try { return await work(ct); }
        finally { repository.InTransaction = false; }
    }
}
sealed class FakeWrites : IDepartmentRepository
{
    public DepartmentDto? Current { get; init; }
    public int LockCount { get; set; }
    public bool InTransaction { get; set; }
    public int SavedCount { get; private set; }
    public Task<DepartmentDto?> GetForUpdateAsync(int id, CancellationToken ct) =>
        InTransaction ? Task.FromResult(Current?.Id == id ? Current : null) : throw new InvalidOperationException("Missing transaction.");
    public Task<DepartmentDto> CreateAsync(DepartmentWrite values, CancellationToken ct) => Save(null, values, ct);
    public Task<DepartmentDto> PatchAsync(int id, DepartmentWrite values, CancellationToken ct) => Save(id, values, ct);
    private Task<DepartmentDto> Save(int? id, DepartmentWrite values, CancellationToken ct)
    {
        if (!InTransaction) throw new InvalidOperationException("Missing transaction.");
        SavedCount++;
        return Task.FromResult(new DepartmentDto(id ?? 10, values.Code, values.Name,
            values.IsActive, values.CityName, DateTime.UtcNow,
            Current?.RowVersion ?? Convert.FromBase64String("AQIDBAUGBwg="), values.Category));
    }
    public Task<bool> DeleteAsync(int id, CancellationToken ct) => Task.FromResult(true);

    public Task<DepartmentDto?> GetAsync(int id, CancellationToken ct) => Task.FromResult(Current?.Id == id ? Current : null);
}
