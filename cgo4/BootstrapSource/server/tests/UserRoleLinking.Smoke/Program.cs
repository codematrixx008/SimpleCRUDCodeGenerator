using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Users;
using ptsOffice.Api.Modules.Roles;
using ptsOffice.Api.Modules.Grids;
using ptsOffice.Api.Modules.Auth;
// Fresh disposable SQL only. This harness never applies historical upgrades or demo installers.
if (Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL") != "1")
    throw new InvalidOperationException("Disposable SQL opt-in required.");
var root = Path.GetFullPath(args[0]);
var output = Environment.GetEnvironmentVariable("PTS_TEST_OUTPUT")
    ?? throw new InvalidOperationException("PTS_TEST_OUTPUT is required outside source.");
Directory.CreateDirectory(output);
var masterConnection = Environment.GetEnvironmentVariable("PTS_TEST_MASTER_SQL")
    ?? throw new InvalidOperationException("PTS_TEST_MASTER_SQL is required.");
await using var master = new SqlConnection(masterConnection);
await master.OpenAsync();
var database = "BTSUserRolesFresh_" + Guid.NewGuid().ToString("N");
await master.ExecuteAsync($"CREATE DATABASE [{database}]; ALTER DATABASE [{database}] SET COMPATIBILITY_LEVEL = 150;");
var connection = new SqlConnectionStringBuilder(masterConnection) { InitialCatalog = database }.ConnectionString;
await using var db = new SqlConnection(connection);
await db.OpenAsync();
int checks = 0;
void Check(bool ok, string title)
{
    if (!ok) throw new InvalidOperationException("FAIL: " + title);
    checks++;
    Console.WriteLine("PASS: " + title);
}
async Task Apply(string text)
{
    // sqlcmd owns :ON ERROR EXIT in operator execution. Dapper propagates every failed batch.
    text = Regex.Replace(text, @"^:ON ERROR EXIT\s*$", "", RegexOptions.Multiline | RegexOptions.IgnoreCase);
    foreach (var batch in Regex.Split(text, @"^\s*GO\s*(?:--.*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase))
        if (!string.IsNullOrWhiteSpace(batch)) await db.ExecuteAsync(batch, commandTimeout: 120);
}
var combined = await File.ReadAllTextAsync(Path.Combine(root, "database/Utilities/Combined_Setup.sql"));
await Apply(combined);
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee") == 0 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users") == 0,
    "fresh setup contains no Employee or User fixtures");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Roles WHERE Code='ADMIN' AND IsActive=1") == 1 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserRoles") == 0,
    "fresh setup seeds only the reserved ADMIN role, with no assignments");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTabs") == 49 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppSections") == 59 &&
    await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppLayoutMappings") == 125,
    "current fresh navigation and layout manifest is complete");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE ColumnId BETWEEN 85101 AND 85111 OR ColumnId BETWEEN 85201 AND 85205 OR ColumnId BETWEEN 85007 AND 85009") == 19,
    "19 safe view/physical/snapshot columns registered");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGridColumns WHERE GridId IN(1028,1029)") == 22,
    "two GridId views share safe mapping projection");
Check(await db.ExecuteScalarAsync<string>("SELECT TYPE_NAME(user_type_id) FROM sys.columns WHERE object_id=OBJECT_ID('dbo.UserRoles') AND name='UserRoleId'") == "int",
    "mapping PK uses INT");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables WHERE name IN('Permissions','RolePermissions')") == 0,
    "Permissions remains deferred");
await Apply(await File.ReadAllTextAsync(Path.Combine(root, "database/Utilities/Initialize_Administrator.sql")));
// Local test fixtures are created only after the fresh administrator invariant passes.
var hash = new Microsoft.AspNetCore.Identity.PasswordHasher<string>()
    .HashPassword("role-link-fixture", Guid.NewGuid().ToString("N"));
