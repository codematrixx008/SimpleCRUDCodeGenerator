using System.Text.Json;
using System.Text.Json.Nodes;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;

namespace ptsOffice.Api.Modules.Grids;

/// <summary>
/// GridId query/chooser/distinct and grid-protocol export orchestration.
/// Owner, management, and viewer authorization must run in the HTTP boundary
/// BEFORE calling this service; the Data port retains registered-SP dispatch,
/// operation allowlists, request size checks and SQL-level validation.
/// </summary>
public sealed class GridQueryService(IGridRepository queries, UiLanguageCatalog catalog) : IGridQueryService
{
    public async Task<object> QueryAsync(JsonElement request, int? userId, CancellationToken ct)
    {
        var result = await queries.Query(request, ct, userId);
        // Preserve exact original response: no ExportCapabilities property when
        // Schema is absent or the requested GridId has no export-capability entry.
        if (!result.TryGetProperty("Schema", out _) ||
            !GridExportCatalog.TryGet(GridQueryInput.RequiredId(request, "GridId"), out var capability))
            return result;

        var envelope = JsonNode.Parse(result.GetRawText())!.AsObject();
        envelope["ExportCapabilities"] = new JsonObject
        {
            ["DateRangeLabel"] = capability.DateField?.Label,
            ["Formats"] = JsonSerializer.SerializeToNode(capability.Formats),
            ["AllowSelected"] = capability.AllowSelected,
            ["AllowAllMatching"] = capability.AllowAllMatching
        };
        return envelope;
    }

    public Task<JsonElement> ChooserAsync(int gridId, int? userId, CancellationToken ct) =>
        queries.Chooser(gridId, ct, userId);

    public Task<JsonElement> DistinctAsync(JsonElement request, int? userId, CancellationToken ct) =>
        queries.Distinct(request, ct, userId);

    public Task<JsonElement> ExportAsync(JsonElement input, int gridId, int? userId, CancellationToken ct)
    {
        // This is the original CSV header translation of GridController.Export.
        // Never normalize GridId wire property casing or overwrite SQL metadata.
        var language = GridQueryInput.Property(input, "HeaderLanguage");
        var request = JsonNode.Parse(input.GetRawText())!.AsObject();
        foreach (var key in request.Select(item => item.Key)
                     .Where(key => key.Equals("LocalizedHeaders", StringComparison.OrdinalIgnoreCase)).ToArray())
            request.Remove(key);
        if (language.ValueKind is not (JsonValueKind.Undefined or JsonValueKind.Null))
        {
            var code = language.ValueKind == JsonValueKind.String ? catalog.Match(language.GetString()) : null;
            if (code is null)
                throw new ApiProblem(400, "Unsupported CSV header language");
            request["LocalizedHeaders"] = JsonSerializer.SerializeToNode(catalog.GridHeaders(gridId, code));
            request["UseDisplayHeaders"] = true;
        }
        else
        {
            foreach (var key in request.Select(item => item.Key)
                         .Where(key => key.Equals("UseDisplayHeaders", StringComparison.OrdinalIgnoreCase)).ToArray())
                request.Remove(key);
        }

        return queries.Export(JsonSerializer.SerializeToElement(request), ct, userId);
    }
}
