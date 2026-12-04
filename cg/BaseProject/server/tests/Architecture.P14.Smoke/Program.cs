// P14 SQL-free export boundary smoke tests; execute with .NET 8 SDK.
// Real stored-procedure resultsets, Chromium PDF, and HTTP headers require integration fixtures.
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Modules.Exports;

var count = 0;
void Check(bool ok, string label)
{
    if (!ok) throw new InvalidOperationException("FAIL: " + label);
    count++;
    Console.WriteLine("PASS: " + label);
}

JsonElement Json(string value) => JsonSerializer.Deserialize<JsonElement>(value);
var languages = new UiLanguageCatalog();
var query = new JsonObject { ["GridId"] = 1010, ["Filters"] = new JsonArray() };
var criterion = new GridExportCriteria(1010, query, "csv", null, null, null, null);
var source = new FakeRowSource();
var config = new ConfigurationBuilder().Build();
var options = Options.Create(new GridQueryOptions { MaxExportRows = 6 });
var exporter = new GridExportService(source, languages, options, config);

foreach (var (milliseconds, expected) in new[]
{
    (0, "2026-12-01T02:00:00Z"),
    (100, "2026-12-01T02:00:00.100Z"),
    (450, "2026-12-01T02:00:00.450Z"),
    (451, "2026-12-01T02:00:00.451Z")
})
{
    var instant = new DateTime(2026, 12, 1, 2, 0, 0, milliseconds, DateTimeKind.Utc);
    Check(ExportText.Format(instant, new ExportColumn(84304, "Created", "datetime")) == expected,
        $"CSV timestamp preserves SQL style 126 precision for {milliseconds} milliseconds");
}

