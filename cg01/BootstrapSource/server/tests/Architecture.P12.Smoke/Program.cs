// P12 SQL-free source contract tests. Execute with .NET 8.
// SQL ETag/304, If-Match version races, notifications, isolation and browser caches
// still require authenticated HTTP + isolated SQL Server regression fixtures.
using System.Reflection;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Primitives;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Modules.Grids;
using ptsOffice.Api.Modules.Settings;
using ptsOffice.Api.Modules.Users;

var checks = 0;
void Check(bool condition, string message)
{
    if (!condition) throw new Exception("FAIL: " + message);
    Console.WriteLine("PASS: " + message);
    checks++;
}
JsonElement Json(string raw) => JsonSerializer.Deserialize<JsonElement>(raw);
void Reject(int status, Action action, string label)
{
    try { action(); }
    catch (ApiProblem problem) { Check(problem.Status == status, label); return; }
    throw new Exception("FAIL: accepted " + label);
}

var languages = new UiLanguageCatalog();
var parser = new AccountPreferenceWriteParser(languages);
var preference = parser.Parse(Json("""{"format.date":"iso","grid.cellWrap":false,"ui.language":"HI"}"""));
Check(preference.Changes.Count == 3, "known preference fields accepted");
Check(preference.Changes.Single(value => value.Key == "grid.cellWrap").Value.ValueKind == JsonValueKind.False,
    "false is a supplied preference value");
Check(preference.Changes.Single(value => value.Key == "ui.language").Value.GetString() == "hi",
    "UI language uses original catalog normalization");
var clear = parser.Parse(Json("""{"ui.language":null}"""));
Check(clear.Changes.Single().IsReset, "explicit null requests an override reset");
Check(parser.Parse(Json("{}" )).Changes.Count == 0, "empty preference object remains valid");
Reject(400, () => parser.Parse(Json("[]")), "non-object 400");
Reject(400, () => parser.Parse(Json("""{"grid.density":"compact","grid.density":"normal"}""")),
    "duplicate known key 400");
Reject(422, () => parser.Parse(Json("""{"unknown.key":null}""")), "unknown preference 422");
Reject(422, () => parser.Parse(Json("""{"grid.cellWrap":"true"}""")), "toggle rejects a string 422");
Reject(422, () => parser.Parse(Json("""{"ui.language":"invalid"}""")), "invalid UI language in preferences 422");
Check(parser.Language("EN").Changes.Single().Value.GetString() == "en", "typed language path uses preference registry");

var emptySnapshot = new PreferencesSnapshot(new Dictionary<string, JsonElement>(), []);
var reordered1 = new PreferencesSnapshot(new Dictionary<string, JsonElement>
{
    ["grid.density"] = Json("\"normal\""), ["format.date"] = Json("\"iso\"")
}, ["grid.density"]);
var reordered2 = new PreferencesSnapshot(new Dictionary<string, JsonElement>
{
    ["format.date"] = Json("\"iso\""), ["grid.density"] = Json("\"normal\"")
}, ["grid.density"]);
Check(PreferenceSnapshotVersion.From(reordered1).ToString() == PreferenceSnapshotVersion.From(reordered2).ToString(),
    "ETag deterministic regardless of dictionary iteration order");
Check(PreferenceSnapshotVersion.From(emptySnapshot).ToString() != PreferenceSnapshotVersion.From(reordered1).ToString(),
    "ETag changes with effective snapshot");

var store = new FakeAccountPreferences();
var accountService = new AccountPreferenceService(store, parser);
await accountService.PatchAsync(51, Json("""{"grid.density":"compact"}"""), default);
Check(store.LastUser == 51 && store.LastWrite?.Changes.Single().Key == "grid.density" && store.Reads == 1,
    "settings PATCH passes typed operation to write port and returns refreshed snapshot");
await accountService.ResetAsync(51, "format.date", default);
Check(store.LastReset == "format.date" && store.Reads == 2, "reset validates registry key and refreshes snapshot");
Reject(404, () => accountService.ResetAsync(51, "not.known", default).GetAwaiter().GetResult(),
    "unknown reset key retains 404");
