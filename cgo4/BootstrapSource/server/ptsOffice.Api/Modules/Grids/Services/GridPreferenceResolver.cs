using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Grids;

// Only one ordered user preference: VisibleColumnIds determines visibility AND order.
internal sealed record GridColumnPreference(int[] VisibleColumnIds, Dictionary<string, int> Widths);
internal sealed record ResolvedGridPreference(GridColumnPreference Preference, string Source, bool Reconciled, string? OverrideVersion);

internal static class GridPreferenceResolver
{
    internal static GridColumnPreference Defaults(GridCatalog catalog) => new(
        catalog.Columns.Where(column => !column.IsHidden && column.ColumnId != catalog.Grid.RowIdColumnId)
            .OrderBy(column => column.ColumnOrder).ThenBy(column => column.ColumnId)
            .Select(column => column.ColumnId).ToArray(), new());

    internal static ResolvedGridPreference Resolve(GridCatalog catalog, StoredGridPreference? stored)
    {
        if (stored is null)
            return new(Defaults(catalog), "default", false, null);
        var allowed = catalog.Columns.Where(column => column.ColumnId != catalog.Grid.RowIdColumnId)
            .Select(column => column.ColumnId).ToHashSet();
        var seen = new HashSet<int>();
        var ids = stored.Preference.VisibleColumnIds.Where(id => allowed.Contains(id) && seen.Add(id)).ToArray();
        if (ids.Length == 0)
            return new(Defaults(catalog), "default", true, stored.OverrideVersion);
        var widths = stored.Preference.Widths.Where(pair => int.TryParse(pair.Key, out var id)
            && ids.Contains(id) && pair.Value is >= 40 and <= 2000).ToDictionary(pair => pair.Key, pair => pair.Value);
        return new(new(ids, widths), "user", ids.Length != stored.Preference.VisibleColumnIds.Length || widths.Count != stored.Preference.Widths.Count, stored.OverrideVersion);
    }

    internal static GridColumnPreference ParseWrite(GridCatalog catalog, JsonElement body)
    {
        if (body.ValueKind != JsonValueKind.Object)
            throw new ApiProblem(400, "Preference must be an object");
        foreach (var property in body.EnumerateObject())
            if (property.Name is not ("VisibleColumnIds" or "Widths"))
                throw new ApiProblem(400, "Unknown preference property: " + property.Name);
        var array = GridQueryInput.Property(body, "VisibleColumnIds");
        if (array.ValueKind != JsonValueKind.Array)
            throw new ApiProblem(400, "VisibleColumnIds array required");
        var ids = new List<int>();
        foreach (var item in array.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Number || !item.TryGetInt32(out var id) || id <= 0)
                throw new ApiProblem(400, "Numeric VisibleColumnIds required");
            ids.Add(id);
        }
        var allowed = catalog.Columns.Where(column => column.ColumnId != catalog.Grid.RowIdColumnId).Select(column => column.ColumnId).ToHashSet();
        if (ids.Count == 0 || ids.Distinct().Count() != ids.Count || ids.Any(id => !allowed.Contains(id)))
            throw new ApiProblem(400, "Unapproved, empty, or duplicate VisibleColumnIds");
        var widths = new Dictionary<string, int>();
        var rawWidths = GridQueryInput.Property(body, "Widths");
        if (rawWidths.ValueKind is not (JsonValueKind.Undefined or JsonValueKind.Null or JsonValueKind.Object))
            throw new ApiProblem(400, "Invalid Widths");
        if (rawWidths.ValueKind == JsonValueKind.Object)
            foreach (var width in rawWidths.EnumerateObject())
            {
                if (!int.TryParse(width.Name, out var id) || !ids.Contains(id) || id.ToString() != width.Name
                    || width.Value.ValueKind != JsonValueKind.Number || !width.Value.TryGetInt32(out var size) || size is < 40 or > 2000)
                    throw new ApiProblem(400, "Invalid column width");
                widths[width.Name] = size;
            }
        return new(ids.ToArray(), widths);
    }
}
