using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Only use AR03 auto-placement when it represents the saved geometry exactly.
// No sorting: the committed control order is also the keyboard/focus order.
internal static class GroupedFormLayout
{
    internal static int Span(FormGeometry geometry, int width) => geometry.ColSpan * 12 / width;

    internal static bool CanFlow(IEnumerable<FormGeometry> geometry, int width)
    {
        if (width <= 0) return false;
        var row = 1;
        var column = 1;
        foreach (var g in geometry)
        {
            if (g.RowSpan != 1 || g.Row != row || g.Column != column || g.ColSpan < 1 ||
                g.ColSpan > width - column + 1 || g.ColSpan * 12 % width != 0) return false;
            column += g.ColSpan;
            if (column == width + 1) { row++; column = 1; }
        }
        return true;
    }

    // Called only after CanFlow: normalized width is an exact integer twelfth.
    // AR03 uses xl (viewport >=1200px) for outer partial-width sections and
    // span=12 for full width. The inner groups keep their container policy.
    internal static string OuterColumn(FormGeometry geometry, int width)
    {
        var span = Span(geometry, width);
        return span == 12 ? "<BsPageColumn span={12}>" : $"<BsPageColumn xl={{{span}}}>";
    }

    // Consecutive full-width rows form one column; paired rows remain row-major.
    // Do not merge adjacent half-width groups across rows (would change focus order).
    internal static IEnumerable<FormControlPlacement[]> Groups(FormControlPlacement[] controls, int width)
    {
        var index = 0;
        while (index < controls.Length)
        {
            var start = index++;
            if (controls[start].Geometry.ColSpan == width)
                while (index < controls.Length && controls[index].Geometry.ColSpan == width) index++;
            yield return controls[start..index];
        }
    }
}