await accountService.SetLanguageAsync(51, "en", default);
Check(store.LastWrite?.Changes.Single().Key == "ui.language", "language update uses same write port");

// Actual controller, fake persistence: the header is a consistency assertion, never an identity source.
const string accountHeader = "X-Preference-Account";
AccountPreferencesController Controller(StringValues? expected = null, int principalId = 52)
{
    var context = new DefaultHttpContext();
    context.User = new ClaimsPrincipal(new ClaimsIdentity([new Claim("pts_user_id", principalId.ToString())], "fixture"));
    if (expected.HasValue) context.Request.Headers[accountHeader] = expected.Value;
    return new AccountPreferencesController(accountService) { ControllerContext = new ControllerContext { HttpContext = context } };
}
var mismatchRead = Controller(new StringValues("51"));
var previousReads = store.Reads;
var previousWrite = store.LastWrite;
var previousReset = store.LastReset;
foreach (var expected in new StringValues[] { "51", "", "052", "52,52", new StringValues(new[] { "52", "52" }) })
{
    var controller = Controller(expected);
    Reject(409, () => controller.Get(default).GetAwaiter().GetResult(), "wrong/malformed account GET rejected");
    Reject(409, () => controller.Patch(Json("""{"ui.language":"hi"}"""), default).GetAwaiter().GetResult(), "wrong/malformed account PATCH rejected");
    Reject(409, () => controller.Reset("ui.language", default).GetAwaiter().GetResult(), "wrong/malformed account DELETE rejected");
}
Check(store.Reads == previousReads && ReferenceEquals(store.LastWrite, previousWrite) && store.LastReset == previousReset,
    "all mismatched operations rejected before persistence");
try { await mismatchRead.Get(default); throw new Exception("Expected mismatch"); }
catch (ApiProblem problem) { Check(problem.Code == "PREFERENCE_ACCOUNT_CHANGED", "stable account mismatch code"); }
var matching = Controller(new StringValues("52"));
Check(await matching.Get(default) is OkObjectResult && matching.Response.Headers[accountHeader] == "52", "matching account GET echoes principal");
var unchanged = Controller(new StringValues("52"));
unchanged.Request.Headers["If-None-Match"] = matching.Response.Headers["ETag"];
Check(await unchanged.Get(default) is StatusCodeResult { StatusCode: 304 } && unchanged.Response.Headers[accountHeader] == "52", "matching 304 echoes principal");
var wrongConditional = Controller(new StringValues("51"));
wrongConditional.Request.Headers["If-None-Match"] = matching.Response.Headers["ETag"];
Reject(409, () => wrongConditional.Get(default).GetAwaiter().GetResult(), "mismatch rejected before conditional 304");
var writeController = Controller(new StringValues("52"));
await writeController.Patch(Json("""{"notification.quietHours":"22:00-07:00"}"""), default);
Check(store.LastUser == 52 && writeController.Response.Headers[accountHeader] == "52", "matching PATCH uses principal and echoes identity");
var resetController = Controller(new StringValues("52"));
await resetController.Reset("notification.quietHours", default);
Check(store.LastReset == "notification.quietHours" && resetController.Response.Headers[accountHeader] == "52", "matching DELETE echoes identity");
var legacy = Controller();
Check(await legacy.Get(default) is OkObjectResult && legacy.Response.Headers[accountHeader] == "52", "legacy omitted-header GET remains compatible");
Reject(403, () => Controller(new StringValues("52"), 0).Get(default).GetAwaiter().GetResult(), "invalid principal remains forbidden");
Reject(422, () => parser.Parse(Json("""{"notification.quietHours":{}}""")), "quiet hours rejects object");
Reject(422, () => parser.Parse(Json("""{"notification.quietHours":"07:00-07:00"}""")), "quiet hours rejects equal endpoints");
Check(parser.Parse(Json("""{"notification.quietHours":null}""")).Changes.Single().IsReset, "quiet hours null resets");
Check(parser.Parse(Json("""{"notification.quietHours":"off"}""")).Changes.Single().Value.GetString() == "off", "quiet hours off remains valid");