await db.ExecuteAsync("""
    DECLARE @Currency INT = (SELECT Id FROM dbo.Currency WHERE IsoCode='INR');
    DECLARE @Status INT = (SELECT TOP (1) c.Id FROM dbo.AppChoices c
        JOIN dbo.AppChoicesGroups g ON g.Id=c.GroupId
        WHERE c.GroupId=2 AND c.ChoiceCode='active');
    INSERT dbo.Employee(EmployeeCode,FullName,Description,Email,Quantity,SalaryAmount,SalaryCurrencyId,GrowthPercent,StatusChoiceId)
    VALUES ('EMP-001','Role link actor','','actor@example.test',0,0,@Currency,0,@Status),
           ('EMP-002','Role link target','','target@example.test',0,0,@Currency,0,@Status);
    INSERT dbo.Users(UserCode,DisplayName,Email,PasswordHash,ActivatedUtc)
    SELECT EmployeeCode,FullName,Email,@Hash,SYSUTCDATETIME() FROM dbo.Employee;
    UPDATE e SET UserId=u.UserId FROM dbo.Employee e JOIN dbo.Users u ON u.UserCode=e.EmployeeCode;
    """, new { Hash = hash });
var actor = await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='EMP-001'");
var target = await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='EMP-002'");
var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:DefaultConnection"] = connection }).Build(); var factory = new SqlConnectionFactory(config); var links = new UserRoleRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(factory)); var roleDb = new DbExecutor(factory); var roles = new RoleRepository(roleDb); var roleService = new RoleService(roleDb, roles); var grid = new GridRepository(factory);
JsonElement Input(object o) => JsonSerializer.SerializeToElement(o);
async Task<RoleDto?> SaveRole(int? id, JsonElement body, CancellationToken ct) => id.HasValue
    ? await roleService.PatchAsync(id.Value, RoleHttpRequestReader.Patch(body), ct)
    : await roleService.CreateAsync(RoleHttpRequestReader.Create(body), ct);
