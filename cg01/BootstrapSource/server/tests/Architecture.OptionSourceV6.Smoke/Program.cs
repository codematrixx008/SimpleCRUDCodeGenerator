using System.Security.Claims;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.DropdownOptions;
using ptsOffice.Api.Modules.Users;

static OptionQuery[] Read(string body) { using var doc = JsonDocument.Parse(body); return DropdownOptionsHttpRequestReader.Read(doc.RootElement); }
static void Check(bool condition, string message) { if (!condition) throw new Exception(message); }
static void Reject(string body) { try { Read(body); } catch (ApiProblem error) when (error.Status == 400) { return; } throw new Exception("Invalid request was accepted."); }
var valid = Read("""{"sources":[{"requestKey":"a","sourceKey":"Department","mode":"list"},{"requestKey":"b","sourceKey":"Department","mode":"list"},{"requestKey":"p","sourceKey":"PhoneOwner","mode":"resolve","selectedValues":["7"]},{"requestKey":"r","sourceKey":"Role","mode":"list"}]}""");
Check(valid.Length == 4 && valid[2].SelectedValues![0].ValueKind == JsonValueKind.String, "Typed request mismatch.");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"Department; DROP TABLE Department","mode":"list"}]}""");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"Department","mode":"list","limit":9000}]}""");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"Department","mode":"list","filters":{"sql":"x"}}]}""");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"StateByCountry","mode":"list"}]}""");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"StateByCountry","mode":"list","filters":{"countryId":"1"}}]}""");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"Department","mode":"search","searchText":"x"}]}""");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"PhoneOwner","mode":"resolve","selectedValues":[7]}]}""");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"Department","mode":"list"},{"requestKey":"a","sourceKey":"Country","mode":"list"}]}""");
Reject("""{"sources":[{"requestKey":"a","sourceKey":"Department","sourceKey":"Country","mode":"list"}]}""");
// Contract matrix: all twelve sources, mode/parent/typed-scalar combinations and limits.
var policies = new (string Key, string? Parent, bool Required, bool StringValue)[] {
    ("Department",null,false,false), ("Country",null,false,false), ("Skill",null,false,false),
    ("State","countryId",false,false), ("StateByCountry","countryId",true,false),
    ("City","stateId",false,false), ("CityByState","stateId",true,false),
    ("Currency",null,false,false), ("TimeZone",null,false,false), ("PhoneOwner",null,false,true),
    ("Role",null,false,false), ("EmployeeManager",null,false,false)
};
string Body(params object[] sources) => JsonSerializer.Serialize(new { sources });
foreach (var p in policies)
{
    var query = new Dictionary<string,object?> { ["requestKey"]="k", ["sourceKey"]=p.Key, ["mode"]="list" };
    if (p.Parent is not null) query["filters"] = new Dictionary<string,int> { [p.Parent]=11 };
    Check(Read(Body(query))[0].ParentId == (p.Parent is null ? (int?)null : 11), $"{p.Key} parent lost.");
    query["mode"]="search"; query["searchText"]="  %_[~'  "; query["limit"]=1;
    Check(Read(Body(query))[0].SearchText == "%_[~'", $"{p.Key} literal search lost.");
    query["limit"]=101; Reject(Body(query)); query.Remove("limit"); query.Remove("searchText");
    query["mode"]="resolve"; query["selectedValues"]=new object[]{p.StringValue ? (object)"7" : 7};
    Check(Read(Body(query))[0].SelectedValues!.Length==1, $"{p.Key} resolve lost.");
    query["selectedValues"]=new object[]{p.StringValue ? (object)7 : "7"}; Reject(Body(query));
    foreach (object bad in new object[]{0,-1,2147483648L,1.25,true,"01"," 7","1e1",""}) {
        query["selectedValues"]=new[]{bad}; Reject(Body(query));
    }
    query.Remove("selectedValues"); query["mode"]="list"; query.Remove("filters");
    if (p.Required) Reject(Body(query)); else Check(Read(Body(query))[0].ParentId is null,$"{p.Key} optional parent mismatch.");
    query["filters"]=new Dictionary<string,int>{{"actorId",99}}; Reject(Body(query));
}
Reject("""{"sources":[]}""");
Reject("""{"sources":[{"requestKey":"x","sourceKey":"department","mode":"list"}]}""");
Reject("""{"sources":[{"requestKey":"x","sourceKey":"Department","mode":"list","limit":1}]}""");
Reject("""{"sources":[{"requestKey":"x","sourceKey":"Department","mode":"resolve","selectedValues":[]}]}""");
Reject("""{"sources":[{"requestKey":"x","sourceKey":"Department","mode":"search","searchText":"ab","limit":0}]}""");
Reject("""{"sources":[{"requestKey":"x","sourceKey":"StateByCountry","mode":"list","filters":{"countryId":0}}]}""");
Reject(Body(Enumerable.Range(0,9).Select(i=>(object)new { requestKey=$"r{i}",sourceKey="Department",mode="list" }).ToArray()));
Reject(Body(Enumerable.Range(0,33).Select(i=>(object)new { requestKey=$"r{i}",sourceKey="Department",mode="search",searchText="ab",limit=1 }).ToArray()));
var fake = new FakeOptions();
var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["UserManagement:Enabled"]="true", ["UserManagement:AllowedUserIds:0"]="99" }).Build();
var service = new DropdownOptionsQueryService(fake, new UserManagementAccess(config));
ClaimsPrincipal User(int id) => new(new ClaimsIdentity([new Claim("pts_user_id", id.ToString())], "EmployeeSession"));
var result = await service.QueryAsync(valid, User(1), CancellationToken.None);
Check(fake.Received == 2 && !fake.RoleAllowed && result.Sources.Length == 4 && result.Sources[3].Status == "error", "Unauthorized role or dedup failure.");
Check(result.Sources[0].Items![0].Value.ValueKind == JsonValueKind.Number && result.Sources[2].Items![0].Value.ValueKind == JsonValueKind.String, "Response scalar type mismatch.");
result = await service.QueryAsync(valid, User(99), CancellationToken.None);
Check(fake.Received == 3 && fake.RoleAllowed && result.Sources[3].Status == "ok", "Allowed role policy mismatch.");
// All modes must apply the identical role gate, even when a caller knows an ID.
var roleModes = Read("""{"sources":[{"requestKey":"l","sourceKey":"Role","mode":"list"},{"requestKey":"s","sourceKey":"Role","mode":"search","searchText":"ab"},{"requestKey":"r","sourceKey":"Role","mode":"resolve","selectedValues":[7]}]}""");
var callCount = fake.Calls;
result = await service.QueryAsync(roleModes, User(1), CancellationToken.None);
Check(fake.Calls == callCount && result.Sources.All(row => row.Status == "error" && row.Items is null && row.HasMore is null && row.Retryable == false), "Denied role leaked data or invoked repository.");
result = await service.QueryAsync(roleModes, User(99), CancellationToken.None);
Check(result.Sources.All(row=>row.Status=="ok"), "Role operator modes failed.");
try { await service.QueryAsync(valid, new ClaimsPrincipal(new ClaimsIdentity()), CancellationToken.None); throw new Exception("Anonymous accepted."); }
catch(ApiProblem ex) when (ex.Status==403) { }
var scoped = Read("""{"sources":[{"requestKey":"a","sourceKey":"StateByCountry","mode":"resolve","filters":{"countryId":11},"selectedValues":[7]}]}""");
foreach(var invalid in new[]{"""[{"id":7,"value":7,"displayText":"Wrong parent","cells":{"countryId":12}}]""", """[{"id":7,"value":7,"displayText":"No parent"}]"""}) {
    fake.OverrideJson=invalid;
    try { await service.QueryAsync(scoped,User(99),CancellationToken.None); throw new Exception("Wrong parent was accepted."); }
    catch(InvalidOperationException) { }
}
fake.OverrideJson="""[{"id":7,"value":7,"displayText":"Scoped","cells":{"countryId":11},"disabled":true}]""";
result=await service.QueryAsync(scoped,User(99),CancellationToken.None);
Check(result.Sources[0].Items![0].Disabled,"Inactive scoped resolve was lost.");
fake.OverrideJson=null;
var wire=JsonSerializer.Serialize(result,new JsonSerializerOptions(JsonSerializerDefaults.Web));
using(var doc=JsonDocument.Parse(wire)) Check(doc.RootElement.GetProperty("sources")[0].GetProperty("items")[0].GetProperty("value").ValueKind==JsonValueKind.Number,"Wire casing/scalar mismatch.");
// SQL-free negative result boundary tests: malformed rows must fail closed.
foreach (var invalid in new[] {
    """[{"id":0,"value":0,"displayText":"Invalid"}]""",
    """[{"id":7,"value":8,"displayText":"Mismatch"}]""",
    """[{"id":7,"value":7,"displayText":"Inactive","disabled":true}]""",
    """[{"id":7,"value":7,"displayText":"Duplicate"},{"id":7,"value":7,"displayText":"Duplicate"}]"""
})
{
    fake.OverrideJson = invalid;
    try { await service.QueryAsync([valid[0]], User(99), CancellationToken.None); throw new Exception("Invalid SQL row accepted."); }
    catch (InvalidOperationException) { }
}
fake.OverrideJson = """[{"id":8,"value":"8","displayText":"Wrong resolved value"}]""";
try { await service.QueryAsync([valid[2]], User(99), CancellationToken.None); throw new Exception("Unrequested resolve row accepted."); }
catch (InvalidOperationException) { }
fake.OverrideJson = null;
using var cts = new CancellationTokenSource(); cts.Cancel();
try { await service.QueryAsync(valid, User(99), cts.Token); throw new Exception("Cancellation not propagated."); } catch (OperationCanceledException) { }
Console.WriteLine("PASS: typed requests, strict negative input, batch dedup/correlation, role gate, scalar type and cancellation (SQL-free fake). ");

sealed class FakeOptions : IDropdownOptionsRepository
{
    public string? OverrideJson { get; set; }
    public int Received { get; private set; }
    public int Calls { get; private set; }
    public bool RoleAllowed { get; private set; }
    public Task<IReadOnlyList<OptionSqlRow>> QueryAsync(OptionQuery[] queries, int actorId, bool canManageRoles, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested(); Calls++; Received = queries.Length; RoleAllowed = canManageRoles;
        if (actorId <= 0 || !canManageRoles && queries.Any(q => q.SourceKey == "Role")) throw new Exception("Role data leaked to repository.");
        return Task.FromResult<IReadOnlyList<OptionSqlRow>>(queries.Select(q => new OptionSqlRow { RequestKey=q.RequestKey,
            ItemsJson=OverrideJson ?? (q.SourceKey=="PhoneOwner" ? """[{"id":7,"value":"7","displayText":"Employee"}]""" : """[{"id":7,"value":7,"displayText":"Item"}]""") }).ToArray());
    }
}
