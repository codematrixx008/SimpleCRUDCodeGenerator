// Source-implemented, execution requires .NET 8. This suite performs no real SQL writes.
// Run: dotnet run --project server/tests/Architecture.P06.Smoke
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text.Json;
using ptsOffice.Api.Modules.Skills;
using ptsOffice.Api.Modules.Countries;
using ptsOffice.Api.Modules.States;
using ptsOffice.Api.Modules.Cities;
using ptsOffice.Api.Modules.Roles;
using ptsOffice.Api.Shared.Application;

var pass = 0;
void Check(bool condition, string name)
{
    if (!condition) throw new InvalidOperationException($"FAIL: {name}");
    pass++; Console.WriteLine($"PASS: {name}");
}
object Evaluate(string className, string methodName, params object?[] args)
{
    var type = typeof(RoleDto).Assembly.GetType(className, throwOnError: true)!;
    var method = type.GetMethod(methodName, BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Static)!;
    try { return method.Invoke(null, args)!; }
    catch (TargetInvocationException e) when (e.InnerException is not null)
    {
        ExceptionDispatchInfo.Capture(e.InnerException).Throw();
        throw;
    }
}
T FromJson<T>(string json, Func<JsonElement, T> parse)
{
    using var doc = JsonDocument.Parse(json);
    return parse(doc.RootElement);
}
T Resolve<T>(string module, string method, params object[] args)
{
    var name = module switch
    {
        "Countries" => "Country",
        "Cities" => "City",
        _ => module[..^1]
    };
    return (T)Evaluate($"ptsOffice.Api.Modules.{module}.{name}WriteRules", method, args);
}
void Reject(string title, string field, string message, Action work)
{
    try { work(); }
    catch (ApplicationFailure failure)
    {
        Check(failure.Kind == ApplicationFailureKind.Validation && failure.Message == message
            && failure.Fields?.GetValueOrDefault(field) == message, title);
        return;
    }
    throw new InvalidOperationException($"FAIL: {title} accepted");
}

var skills = FromJson("""{"code":" SQL ","name":" Data ","isActive":false,"applicationAreas":["mobile","web"]}""",
    SkillHttpRequestReader.Create);
var skill = Resolve<SkillWrite>("Skills", "Create", skills);
Check(skill.Code == "SQL" && skill.Name == "Data" && !skill.IsActive &&
    skill.ApplicationAreasJson == "[\"mobile\",\"web\"]", "Skill arrays canonicalized and false retained");
Reject("Skill duplicate area", "applicationAreas", "Choose distinct valid application areas.", () =>
    Resolve<SkillWrite>("Skills", "Create", FromJson("""{"code":"SQL","name":"SQL","applicationAreas":["web","web"]}""", SkillHttpRequestReader.Create)));
Reject("Skill invalid member", "applicationAreas", "Choose distinct valid application areas.", () =>
    Resolve<SkillWrite>("Skills", "Create", FromJson("""{"code":"SQL","name":"SQL","applicationAreas":["unknown"]}""", SkillHttpRequestReader.Create)));
Reject("Skill non-array", "applicationAreas", "Choose valid application areas.", () =>
    Resolve<SkillWrite>("Skills", "Create", FromJson("""{"code":"SQL","name":"SQL","applicationAreas":null}""", SkillHttpRequestReader.Create)));

var country = Resolve<CountryWrite>("Countries", "Create", FromJson("""{"isoCode":" in ","name":" India "}""", CountryHttpRequestReader.Create));
Check(country.IsoCode == "IN" && country.Name == "India" && country.IsActive, "Country uppercase ISO and default active");
Reject("Country invalid ISO", "isoCode", "Enter a valid two-letter ISO code.", () =>
    Resolve<CountryWrite>("Countries", "Create", FromJson("""{"isoCode":"1A","name":"Wrong"}""", CountryHttpRequestReader.Create)));
Reject("Country duplicate field", "isoCode", "Unexpected or duplicate field.", () =>
    Resolve<CountryWrite>("Countries", "Create", FromJson("""{"isoCode":"IN","isoCode":"US","name":"Country"}""", CountryHttpRequestReader.Create)));
Reject("Country case-variant field", "IsoCode", "Unexpected or duplicate field.", () =>
    Resolve<CountryWrite>("Countries", "Create", FromJson("""{"IsoCode":"IN","name":"Country"}""", CountryHttpRequestReader.Create)));

var currentState = new StateDto(11, "MH", "Maharashtra", true, 91);
var state = Resolve<StateWrite>("States", "Patch", currentState,
    FromJson("""{"name":" Mumbai ","isActive":false}""", StateHttpRequestReader.Patch));
Check(state.CountryId == 91 && state.Code == "MH" && state.Name == "Mumbai" && !state.IsActive,
    "State sparse PATCH retains parent and handles false");
