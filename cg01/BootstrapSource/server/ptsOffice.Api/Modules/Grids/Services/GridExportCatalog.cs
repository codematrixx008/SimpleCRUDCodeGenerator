namespace ptsOffice.Api.Modules.Grids;

internal sealed record GridExportDateField(int ColumnId, string Label);

internal sealed record GridExportCapability(string FileStem, GridExportDateField? DateField = null)
{
    internal IReadOnlyList<string> Formats { get; init; } = Array.AsReadOnly(new[] { "csv", "xlsx", "pdf" });
    internal bool AllowSelected { get; init; } = true;
    internal bool AllowAllMatching { get; init; } = true;
}

/// <summary>Explicit server policy; adding a grid or toolbar action does not grant export access.</summary>
internal static class GridExportCatalog
{
    private static readonly IReadOnlyDictionary<int, GridExportCapability> Grids = new Dictionary<int, GridExportCapability>
    {
        [1003] = new("phone-numbers"),
        [1004] = new("addresses"),
        [1005] = new("employee-phone-numbers"),
        [1006] = new("owner-addresses"),
        [1007] = new("group-choices"),
        [1008] = new("app-choices"),
        [1009] = new("app-choice-groups"),
        [1010] = new("employees", new(83734, "Last updated")),
        [1011] = new("departments"),
        [1012] = new("skills"),
        [1013] = new("countries"),
        [1014] = new("states"),
        [1015] = new("cities"),
        [1019] = new("owner-documents"),
        [1020] = new("owner-notes")
    };

    internal static bool TryGet(int gridId, out GridExportCapability capability) =>
        Grids.TryGetValue(gridId, out capability!);
}
