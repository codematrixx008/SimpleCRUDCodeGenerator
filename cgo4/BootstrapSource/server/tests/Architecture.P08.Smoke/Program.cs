// SQL-free Employee contract/orchestration smoke tests. Requires .NET 8 SDK.
// Does not replace live SQL transaction, race, HTTP or SMTP regressions.
using System.Text.Json;
using System.Reflection;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Employees;
using ptsOffice.Api.Shared.Application;

var checks = 0;
void Check(bool ok, string name)
{
    if (!ok) throw new InvalidOperationException("FAIL: " + name);
    checks++;
    Console.WriteLine("PASS: " + name);
}
void Reject(int status, Action action, string label)
{
    try { action(); }
    catch (ApiProblem error)
    {
        Check(error.Status == status, label);
        return;
    }
    throw new InvalidOperationException("FAIL (accepted invalid input): " + label);
}
JsonElement Json(string text) => JsonSerializer.Deserialize<JsonElement>(text);

// The 35-property typed mapping must mirror the legacy allowlist exactly.
var columns = typeof(EmployeeChanges).GetProperties(BindingFlags.Public | BindingFlags.Instance)
    .Select(property => property.Name).ToHashSet(StringComparer.Ordinal);
Check(columns.Count == 35, "all 35 typed Employee input fields accounted for");
var empty = EmployeeHttpRequestReader.Patch(Json("{}"));
Check(empty.Changes.GetType().GetProperties().All(p =>
    (bool)p.PropertyType.GetProperty("IsSpecified")!.GetValue(p.GetValue(empty.Changes)!)! == false),
    "omitted PATCH fields remain absent");
Check(empty.ExpectedRowVersion is null, "missing rowVersion remains a stale-version condition");
var patch = EmployeeHttpRequestReader.Patch(Json("""
    {"rowVersion":"AQIDBA==","phone":null,"isActive":false,"age":0,
     "largeReferenceNo":"9223372036854775807","salaryAmount":"12.3400","birthDate":"2024-02-29",
     "preferredContactMethods":["sms","email"]}
    """));
Check(patch.ExpectedRowVersion == "AQIDBA==" && patch.Changes.Phone.IsSpecified &&
    patch.Changes.Phone.Value is null, "PATCH explicit nullable phone clears it");
Check(patch.Changes.IsActive.IsSpecified && patch.Changes.IsActive.Value == false,
    "PATCH explicit false is not dropped");
Check(patch.Changes.Age.IsSpecified && patch.Changes.Age.Value == 0,
    "PATCH numeric zero is not dropped");
Check(patch.Changes.LargeReferenceNo.Value == long.MaxValue &&
      patch.Changes.SalaryAmount.Value == 12.3400m, "BIGINT/DECIMAL precision preserved in typed values");
Check(patch.Changes.BirthDate.Value?.ToString("yyyy-MM-dd") == "2024-02-29",
    "date-only input preserved");
Check(patch.Changes.PreferredContactMethodsJson.Value == "[\"email\",\"sms\"]",
    "preferred methods existing sorted JSON rule retained");
Reject(422, () => EmployeeHttpRequestReader.Patch(Json("""{"rowVersion":"AQIDBA==","isActive":true,"isActive":false}""")),
    "duplicate PATCH field rejected");
Reject(422, () => EmployeeHttpRequestReader.Patch(Json("""{"rowVersion":"AQIDBA==","privateSqlColumn":1}""")),
    "unknown property rejected");
Reject(422, () => EmployeeHttpRequestReader.Patch(Json("""{"email":"not an address"}""")),
    "invalid email still rejected");
Reject(400, () => EmployeeHttpRequestReader.Create(Json("[]")), "non-object create rejected");
Reject(422, () => EmployeeHttpRequestReader.Create(Json("""{"fullName":"Name"}""")),
    "incomplete create still reports required fields");

var create = EmployeeHttpRequestReader.Create(Json("""
    {"employeeCode":"EMP001","fullName":"Test Employee","description":"",
     "email":"test@example.com","quantity":"0.000","salaryAmount":"20.0000",
     "salaryCurrencyId":1,"growthPercent":"0.0000","statusChoiceId":3}
    """));