Reject("State create needs parent", "countryId", "Choose a valid parent.", () =>
    Resolve<StateWrite>("States", "Create", FromJson("""{"code":"MH","name":"Maharashtra"}""", StateHttpRequestReader.Create)));
Reject("State parent type", "countryId", "Choose a valid parent.", () =>
    Resolve<StateWrite>("States", "Create", FromJson("""{"code":"MH","name":"Maharashtra","countryId":"91"}""", StateHttpRequestReader.Create)));

var currentCity = new CityDto(12, "NGP", "Nagpur", true, 21);
var city = Resolve<CityWrite>("Cities", "Patch", currentCity,
    FromJson("""{"isActive":false}""", CityHttpRequestReader.Patch));
Check(city.StateId == 21 && city.Code == "NGP" && !city.IsActive,
    "City PATCH retains parent and handles false");
Reject("City create needs parent", "stateId", "Choose a valid parent.", () =>
    Resolve<CityWrite>("Cities", "Create", FromJson("""{"code":"NGP","name":"Nagpur"}""", CityHttpRequestReader.Create)));

var currentRole = new RoleDto(13, "HR", "Human Resources", true, "Original", DateTime.UtcNow, [1,2,3,4]);
var role = Resolve<RoleWrite>("Roles", "Patch", currentRole,
    FromJson("""{"description":null,"isActive":false,"rowVersion":"AQIDBA=="}""", RoleHttpRequestReader.Patch));
Check(role.Code == "HR" && !role.IsActive && role.Description is null,
    "Role supplied null clears description and false updates active");
Reject("Role description maximum", "description", "Enter a description of at most 500 characters.", () =>
    Resolve<RoleWrite>("Roles", "Create", FromJson(JsonSerializer.Serialize(new
    { code = "HR", name = "HR", description = new string('x', 501) }), RoleHttpRequestReader.Create)));
Reject("Role read-only unknown", "creatorId", "Unexpected or duplicate field.", () =>
    Resolve<RoleWrite>("Roles", "Create", FromJson("""{"code":"HR","name":"HR","creatorId":12}""", RoleHttpRequestReader.Create)));

var fake = new RoleFake { Current = currentRole };
var service = new RoleService(new FakeExecutor(fake), fake);
var stale = FromJson("""{"rowVersion":"stale","description":123}""", RoleHttpRequestReader.Patch);
try { await service.PatchAsync(13, stale, default); throw new Exception("Expected version conflict"); }
catch (ApplicationFailure e) { Check(e.Kind == ApplicationFailureKind.Conflict && e.Code == "ROW_VERSION_CONFLICT", "Role rowVersion precedes invalid fields"); }
Check(await service.PatchAsync(999, stale, default) is null, "Role missing record precedes rowVersion and input errors");
var valid = FromJson("""{"rowVersion":"AQIDBA==","description":null}""", RoleHttpRequestReader.Patch);
Check((await service.PatchAsync(13, valid, default))?.Description is null && fake.Saves == 1 && fake.Locks == 3,
    "Role typed service shares transaction and persists patch");
Console.WriteLine($"P06 pure smoke: {pass} PASS. SQL, HTTP and .NET compilation gates are separate.");

sealed class FakeExecutor(RoleFake repository) : IWriteExecutor
{
    public Task<T> ExecuteAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct,
        System.Data.IsolationLevel isolation = System.Data.IsolationLevel.ReadCommitted) =>
        throw new NotSupportedException("Role requires MasterData boundary.");
    public async Task<T> ExecuteMasterDataAsync<T>(Func<CancellationToken, Task<T>> work, CancellationToken ct)
    {
        repository.Locks++;
        repository.InTransaction = true;
        try { return await work(ct); }
        finally { repository.InTransaction = false; }
    }
}
sealed class RoleFake : IRoleRepository
{
    public RoleDto? Current { get; init; }
    public int Locks { get; set; }
    public bool InTransaction { get; set; }
    public int Saves { get; private set; }
    public Task<RoleDto?> GetForUpdateAsync(int id, CancellationToken ct) =>
        InTransaction ? Task.FromResult(Current?.Id == id ? Current : null) : throw new InvalidOperationException("Missing transaction.");
    public Task<RoleDto> CreateAsync(RoleWrite values, CancellationToken ct) => Save(null, values, ct);
    public Task<RoleDto> PatchAsync(int id, RoleWrite values, CancellationToken ct) => Save(id, values, ct);
    private Task<RoleDto> Save(int? id, RoleWrite values, CancellationToken ct)
    {
        if (!InTransaction) throw new InvalidOperationException("Missing transaction.");
        Saves++;
        return Task.FromResult(new RoleDto(id ?? 1, values.Code, values.Name, values.IsActive,
            values.Description, DateTime.UtcNow, Current?.RowVersion ?? [1,2,3,4]));
    }
    public Task<bool> DeleteAsync(int id, CancellationToken ct) => Task.FromResult(true);

    public Task<RoleDto?> GetAsync(int id, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
