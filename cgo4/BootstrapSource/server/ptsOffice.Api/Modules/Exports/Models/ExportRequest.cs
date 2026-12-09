using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Modules.Grids;

namespace ptsOffice.Api.Modules.Exports;

public sealed record ExportDateRange(DateOnly? FromDate, DateOnly? ToDate);

public sealed record ExportRequest(
    JsonElement GridQuery, string? Format, string? Scope, string?[]? SelectedRowIds, ExportDateRange? DateRange);

public sealed record GridExportCriteria(
    int GridId, JsonObject Query, string Format, string? HeaderLanguage,
    int? DateColumnId, DateTime? FromUtc, DateTime? UntilUtc)
{
    private static readonly string[] QueryFields =
        ["PageNumber", "PageSize", "IncludeSchema", "Filters", "Search", "Criteria", "Sort", "ContextIds", "TimeZone"];

    internal static GridExportCriteria FromRequest(ExportRequest input, UiLanguageCatalog languages)
    {
        if (input.GridQuery.ValueKind != JsonValueKind.Object ||
            input.GridQuery.EnumerateObject().GroupBy(p => p.Name, StringComparer.OrdinalIgnoreCase).Any(group => group.Count() > 1))
            throw new ApiProblem(400, "Invalid or duplicate GridQuery properties.");
        var gridId = GridQueryInput.RequiredId(input.GridQuery, "GridId");
        if (!input.GridQuery.TryGetProperty("GridId", out var rawGridId) ||
            rawGridId.GetRawText() != gridId.ToString(CultureInfo.InvariantCulture))
            throw new ApiProblem(400, "Invalid GridId envelope.");
        if (!GridExportCatalog.TryGet(gridId, out var capability))
            throw new ApiProblem(404, "GridId is not registered for export.", code: "EXPORT_GRID_UNAVAILABLE");
        if (input.Format is null || !capability.Formats.Contains(input.Format, StringComparer.Ordinal))
            throw new ApiProblem(400, "Choose CSV, XLSX or PDF.", code: "EXPORT_FORMAT_INVALID");

        var dateField = capability.DateField;

        if (GridQueryInput.Property(input.GridQuery, "ScopeMode").ValueKind is not (JsonValueKind.Undefined or JsonValueKind.Null))
            throw new ApiProblem(400, "Unsupported GridId scope mode.");

        var query = new JsonObject { ["GridId"] = gridId };
        foreach (var name in QueryFields)
        {
            var value = GridQueryInput.Property(input.GridQuery, name);
            if (value.ValueKind != JsonValueKind.Undefined)
                query[name] = JsonNode.Parse(value.GetRawText());
        }

        // Preserve the legacy direct-client projection contract. SQL still resolves
        // every requested ID against the same registered grid metadata and owner scope.
        var columns = GridQueryInput.Property(input.GridQuery, "ColumnIds");
        if (columns.ValueKind is not (JsonValueKind.Undefined or JsonValueKind.Null))
        {
            if (columns.ValueKind != JsonValueKind.Array || columns.GetArrayLength() is < 1 or > 200)
                throw new ApiProblem(400, "Choose a nonempty bounded list of ColumnIds.");
            var seen = new HashSet<int>();
            foreach (var column in columns.EnumerateArray())
            {
                if (column.ValueKind != JsonValueKind.Number || !column.TryGetInt32(out var id) ||
                    id <= 0 || !seen.Add(id))
                    throw new ApiProblem(400, "ColumnIds must contain distinct positive integer IDs.");
            }
            query["ColumnIds"] = JsonNode.Parse(columns.GetRawText());
        }

        switch (input.Scope)
        {
            case "allMatching" when capability.AllowAllMatching && input.SelectedRowIds is null:
                break;
            case "selected" when capability.AllowSelected && input.SelectedRowIds is { Length: > 0 } selected &&
                selected.All(IsRecordKey):
                query["SelectedRowIds"] = JsonSerializer.SerializeToNode(selected.Distinct(StringComparer.Ordinal));
                break;
            default:
                throw new ApiProblem(400, "Choose All matching, or select at least one valid record to export.",
                    code: "EXPORT_SCOPE_INVALID");
        }

        var language = GridQueryInput.Property(input.GridQuery, "HeaderLanguage");
        string? headerLanguage = null;
        if (language.ValueKind is not (JsonValueKind.Null or JsonValueKind.Undefined))
        {
            headerLanguage = language.ValueKind == JsonValueKind.String ? languages.Match(language.GetString()) : null;
            if (headerLanguage is null)
                throw new ApiProblem(400, "Unsupported export header language.", code: "EXPORT_LANGUAGE_INVALID");
        }

        var timeZone = GridQueryInput.Property(input.GridQuery, "TimeZone");
        var zoneId = timeZone.ValueKind == JsonValueKind.String ? timeZone.GetString() : null;
        if (timeZone.ValueKind is not (JsonValueKind.String or JsonValueKind.Null or JsonValueKind.Undefined))
            throw new ApiProblem(400, "Invalid export timezone.", code: "EXPORT_DATE_INVALID");
        zoneId ??= "UTC";

        DateTime? fromUtc = null;
        DateTime? untilUtc = null;
        if (input.DateRange is { } dates)
        {
            if (dateField is null)
                throw new ApiProblem(400, "This GridId does not support an export date range.", code: "EXPORT_DATE_UNAVAILABLE");
            if (dates.FromDate is not DateOnly from || dates.ToDate is not DateOnly to || from > to ||
                from == DateOnly.MinValue || to == DateOnly.MaxValue)
                throw new ApiProblem(400, "Enter valid From and To dates in order.", code: "EXPORT_DATE_INVALID");
            try
            {
                var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);
                fromUtc = AtStartOfDay(from, zone);
                untilUtc = AtStartOfDay(to.AddDays(1), zone);
            }
            catch (Exception ex) when (ex is TimeZoneNotFoundException or InvalidTimeZoneException or ArgumentException)
            {
                throw new ApiProblem(400, "The export dates or timezone are invalid.", code: "EXPORT_DATE_INVALID");
            }
        }

        return new(gridId, query, input.Format, headerLanguage, dateField?.ColumnId, fromUtc, untilUtc);
    }

    private static bool IsRecordKey(string? value) =>
        int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out var key) &&
        key > 0 && value == key.ToString(CultureInfo.InvariantCulture);

    private static DateTime AtStartOfDay(DateOnly day, TimeZoneInfo zone)
    {
        var local = day.ToDateTime(TimeOnly.MinValue);
        while (zone.IsInvalidTime(local))
            local = local.AddMinutes(1);
        return zone.IsAmbiguousTime(local)
            ? new DateTimeOffset(local, zone.GetAmbiguousTimeOffsets(local).Max()).UtcDateTime
            : TimeZoneInfo.ConvertTimeToUtc(local, zone);
    }
}