Check(create.Changes.IsActive.Value == true && create.Changes.RemoteWorkAllowed.Value == false &&
    create.Changes.PreferredContactMethodsJson.Value == "[]", "create defaults retained");
Check(create.Changes.Description.IsSpecified && create.Changes.Description.Value == "",
    "required-present empty description preserved");

// Confirm internal SQL identifiers come from the fixed C# allowlist, not from JSON.
var mapperType = typeof(EmployeeChanges).Assembly.GetType(
    "ptsOffice.Api.Modules.Employees.EmployeeSqlChangeMapping", throwOnError: true)!;
var mapper = mapperType.GetMethod("ToSqlColumns", BindingFlags.NonPublic | BindingFlags.Static)!;
var sqlColumns = (Dictionary<string,object?>)mapper.Invoke(null, [patch.Changes])!;
Check(sqlColumns.Keys.ToHashSet(StringComparer.Ordinal).SetEquals(new [] {
    "Phone", "IsActive", "Age", "LargeReferenceNo", "SalaryAmount", "BirthDate", "PreferredContactMethodsJson"
}), "only server-owned mapped SQL identifiers emitted");
Check(sqlColumns.ContainsKey("Phone") && sqlColumns["Phone"] is null &&
      (bool)sqlColumns["IsActive"]! == false,
    "nullable and false values survive SQL mapping");

var fakeExecutor = new FakeExecutor();
var fakeWrites = new FakeWrites(fakeExecutor);
var fakeAccounts = new FakeAccounts(fakeExecutor);
var service = new EmployeeService(fakeExecutor, fakeWrites, fakeAccounts);
var saved = await service.CreateAsync(create, 71, default);
Check(saved.EmployeeId == 201 && fakeExecutor.Calls == 1 &&
      fakeWrites.Events.SequenceEqual(new [] {"lock", "validate", "persist", "notify", "read"}) &&
      fakeAccounts.Calls == 1 && fakeAccounts.Boundary == fakeWrites.Boundary && fakeAccounts.Boundary == fakeExecutor.Calls,
    "Employee Create uses one MasterData boundary and proper call sequence");
Check(fakeWrites.ActorId == 71, "server actor propagated to write gate");
Check(fakeAccounts.Prior is null, "new Employee triggers same-boundary User insert contract");
fakeWrites.Reset();
var missing = await service.PatchAsync(300, empty, 71, default);
Check(missing is null && fakeWrites.Events.SequenceEqual(new [] {"lock", "read"}) &&
      fakeAccounts.Calls == 1, "missing Employee stops before persistence/provisioning");
fakeWrites.Reset();
fakeWrites.Current = new EmployeeDto { EmployeeId = 300, RowVersion = [1,2,3], IsActive = true };
Reject(409, () => service.PatchAsync(300, empty, 71, default).GetAwaiter().GetResult(),
    "stale token rejected after locked read");
Check(fakeWrites.Events.SequenceEqual(new [] {"lock", "read"}),
    "stale version cannot reach validation or persistence");
fakeWrites.Reset();
fakeWrites.Current = new EmployeeDto { EmployeeId = 300, RowVersion = [1,2,3], IsActive = true };
var validPatch = EmployeeHttpRequestReader.Patch(Json("""{"rowVersion":"AQID","isActive":false}"""));
var updated = await service.PatchAsync(300, validPatch, 71, default);
Check(updated is not null && fakeWrites.Events.SequenceEqual(new [] {"lock", "read", "validate", "persist", "notify"}),
    "valid PATCH preserves locked sequence");
Check(fakeAccounts.Calls == 2 && fakeAccounts.Prior?.EmployeeId == 300,
    "PATCH account sync called with previous row in same boundary");
fakeWrites.Reset();
Check(await service.DeleteAsync(300, 71, default) &&
      fakeWrites.Events.SequenceEqual(new [] {"lock", "delete"}),
    "Delete authorization/gate precedes repository SQL");
