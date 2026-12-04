// P13 SQL-free GridId protocol/service smoke tests. Execute with .NET 8.
// HTTP owner/policy enforcement and SP execution require isolated SQL+API tests.
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Modules.Grids;

var checks = 0;
void Check(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException("FAIL: " + message);
    checks++;
    Console.WriteLine("PASS: " + message);
}
JsonElement Json(string raw) => JsonSerializer.Deserialize<JsonElement>(raw);

var fake = new FakeGridQueries();
var service = new GridQueryService(fake, new UiLanguageCatalog());
fake.QueryResult = Json("""{"Schema":{"Columns":[]},"Data":{"Rows":[]}}""");
var decorated = await service.QueryAsync(Json("""{"GridId":1010,"Page":1}"""), 51, default);
var decoratedJson = JsonSerializer.SerializeToElement(decorated);
Check(decoratedJson.TryGetProperty("Schema", out _) &&
      decoratedJson.GetProperty("ExportCapabilities").GetProperty("DateRangeLabel").GetString() == "Last updated",
    "registered export-capable schema receives the original DateRangeLabel");
Check(fake.QueryUserId == 51 && fake.QueryInput.GetProperty("Page").GetInt32() == 1,
    "query sends original dynamic request and authenticated user ID to data port");
Check(fake.QueryInput.GetProperty("GridId").GetInt32() == 1010,
    "dynamic GridId remains a number and is not converted to a business DTO");

fake.QueryResult = Json("""{"Data":{"Rows":[1]}}""");
var noSchema = await service.QueryAsync(Json("""{"GridId":1010}"""), 51, default);
Check(JsonSerializer.SerializeToElement(noSchema).GetProperty("Data").GetProperty("Rows")[0].GetInt32() == 1 &&
      !JsonSerializer.SerializeToElement(noSchema).TryGetProperty("ExportCapabilities", out _),
    "query without Schema preserves wire body without export capabilities");
fake.QueryResult = Json("""{"Schema":{"Columns":[]},"Data":{"Rows":[]}}""");
var sectionExport = await service.QueryAsync(Json("""{"GridId":1019}"""), 51, default);
var sectionCapability = JsonSerializer.SerializeToElement(sectionExport).GetProperty("ExportCapabilities");
Check(sectionCapability.GetProperty("Formats").GetArrayLength() == 3 && sectionCapability.GetProperty("AllowSelected").GetBoolean(),
    "approved owner grid advertises supported formats and scope");
var noExport = await service.QueryAsync(Json("""{"GridId":1031}"""), 51, default);
Check(!JsonSerializer.SerializeToElement(noExport).TryGetProperty("ExportCapabilities", out _),
    "non-catalog grid schema does not receive invented export capabilities");

await service.ChooserAsync(1020, 17, default);
Check(fake.ChooserGridId == 1020 && fake.ChooserUserId == 17,
    "chooser preserves grid ID and user context");
await service.DistinctAsync(Json("""{"GridId":1003,"ColumnId":1001}"""), 27, default);
Check(fake.DistinctUserId == 27 && fake.DistinctInput.GetProperty("ColumnId").GetInt32() == 1001,
    "distinct operation preserves dynamic column context");

await service.ExportAsync(Json("""{"GridId":1010,"HeaderLanguage":"HI","localizedheaders":{"stale":"value"},"UseDisplayHeaders":false,"Filters":[]} """), 1010, 29, default);
Check(fake.ExportUserId == 29 && fake.ExportInput.GetProperty("UseDisplayHeaders").GetBoolean(),
    "localized export sets original UseDisplayHeaders=true");
Check(fake.ExportInput.TryGetProperty("LocalizedHeaders", out var localized) &&
      localized.ValueKind == JsonValueKind.Object &&
      !localized.TryGetProperty("stale", out _),
    "localized export removes client-supplied headers before generating trusted headers");
Check(!fake.ExportInput.TryGetProperty("localizedheaders", out _),
    "localized export removes case-variant client header keys");
await service.ExportAsync(Json("""{"GridId":1010,"UseDisplayHeaders":true,"usedisplayheaders":false,"LOCALIZEDHEADERS":{"fake":"header"},"Filters":[]}"""), 1010, 29, default);
Check(!fake.ExportInput.TryGetProperty("UseDisplayHeaders", out _) &&
      !fake.ExportInput.TryGetProperty("usedisplayheaders", out _) &&
      !fake.ExportInput.TryGetProperty("LOCALIZEDHEADERS", out _),
    "non-localized export strips all display/header overrides with original case-insensitive selection");
try
{
    await service.ExportAsync(Json("""{"GridId":1010,"HeaderLanguage":"unlisted"}"""), 1010, 29, default);
    throw new InvalidOperationException("Invalid CSV header language was accepted");
}
catch (ApiProblem problem)
{
    Check(problem.Status == 400 && problem.Message == "Unsupported CSV header language",
        "unsupported CSV language returns original 400 and message");
}
Check(fake.QueryCalls == 4 && fake.ChooserCalls == 1 && fake.DistinctCalls == 1 && fake.ExportCalls == 2,
    "all dynamic operations routed through a single provider-neutral query port");
Console.WriteLine($"P13: {checks} SQL-free checks passed (only when executed by .NET SDK).");

sealed class FakeGridQueries : IGridRepository
{
    public JsonElement QueryResult { get; set; }
    public JsonElement QueryInput { get; private set; }
    public JsonElement DistinctInput { get; private set; }
    public JsonElement ExportInput { get; private set; }
    public int? QueryUserId { get; private set; }
    public int? ChooserUserId { get; private set; }
    public int? DistinctUserId { get; private set; }
    public int? ExportUserId { get; private set; }
    public int ChooserGridId { get; private set; }
    public int QueryCalls { get; private set; }
    public int ChooserCalls { get; private set; }
    public int DistinctCalls { get; private set; }
    public int ExportCalls { get; private set; }

    public Task<JsonElement> Query(JsonElement request, CancellationToken ct, int? userId = null)
    {
        QueryInput = request.Clone(); QueryUserId = userId; QueryCalls++;
        return Task.FromResult(QueryResult.Clone());
    }
    public Task<JsonElement> Chooser(int gridId, CancellationToken ct, int? userId = null)
    {
        ChooserGridId = gridId; ChooserUserId = userId; ChooserCalls++;
        return Task.FromResult(JsonSerializer.SerializeToElement(new { Schema = new { Columns = Array.Empty<int>() } }));
    }
    public Task<JsonElement> Distinct(JsonElement request, CancellationToken ct, int? userId = null)
    {
        DistinctInput = request.Clone(); DistinctUserId = userId; DistinctCalls++;
        return Task.FromResult(Json("""{"Values":[]}"""));
    }
    public Task<JsonElement> Export(JsonElement request, CancellationToken ct, int? userId = null)
    {
        ExportInput = request.Clone(); ExportUserId = userId; ExportCalls++;
        return Task.FromResult(Json("""{"Export":"ready"}"""));
    }
    private static JsonElement Json(string raw) => JsonSerializer.Deserialize<JsonElement>(raw);
}