var users = new FakeUserQueries();
var userLanguage = new UserLanguageService(users, accountService, languages);
users.Active = false;
Check(!(await userLanguage.GetAsync(51, default)).IsActive, "inactive user prevented from reading language");
Check(!(await userLanguage.PutAsync(51, "hi", default)).IsActive, "inactive user prevented from updating language");
users.Active = true;
Reject(400, () => userLanguage.PutAsync(51, "unsupported", default).GetAwaiter().GetResult(),
    "UI language endpoint preserves 400 for unsupported code");
var updated = await userLanguage.PutAsync(51, "HI", default);
Check(updated.IsActive && updated.Language == "hi", "UI language update matches supported catalog code");

var gridStore = new FakeGridPreferenceWrites();
var gridService = new GridPreferenceService(gridStore);
await gridService.SaveAsync(1010, 51, Json("""{"VisibleColumnIds":[1001]}"""), "AQID", default);
Check(gridStore.LastSave is { GridId:1010, UserId:51, ExpectedVersion:"AQID" },
    "grid save retains typed GridId/UserId/version envelope");
await gridService.ResetAsync(1010, 51, null, default);
Check(gridStore.LastReset is { GridId:1010, UserId:51, ExpectedVersion:null },
    "grid reset retains optional If-Match semantics");
await gridService.EffectiveAsync(1010, 51, default);
Check(gridStore.Reads == 1, "grid read routed through the query port");

var headers = typeof(GridPreferenceService).Assembly.GetType("ptsOffice.Api.Modules.Grids.GridPreferenceHeaders", true)!;
var headerMethod = headers.GetMethod("ExpectedVersion", BindingFlags.NonPublic | BindingFlags.Static)!;
string? Header(string raw) => (string?)headerMethod.Invoke(null, [raw]);
Check(Header("\"AQID\"") == "AQID" && Header("") is null,
    "If-Match header extraction keeps legacy trim and missing-header behavior");
Console.WriteLine($"P12: {checks} SQL-free checks passed (only when executed by .NET SDK).");

sealed class FakeAccountPreferences : IAccountPreferenceRepository
{
    public int Reads { get; private set; }
    public int LastUser { get; private set; }
    public string? LastReset { get; private set; }
    public PatchAccountPreferencesCommand? LastWrite { get; private set; }
    public Task<PreferencesSnapshot> GetAsync(int userId, CancellationToken ct)
    {
        Reads++;
        return Task.FromResult(new PreferencesSnapshot(new Dictionary<string, JsonElement>(), []));
    }
    public Task Save(int userId, PatchAccountPreferencesCommand command, CancellationToken ct)
    {
        LastUser = userId;
        LastWrite = command;
        return Task.CompletedTask;
    }
    public Task Reset(int userId, string key, CancellationToken ct)
    {
        LastReset = key;
        return Task.CompletedTask;
    }
}
sealed class FakeUserQueries : IUserRepository
{
    public bool Active { get; set; }
    public Task<bool> IsActive(int userId, CancellationToken ct) => Task.FromResult(Active);
    public Task<UserDto?> GetAsync(int id, CancellationToken ct) => Task.FromResult<UserDto?>(null);

    public Task<UserDto> CreateAsync(CreateUserRequest request, int actorUserId, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed class FakeGridPreferenceWrites : IGridPreferenceRepository
{
    public int Reads { get; private set; }
    public SaveGridPreferenceCommand? LastSave { get; private set; }
    public ResetGridPreferenceCommand? LastReset { get; private set; }
    public Task<object> Effective(int gridId, int? userId, CancellationToken ct)
    {
        Reads++;
        return Task.FromResult<object>(new { GridId = gridId, UserId = userId });
    }
    public Task<object> Save(SaveGridPreferenceCommand command, CancellationToken ct)
    {
        LastSave = command;
        return Task.FromResult<object>(new { command.GridId });
    }
    public Task<object> Reset(ResetGridPreferenceCommand command, CancellationToken ct)
    {
        LastReset = command;
        return Task.FromResult<object>(new { command.GridId });
    }
}