// A linked-account failure must occur before transaction success and manager notification.
fakeWrites.Reset();
fakeAccounts.FailAfterEmployeeSave = true;
var completedBeforeFailure = fakeExecutor.Completed;
var accountFailurePropagated = false;
try { _ = await service.CreateAsync(create, 71, default); }
catch (InvalidOperationException error) when (error.Message == "Simulated account insert failure")
{ accountFailurePropagated = true; }
Check(accountFailurePropagated && fakeExecutor.Completed == completedBeforeFailure &&
      fakeWrites.Events.SequenceEqual(new [] { "lock", "validate", "persist" }),
      "account provision failure stops pre-commit operation; no notification");
Console.WriteLine($"PASS: P08 SQL-free checks {checks}");

sealed class FakeExecutor : IWriteExecutor
{
    public Task<T> ExecuteAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct,
        System.Data.IsolationLevel isolation = System.Data.IsolationLevel.ReadCommitted) =>
        throw new NotSupportedException("Employee requires MasterData boundary.");
    public int Calls;
    public int Completed;
    public bool InTransaction;
    public async Task<T> ExecuteMasterDataAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct)
    {
        Calls++;
        InTransaction = true;
        try
        {
            var result = await work(ct);
            Completed++;
            return result;
        }
        finally { InTransaction = false; }
    }
    public int RequireBoundary() => InTransaction ? Calls : throw new InvalidOperationException("Missing transaction.");
}
sealed class FakeAccounts(FakeExecutor executor) : IEmployeeAccountProvisioning
{
    public int Calls;
    public EmployeeDto? Prior;
    public int Boundary;
    public bool FailAfterEmployeeSave;
    public Task SynchronizeAsync(EmployeeDto? prior, EmployeeDto saved, CancellationToken ct)
    {
        Calls++; Prior=prior; Boundary=executor.RequireBoundary();
        if (FailAfterEmployeeSave) throw new InvalidOperationException("Simulated account insert failure");
        return Task.CompletedTask;
    }
}
sealed class FakeWrites(FakeExecutor executor) : IEmployeeRepository
{
    public List<string> Events { get; } = [];
    public int Boundary;
    public EmployeeDto? Current;
    public int? ActorId;
    public void Reset() { Events.Clear(); Current = null; }
    public Task AuthorizeAsync(int? userId, CancellationToken ct)
    {
        Events.Add("lock"); Boundary=executor.RequireBoundary(); ActorId=userId;
        return Task.CompletedTask;
    }
    public Task<EmployeeDto?> GetForUpdateAsync(int id, CancellationToken ct)
    {
        executor.RequireBoundary(); Events.Add("read"); return Task.FromResult(Current);
    }
    public Task ValidateReferencesAsync(int? id, EmployeeChanges changes, EmployeeDto? current,
        int? userId, CancellationToken ct)
    {
        executor.RequireBoundary(); Events.Add("validate"); return Task.CompletedTask;
    }
    public Task<EmployeeDto> CreateAsync(EmployeeChanges changes, int? userId, CancellationToken ct) => PersistAsync(null, changes, userId, ct);
    public Task<EmployeeDto> PatchAsync(int id, EmployeeChanges changes, int? userId, CancellationToken ct) => PersistAsync(id, changes, userId, ct);
    private Task<EmployeeDto> PersistAsync(int? id, EmployeeChanges changes, int? userId,
        CancellationToken ct)
    {
        executor.RequireBoundary(); Events.Add("persist");
        var saved = new EmployeeDto { EmployeeId = id ?? 201, IsActive = true, RowVersion = [1,2,3] };
        Current = saved;
        return Task.FromResult(saved);
    }
    public Task NotifyManagerAssignedAsync(EmployeeDto? prior, EmployeeDto saved, int? userId,
        CancellationToken ct)
    {
        executor.RequireBoundary(); Events.Add("notify"); return Task.CompletedTask;
    }
    public Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        executor.RequireBoundary(); Events.Add("delete"); return Task.FromResult(true);
    }

    public Task<EmployeePreviewRow?> GetPreviewAsync(int employeeId, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<EmployeeDto?> GetAsync(int id, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
