// Native generated target contracts. No live SQL or simulated HTTP result is claimed.
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Text.Json;
using ptsOffice.Api.Modules.Countries;
using ptsOffice.Api.Shared.Application;

var checks = 0;
void Check(bool condition, string message)
{
    if (!condition) throw new Exception(message);
    checks++;
    Console.WriteLine("PASS generated Country: " + message);
}
JsonElement Json(string value) => JsonSerializer.Deserialize<JsonElement>(value);
CountryWrite Rule(string method, params object[] arguments)
{
    var type = typeof(CountryDto).Assembly.GetType("ptsOffice.Api.Modules.Countries.CountryWriteRules", true)!;
    try { return (CountryWrite)type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static)!.Invoke(null, arguments)!; }
    catch (TargetInvocationException error) when (error.InnerException is not null)
    {
        ExceptionDispatchInfo.Capture(error.InnerException).Throw();
        throw;
    }
}
void Reject(string input, string field)
{
    try { Rule("Create", CountryHttpRequestReader.Create(Json(input))); }
    catch (ApplicationFailure failure)
    {
        Check(failure.Kind == ApplicationFailureKind.Validation && failure.Fields?.ContainsKey(field) == true, "reject field " + field);
        return;
    }
    throw new Exception("Accepted invalid " + field);
}
var command = CountryHttpRequestReader.Create(Json("""{"isoCode":" in ","name":" India ","isActive":false}"""));
var values = Rule("Create", command);
Check(values.IsoCode == "IN" && values.Name == "India" && !values.IsActive, "trim/uppercase and supplied false are preserved");
Check(Rule("Create", CountryHttpRequestReader.Create(Json("""{"isoCode":"US","name":"United States"}"""))).IsActive, "missing active defaults true");
Reject("""{"isoCode":"AAA","name":"Invalid"}""", "isoCode");
Reject("""{"isoCode":4,"name":"Invalid"}""", "isoCode");
Reject("""{"isoCode":"IN","name":null}""", "name");
Reject("""{"isoCode":"IN","name":"India","isActive":"true"}""", "isActive");
Reject("""{"isoCode":"IN","name":"India","name":"Duplicate"}""", "name");
Reject(JsonSerializer.Serialize(new { isoCode = "IN", name = new string('a', 151) }), "name");
var current = new CountryDto(3, "IN", "India", true);
var patch = CountryHttpRequestReader.Patch(Json("""{"isActive":false}"""));
Check(!Rule("Patch", current, patch).IsActive && Rule("Patch", current, patch).Name == current.Name, "sparse PATCH retains absent fields");
Check(typeof(CountryDto).GetProperty("RowVersion") is null && typeof(PatchCountryCommand).GetProperty("ExpectedRowVersion") is null, "Country does not inherit Department concurrency envelope");
var json = JsonSerializer.SerializeToElement(current, new JsonSerializerOptions(JsonSerializerDefaults.Web));
Check(json.GetProperty("id").GetInt32() == 3 && json.GetProperty("isoCode").GetString() == "IN", "camel-case JSON contract remains stable");
Check(typeof(CountryDto).Assembly.GetType("ptsOffice.Api.Modules.Employees.EmployeeDto") is null, "unselected Employee module absent from compiled application");
Console.WriteLine($"PASS generated Country: {checks} native contract assertions; SQL/HTTP integration remains separate.");
