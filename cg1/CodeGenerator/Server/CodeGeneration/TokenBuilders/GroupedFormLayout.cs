using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// FLP-V1: geometry is evidence of an intended component hierarchy, not CSS instructions.
// See docs/FRAMEWORK_LAYOUT_GENERATION_CONTRACT.md. No pixel/track positioning output.
internal static class GroupedFormLayout
{
    internal sealed record Column<T>(int Span, T[] Items, Row<T>[] Rows);
    internal sealed record Row<T>(Column<T>[] Columns);
    private sealed record Item<T>(T Value, int Id, FormGeometry Geometry);
    private sealed class LayoutPatternException(string message) : InvalidOperationException(message) { }

    internal static Row<T>[] Plan<T>(IEnumerable<T> values, int width, Func<T, FormGeometry> geometry,
        Func<T, int> id, string context, bool combineVerticalControls = false)
    {
        var items = values.Select(v => new Item<T>(v, id(v), geometry(v))).ToArray();
        LayoutPatternException Invalid(string reason, IEnumerable<Item<T>> affected) => new(
            $"CG_REBUILD_FORM_LAYOUT: {context}: {reason}; layout IDs {string.Join(", ", affected.Select(x => x.Id))}. " +
            "Review the saved layout in Designer; no custom CSS fallback is allowed.");
        if (width <= 0 || items.Any(x => x.Geometry.Row < 1 || x.Geometry.Column < 1 ||
            x.Geometry.RowSpan < 1 || x.Geometry.ColSpan < 1 || x.Geometry.Column + x.Geometry.ColSpan - 1 > width))
            throw Invalid("invalid geometry", items);
        for (var i = 0; i < items.Length; i++)
        for (var j = i + 1; j < items.Length; j++)
        {
            var a = items[i].Geometry; var b = items[j].Geometry;
            if (a.Row < b.Row + b.RowSpan && b.Row < a.Row + a.RowSpan &&
                a.Column < b.Column + b.ColSpan && b.Column < a.Column + a.ColSpan)
                throw Invalid("overlapping placements", new[] { items[i], items[j] });
        }
        int Span(int count, int parentWidth, Item<T>[] affected)
        {
            if (count < 1 || count > parentWidth || count * 12 % parentWidth != 0)
                throw Invalid("width cannot be represented by an existing 12-column framework prop", affected);
            return count * 12 / parentWidth;
        }
        Row<T>[] Build(Item<T>[] members, int left, int parentWidth)
        {
            if (members.Length == 0) return Array.Empty<Row<T>>();
            try { return BuildRows(members, left, parentWidth); }
            catch (LayoutPatternException)
            {
                // Some older metadata describes independent vertical stacks using
                // row numbers rather than tall spanning sections. Infer the shared
                // columns across the region, if their starts and widths are valid.
                return new[] { BuildLanes(members, left, parentWidth) };
            }
        }
        Row<T>[] BuildRows(Item<T>[] members, int left, int parentWidth)
        {
            var result = new List<Row<T>>();
            var sorted = members.OrderBy(x => x.Geometry.Row).ThenBy(x => x.Geometry.Column).ThenBy(x => x.Id).ToArray();
            for (var i = 0; i < sorted.Length;)
            {
                var start = i++;
                var endRow = sorted[start].Geometry.Row + sorted[start].Geometry.RowSpan;
                // RowSpan identifies vertical overlap/group membership, never rendered height.
                while (i < sorted.Length && sorted[i].Geometry.Row < endRow)
                {
                    endRow = Math.Max(endRow, sorted[i].Geometry.Row + sorted[i].Geometry.RowSpan);
                    i++;
                }
                var row = BuildLanes(sorted[start..i], left, parentWidth);
                // Consecutive equal-width single-column controls share a stack.
                if (combineVerticalControls && row.Columns.Length == 1 && row.Columns[0].Rows.Length == 0 &&
                    result.Count > 0 && result[^1].Columns.Length == 1 && result[^1].Columns[0].Span == row.Columns[0].Span && result[^1].Columns[0].Rows.Length == 0)
                {
                    var previous = result[^1].Columns[0];
                    result[^1] = new Row<T>(new[] { previous with { Items = previous.Items.Concat(row.Columns[0].Items).ToArray() } });
                }
                else result.Add(row);
            }
            return result.ToArray();
        }
        Row<T> BuildLanes(Item<T>[] band, int left, int parentWidth)
        {
            var top = band.Min(x => x.Geometry.Row);
            var horizontal = band.OrderBy(x => x.Geometry.Column).ThenBy(x => x.Geometry.Row).ThenBy(x => x.Id).ToArray();
            var columns = new List<Column<T>>();
            var next = left;
            for (var k = 0; k < horizontal.Length;)
            {
                var first = k++;
                var laneLeft = horizontal[first].Geometry.Column;
                var right = laneLeft + horizontal[first].Geometry.ColSpan;
                // Connected horizontal intervals form a vertical lane; touching edges are separate lanes.
                while (k < horizontal.Length && horizontal[k].Geometry.Column < right)
                {
                    right = Math.Max(right, horizontal[k].Geometry.Column + horizontal[k].Geometry.ColSpan);
                    k++;
                }
                var lane = horizontal[first..k];
                if (laneLeft != next)
                    throw Invalid("leading or interior horizontal gap has no approved framework pattern", lane);
                if (lane.Min(x => x.Geometry.Row) != top)
                    throw Invalid("staggered lane start has no approved framework pattern", lane);
                var laneWidth = right - laneLeft;
                var span = Span(laneWidth, parentWidth, lane);
                if (lane.Length == 1)
                    columns.Add(new(span, new[] { lane[0].Value }, Array.Empty<Row<T>>()));
                else
                {
                    // No recursion without a strictly smaller set. Fail explicitly for
                    // interlocking rectangles rather than emitting distorted layout.
                    if (lane.Length == band.Length)
                        throw Invalid("interlocking placements cannot form independent rows or columns", lane);
                    columns.Add(new(span, Array.Empty<T>(), Build(lane, laneLeft, laneWidth)));
                }
                next = right;
            }
            return new Row<T>(columns.ToArray());
        }
        return Build(items, 1, width);
    }
}
