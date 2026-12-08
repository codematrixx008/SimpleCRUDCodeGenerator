using System.Security.Claims;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Modules.Employees;

// Actual production policy and shared guard; no DB required for these cases.
var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
{
    ["DocumentsNotes:AllowOwnEdit"] = "false",
    ["DocumentsNotes:Grants:ADMIN:2:Read"] = "false",
    ["DocumentsNotes:Grants:ADMIN:2:Write"] = "false",
    ["DocumentsNotes:Grants:READER:2:Read"] = "true",
    ["DocumentsNotes:Grants:READER:2:Write"] = "false",
    ["DocumentsNotes:Grants:WRITER:2:Read"] = "true",
    ["DocumentsNotes:Grants:WRITER:2:Write"] = "true",
    ["DocumentsNotes:Grants:DENIED:2:Read"] = "false",
    ["DocumentsNotes:Grants:DENIED:2:Write"] = "true"
}).Build();
IEntityOwnerAccessPolicy policy = new EmployeeOwnerAccessPolicy(configuration);
var defaultPolicy = new EmployeeOwnerAccessPolicy(new ConfigurationBuilder().Build());
var checks = 0;
void Check(bool ok, string label)
{
    if (!ok) throw new InvalidOperationException("FAIL: " + label);
    Console.WriteLine("PASS: " + label);
    checks++;
}
ClaimsPrincipal Actor(string code, string? employee, string[] roles, string scheme = "EmployeeSession", string id = "1")
{
    var claims = new List<Claim> { new("pts_user_id", id), new("pts_user_code", code), new("pts_session_id", Guid.NewGuid().ToString("D")) };
    if (employee is not null) claims.Add(new("pts_employee_id", employee));
    claims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));
    return new ClaimsPrincipal(new ClaimsIdentity(claims, scheme));
}
var admin = Actor("ADMIN", null, ["ADMIN"]);
Check(policy.AccessDocumentsNotes(admin, "2") == (true, true), "ADMIN without Employee; explicit deny overridden in Documents/Notes only");
Check(policy.Access(admin, "2") == (false, false), "Profile legacy grant unchanged");
Check(policy.AccessDocumentsNotes(Actor("MANAGER", "1", ["HR", "admin"]), "2") == (true, true), "Multiple assigned roles; case-insensitive ADMIN code");
Check(policy.AccessDocumentsNotes(Actor("ADMIN", null, ["HR"]), "2") == (false, false), "UserCode alone does not confer ADMIN");
Check(policy.AccessDocumentsNotes(Actor("A", null, ["ADMIN"], id: "0"), "2") == (false, false), "No positive local user ID means no ADMIN privilege");
Check(policy.AccessDocumentsNotes(Actor("A", null, ["ADMIN"], "Bearer"), "2") == (false, false), "Nonlocal ADMIN role ignored");
var mixed = Actor("A", null, ["HR"]);
mixed.AddIdentity(new ClaimsIdentity(new[] { new Claim(ClaimTypes.Role, "ADMIN") }, "Bearer"));
Check(policy.AccessDocumentsNotes(mixed, "2") == (false, false), "Secondary foreign identity cannot confer ADMIN privilege");
Check(defaultPolicy.AccessDocumentsNotes(Actor("EMP", "2", []), "2") == (true, true), "Default own read/write retained");
Check(policy.AccessDocumentsNotes(Actor("EMP", "2", []), "2") == (true, false), "Own read-only when AllowOwnEdit false");
Check(policy.AccessDocumentsNotes(Actor("EMP", "1", []), "2") == (false, false), "Foreign Employee no grant denied");
Check(policy.AccessDocumentsNotes(Actor("reader", "1", []), "2") == (true, false), "Explicit read-only grant unchanged");
Check(policy.AccessDocumentsNotes(Actor("WRITER", "1", []), "2") == (true, true), "Explicit write grant unchanged");
Check(policy.AccessDocumentsNotes(Actor("DENIED", "2", []), "2") == (false, true), "Explicit deny precedence remains; common guard rejects read=false");
Check(policy.IsCanonicalKey("1") && !policy.IsCanonicalKey("01") && !policy.IsCanonicalKey("0") && !policy.IsCanonicalKey("-1") && !policy.IsCanonicalKey("2147483648") && !policy.IsCanonicalKey(" 1"), "Employee canonical key rules retained");
IEntityOwnerAccessPolicy other = new OtherPolicy();
Check(other.AccessDocumentsNotes(admin, "2") == other.Access(admin, "2"), "Other entity types default to their own existing policy");
var guard = new EntityOwnerAccess(new DbExecutor(new SqlConnectionFactory(configuration)), configuration, [policy]);
foreach (var invalid in new[] { new ClaimsPrincipal(), Actor("A", null, ["ADMIN"], "Bearer") })
{
    try { await guard.RequireDocumentsNotes(invalid, 102, "2", false, default); throw new InvalidOperationException("Expected authentication denial before SQL."); }
    catch (ApiProblem error) when (error.Status == 403) { Check(true, "Shared guard rejects unauthenticated/nonlocal request before SQL"); }
}
try { await guard.RequireDocumentsNotes(admin, 102, " 2", true, default); throw new InvalidOperationException("Expected invalid key before SQL."); }
catch (ApiProblem error) when (error.Status == 400) { Check(true, "Shared guard validates key before any ADMIN authorization or SQL"); }
Console.WriteLine($"PASS: {checks} actual C# policy/early guard checks.");

sealed class OtherPolicy : IEntityOwnerAccessPolicy
{
    public string EntityTypeCode => "OTHER";
    public bool IsCanonicalKey(string entityId) => true;
    public (bool CanRead, bool CanWrite) Access(ClaimsPrincipal user, string entityId) => (false, false);
}