async Task<RoleDto> Role(string code, bool active = true) => await SaveRole(null, Input(new { code, name = code, isActive = active }), default) ?? throw new Exception();
async Task Problem(Func<Task> action, int status, string title) { try { await action(); Check(false, title); } catch (ApiProblem ex) { Check(ex.Status == status, title); } }
var a = await Role("SQL_ALPHA"); var b = await Role("SQL_BETA"); var one = await links.Assign(target, a.Id, actor, default); var two = await links.Assign(target, b.Id, actor, default); var other = await links.Assign(actor, a.Id, actor, default);
Check(one.Id > 0 && one.AssignedByUserId == actor && one.AssignedUtc.Kind == DateTimeKind.Utc, "assignment ID, actor and UTC stamped by repository"); Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserRoles WHERE UserId=@target", new { target }) == 2, "one User has multiple Roles"); Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserRoles WHERE RoleId=@id", new { id = a.Id }) == 2, "one Role has multiple Users");
await Problem(async () => { await links.Assign(target, a.Id, actor, default); }, 409, "duplicate pair returns409");
try { await db.ExecuteAsync("INSERT dbo.UserRoles(UserId,RoleId,AssignedByUserId) VALUES(@target,@id,@actor)", new { target, id = a.Id, actor }); Check(false, "unique pair enforced"); } catch (SqlException ex) { Check(ex.Number is 2601 or 2627, "SQL unique pair enforced independently"); }
var inactive = await Role("SQL_INACTIVE", false); await Problem(async () => { await links.Assign(target, inactive.Id, actor, default); }, 422, "inactive Role cannot be assigned"); await Problem(async () => { await links.Assign(int.MaxValue, a.Id, actor, default); }, 404, "unknown User rejected"); await Problem(async () => { await links.Assign(target, int.MaxValue, actor, default); }, 404, "unknown Role rejected");
var before = await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserAccountActivity"); await Problem(async () => { await links.Remove(target, [one.Id, other.Id], actor, default); }, 404, "mixed-owner removal rejected atomically"); Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserRoles WHERE UserRoleId=@id", new { id = one.Id }) == 1 && await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserAccountActivity") == before, "failed mixed remove retains all links and adds no audit"); await Problem(async () => { await links.Remove(target, [], actor, default); }, 422, "empty removal rejected"); await Problem(async () => { await links.Remove(target, [one.Id, one.Id], actor, default); }, 422, "duplicate removal references rejected");
await Problem(async () => { await roles.DeleteAsync(a.Id, default); }, 409, "assigned Role Delete rejected by repository"); try { await db.ExecuteAsync("DELETE dbo.Roles WHERE Id=@id", new { id = a.Id }); Check(false, "FK delete enforcement"); } catch (SqlException ex) { Check(ex.Number == 547, "SQL restrictive FK also prevents Role deletion"); }
var races = await Role("SQL_RACE"); async Task<bool> AssignRace() { try { await links.Assign(target, races.Id, actor, default); return true; } catch (ApiProblem ex) when (ex.Status == 409) { return false; } }
var winners = await Task.WhenAll(AssignRace(), AssignRace()); Check(winners.Count(x => x) == 1, "concurrent duplicate assign has exactly one winner"); Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserAccountActivity WHERE Action='RoleAssigned' AND RelatedRoleId=@id", new { id = races.Id }) == 1, "concurrent assign creates one activity event");
var pending = await db.ExecuteScalarAsync<int>("INSERT dbo.Users(UserCode,DisplayName,IsActive) OUTPUT INSERTED.UserId VALUES('LINK-PENDING','Pending link user',0)"); var pendingLink = await links.Assign(pending, b.Id, actor, default); Check(pendingLink.UserId == pending, "pending/inactive User can be provisioned without login changes"); Check(await new AccountRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(factory)).FindLogin("LINK-PENDING", default) is null, "membership does not enable pending/inactive login");
await SaveRole(a.Id, Input(new { name = "SQL_ALPHA_RENAMED", rowVersion = Convert.ToBase64String(a.RowVersion) }), default); Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserAccountActivity WHERE RelatedRoleId=@id AND RelatedRoleName='SQL_ALPHA'", new { id = a.Id }) == 2, "assigned Role snapshot survives later rename"); await links.Remove(target, [one.Id], actor, default); await links.Remove(actor, [other.Id], actor, default); Check(await roles.DeleteAsync(a.Id, default), "unassigned Role can be deleted"); Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserAccountActivity WHERE RelatedRoleId=@id", new { id = a.Id }) == 4, "history snapshots survive Role deletion"); await Problem(async () => { await links.Remove(target, [one.Id], actor, default); }, 404, "stale immutable assignment reference rejected");
// Real paging/filter/distinct through the existing processor, never a custom list API.
for (int i = 0; i < 12; i++) { var extra = await Role("SQL_PAGE_" + i); await links.Assign(target, extra.Id, actor, default); }
object Request(int gid, int owner, int page = 1, object? filter = null) => new { GridId = gid, PageNumber = page, PageSize = 10, IncludeSchema = true, ColumnIds = new[] { 85102, 85103, 85104, 85106, 85107 }, ContextIds = new Dictionary<string, int> { { gid == 1028 ? "userId" : "roleId", owner } }, Filters = filter, Sort = new[] { new { ColumnId = 85101, Direction = "asc" } } };
foreach (var pair in new[] { (1028, target), (1029, b.Id) }) { var q = await grid.Query(Input(Request(pair.Item1, pair.Item2)), default, actor); Check(q.GetProperty("Schema").GetProperty("RowIdColumnId").GetInt32() == 85101, "registered shared-SP schema " + pair.Item1); Check(q.GetProperty("Data").GetProperty("Rows").EnumerateArray().All(x => x.GetProperty(pair.Item1 == 1028 ? "85102" : "85103").GetInt32() == pair.Item2), "every row belongs to requested owner " + pair.Item1); try { await grid.Query(Input(new { GridId = pair.Item1, PageNumber = 1, PageSize = 10 }), default, actor); Check(false, "missing owner"); } catch (SqlException ex) { Check(ex.Number == 51740, "missing owner rejected " + pair.Item1); } Check(!(await grid.Chooser(pair.Item1, default, actor)).GetRawText().Contains("PasswordHash"), "safe chooser metadata " + pair.Item1); }
Check((await grid.Query(Input(Request(1028, target, 2)), default, actor)).GetProperty("Data").GetProperty("Rows").GetArrayLength() > 0, "membership pagination returns next page");
var filtered = await grid.Query(Input(Request(1028, target, filter: new { Advanced = new { Combinator = "and", Rules = new[] { new { ColumnId = 85106, Operator = "equals", Value = b.Code } } } })), default, actor); Check(filtered.GetProperty("Data").GetProperty("TotalCount").GetInt32() == 1, "numeric ColumnId filter uses shared SQL engine");
var updatedB = await SaveRole(b.Id, Input(new { isActive = false, rowVersion = Convert.ToBase64String(b.RowVersion) }), default) ?? throw new Exception();
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserRoleAssignments WHERE RoleId=@id AND RoleActive=0", new { id = b.Id }) == 2, "deactivating a Role retains visible existing assignments");
Check(await links.Remove(target, [two.Id], actor, default) == 1, "inactive Role assignment can still be removed");
await SaveRole(b.Id, Input(new { isActive = true, rowVersion = Convert.ToBase64String(updatedB.RowVersion) }), default); await links.Assign(target, b.Id, actor, default);
var raceDelete = await Role("SQL_DELETE_RACE");
async Task<string> RaceAssign() { try { await links.Assign(target, raceDelete.Id, actor, default); return "assigned"; } catch (ApiProblem ex) when (ex.Status == 404) { return "missing"; } }
async Task<string> RaceDelete() { try { return await roles.DeleteAsync(raceDelete.Id, default) ? "deleted" : "missing"; } catch (ApiProblem ex) when (ex.Status == 409) { return "linked"; } }
var raceResults = await Task.WhenAll(RaceAssign(), RaceDelete());
Check((raceResults[0] == "assigned" && raceResults[1] == "linked") || (raceResults[0] == "missing" && raceResults[1] == "deleted"), "concurrent assign/delete serializes without orphan or cascade");
if (raceResults[0] == "assigned") { var linkId = await db.ExecuteScalarAsync<int>("SELECT UserRoleId FROM dbo.UserRoles WHERE RoleId=@id", new { id = raceDelete.Id }); await links.Remove(target, [linkId], actor, default); await roles.DeleteAsync(raceDelete.Id, default); }
var distinct = await grid.Distinct(Input(new { GridId = 1028, ContextIds = new { userId = target }, ColumnId = 85104 }), default, actor);
Check(distinct.GetProperty("values").EnumerateArray().All(x => x.GetString() == "EMP-002"), "distinct User codes cannot escape selected User scope");
// Leave predictable active fixture roles for UI; no business Roles are seeded by application setup.
var alpha = await Role("UI Role Alpha"); var beta = await Role("UI Role Beta"); var hidden = await Role("UI Role Inactive", false); var foreign = await links.Assign(actor, beta.Id, actor, default);
await File.WriteAllTextAsync(Path.Combine(output, "fixture.json"), JsonSerializer.Serialize(new { userId = actor, otherId = target, alphaId = alpha.Id, betaId = beta.Id, inactiveId = hidden.Id, foreignAssignmentId = foreign.Id, baseRoleId = b.Id }));
var fresh = "BTSLinksFresh_" + Guid.NewGuid().ToString("N"); await master.ExecuteAsync($"CREATE DATABASE [{fresh}]"); db.ChangeDatabase(fresh); await Apply(combined); Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTabs") == 49 && await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables") == 56, "fresh setup creates49 tabs and56 physical tables"); Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Roles WHERE Code='ADMIN' AND IsActive=1") == 1, "fresh install retains reserved ADMIN role");
await File.WriteAllTextAsync(Path.Combine(output, "sql-linking-results.json"), JsonSerializer.Serialize(new { checks, freshCombined = true })); Console.WriteLine($"PASS: {checks} linking SQL checks.");
