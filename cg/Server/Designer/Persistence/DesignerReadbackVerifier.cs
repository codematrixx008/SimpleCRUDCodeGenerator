using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Repositories;

/// <summary>Verifies relational readback before the Final Save transaction commits.</summary>
internal static class DesignerReadbackVerifier
{
    private static void Equal<T>(IEnumerable<T> expected, IEnumerable<T> actual, string label)
        where T : notnull
    {
        var expectedRows = expected.ToArray();
        var actualRows = actual.ToArray();
        if (expectedRows.Length != actualRows.Length || !expectedRows.ToHashSet().SetEquals(actualRows))
            throw new MetadataValidationException($"The saved {label} differs from the requested metadata.");
    }

    public static void Verify(DesignerDocument expected, DesignerDocument actual)
    {
        Equal(expected.AppPages, actual.AppPages, "pages");
        Equal(expected.AppTabs.Tabs, actual.AppTabs.Tabs, "parent tabs");
        Equal(expected.AppTabs.ChildTabs, actual.AppTabs.ChildTabs, "child tabs");
        Equal(expected.AppSections, actual.AppSections, "sections");
        Equal(expected.AppLayoutMappings, actual.AppLayoutMappings, "layout mappings");
        Equal(expected.AppLayoutProperties.Select(row => (row.LayoutID, row.Settings.GetRawText())),
            actual.AppLayoutProperties.Select(row => (row.LayoutID, row.Settings.GetRawText())), "layout properties");
        // The writer increments the revision only for changed grids; the rest of
        // the definition must exactly match the submitted snapshot.
        Equal(expected.AppGrids.Select(row => row with { SchemaVersion = 0 }),
            actual.AppGrids.Select(row => row with { SchemaVersion = 0 }), "grid definitions");
        Equal(expected.AppGridColumns, actual.AppGridColumns, "grid columns");
        Equal(expected.AppGridSources, actual.AppGridSources, "grid sources");
        Equal(expected.ToolbarActions, actual.ToolbarActions, "toolbar actions");
        if (!expected.AppColumns.DbColumns.ToHashSet().IsSubsetOf(actual.AppColumns.DbColumns))
            throw new MetadataValidationException("The saved column references differ from the requested metadata.");
    }
}