await using (var file = (await exporter.Generate(criterion, 57, default)).Content)
{
    using var reader = new StreamReader(file, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
    var csv = await reader.ReadToEndAsync();
    Check(csv.Contains("\"Name\",\"Amount\""), "CSV headers preserve source order");
    Check(csv.Contains("\"'=SUM(1,2)\""), "CSV formula injection protection preserved");
    Check(csv.Contains("\"A, B\""), "CSV comma quoting preserved");
    Check(csv.Contains("\"4.25\""), "CSV exact decimal formatting preserved");
}
Check(source.UserId == 57 && source.Limit == 6 && source.GridId == 1010,
    "authenticated user, GridId and configured export limit forwarded unchanged");
Check(source.LastHeader == "Name", "untranslated header uses original SP metadata name");
Check(source.RowsEnumerated == 1, "rows streamed once; no eager materialization");

source.RowsEnumerated = 0;
var xlsx = criterion with { Format = "xlsx" };
await using (var file = (await exporter.Generate(xlsx, 88, default)).Content)
{
    using var zip = new ZipArchive(file, ZipArchiveMode.Read, leaveOpen: true);
    var sheet = zip.GetEntry("xl/worksheets/sheet1.xml");
    Check(sheet is not null, "XLSX writer still produces a worksheet");
    using var reader = new StreamReader(sheet!.Open());
    var xml = await reader.ReadToEndAsync();
    Check(xml.Contains("A, B") && xml.Contains("4.25"),
        "XLSX worksheet includes streamed values");
}
Check(source.UserId == 88 && source.RowsEnumerated == 1,
    "XLSX shares the same single-pass stream and user context");

// Existing selected/allMatching scope and deduplication stay in GridExportCriteria.
var selected = GridExportCriteria.FromRequest(
    new ExportRequest(JsonSerializer.Deserialize<JsonElement>("""{"GridId":1010}"""),
        "csv", "selected", ["1", "1", "2"], null), languages);
var ids = selected.Query["SelectedRowIds"]!.AsArray();
Check(ids.Count == 2 && ids[0]!.GetValue<string>() == "1" && ids[1]!.GetValue<string>() == "2",
    "selected scope keeps original stable ID deduplication");
var all = GridExportCriteria.FromRequest(
    new ExportRequest(JsonSerializer.Deserialize<JsonElement>("""{"GridId":1010}"""),
        "csv", "allMatching", null, null), languages);
Check(!all.Query.ContainsKey("SelectedRowIds"), "allMatching scope stays unrestricted by selected IDs");

var explicitColumns = GridExportCriteria.FromRequest(new ExportRequest(
    Json("""{"GridId":1010,"ColumnIds":[83703,83702]}"""), "csv", "allMatching", null, null), languages);
Check(explicitColumns.Query["ColumnIds"]!.ToJsonString() == "[83703,83702]",
    "direct export preserves explicit approved ColumnId order for SQL validation");
foreach (var invalidColumns in new[] { "[]", "[83703,83703]", "[0]", "[1.5]", "[\"83703\"]", "{}", "true" })
{
    try
    {
        GridExportCriteria.FromRequest(new ExportRequest(Json("{\"GridId\":1010,\"ColumnIds\":" + invalidColumns + "}"), "csv", "allMatching", null, null), languages);
        throw new InvalidOperationException("Invalid ColumnIds accepted");
    }
    catch (ptsOffice.Api.Infrastructure.Http.ApiProblem error)
    {
        Check(error.Status == 400, "malformed/empty/duplicate explicit ColumnIds reject before SQL");
    }
}

var section = GridExportCriteria.FromRequest(new ExportRequest(Json("""{"GridId":1019,"ContextIds":{"entityTypeId":102,"entityId":"1"}}"""), "pdf", "allMatching", null, null), languages);
Check(section.GridId == 1019 && section.Query["ContextIds"]!["entityId"]!.GetValue<string>() == "1", "owner context remains in streaming query");
foreach (var invalid in new[] { """{"GridId":1031}""", """{"GridId":1010,"gridId":1010}""" })
{
    try { GridExportCriteria.FromRequest(new ExportRequest(Json(invalid), "csv", "allMatching", null, null), languages); throw new InvalidOperationException("Invalid export accepted"); }
    catch (ptsOffice.Api.Infrastructure.Http.ApiProblem) { Check(true, "invalid or restricted GridId rejected"); }
}
source.Error = new OperationCanceledException();
try
{
    await exporter.Generate(criterion, 12, default);
    throw new Exception("Cancellation was swallowed");
}
catch (OperationCanceledException)
{
    Check(true, "row-source cancellation propagates to the caller");
}
// Optional real writer/Chromium integration. These isolated rows do not certify
// authenticated SQL selection, owner isolation, or HTTP response behavior.
if (Environment.GetEnvironmentVariable("PTS_TEST_PDF_EXECUTABLE") is { Length: > 0 } executable)
{
    var output = Environment.GetEnvironmentVariable("PTS_TEST_OUTPUT")
        ?? throw new InvalidOperationException("PTS_TEST_OUTPUT is required for native writer evidence.");
    Directory.CreateDirectory(output);
    var nativeConfig = new ConfigurationBuilder().AddInMemoryCollection(
        new Dictionary<string, string?> { ["Export:PdfExecutablePath"] = executable }).Build();
    var nativeExporter = new GridExportService(new FakeRowSource(), languages, options, nativeConfig);
    foreach (var format in new[] { "csv", "xlsx", "pdf" })
    {
        await using var file = (await nativeExporter.Generate(criterion with { Format = format }, 57, default)).Content;
        await using var saved = File.Create(Path.Combine(output, "writer-fixture." + format));
        await file.CopyToAsync(saved);
        Check(saved.Length > 0, "real " + format + " writer produced a nonempty isolated fixture file");
    }
}
Console.WriteLine($"P14: {count} SQL-free checks passed (only when executed using .NET SDK).");

internal sealed class FakeRowSource : IGridExportRowSource
{
    public int GridId { get; private set; }
    public int UserId { get; private set; }
    public int Limit { get; private set; }
    public string? LastHeader { get; private set; }
    public int RowsEnumerated { get; set; }
    public Exception? Error { get; set; }

    public async Task ReadAsync(GridExportCriteria request, int userId, int limit,
        Func<int, string, string?> preferredHeader,
        Func<IReadOnlyList<ExportColumn>, IAsyncEnumerable<object[]>, Task> consume,
        CancellationToken cancellationToken)
    {
        if (Error is { } problem) throw problem;
        GridId = request.GridId; UserId = userId; Limit = limit;
        LastHeader = preferredHeader(501, "Name");
        var columns = new[]
        {
            new ExportColumn(501, LastHeader ?? "Name fallback", "text"),
            new ExportColumn(502, preferredHeader(502, "Amount") ?? "Amount", "decimal")
        };
        await consume(columns, ReadRows());
    }

    private async IAsyncEnumerable<object[]> ReadRows()
    {
        RowsEnumerated++;
        yield return ["=SUM(1,2)", 4.25m];
        await Task.Yield();
        yield return ["A, B", DBNull.Value];
        yield return ["नमस्ते – SmartOffice", 12.5m];
    }
}
