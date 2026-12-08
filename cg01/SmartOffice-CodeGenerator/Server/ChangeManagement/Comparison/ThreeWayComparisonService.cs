namespace CodeGenerator.Api.Output.Diff;

public sealed record ThreeWayResult(string Status, string? MergedText = null);

/// <summary>Conservative line merge: ambiguous boundaries and bounded-diff overflow require manual review.</summary>
public sealed class ThreeWayComparisonService
{
    private sealed record Edit(int Start, int End, string[] Lines);

    public ThreeWayResult Compare(string? ancestor, string? current, string generated)
    {
        // Encoding/newline convention belongs to the byte layer, not semantic line comparison.
        ancestor = ancestor?.Replace("\r\n", "\n");
        current = current?.Replace("\r\n", "\n");
        generated = generated.Replace("\r\n", "\n");
        if (current == generated) return new("Unchanged");
        if (ancestor is null) return new(current is null ? "Create" : "Untracked");
        if (current is null) return new("DeletedExternally");
        if (current == ancestor) return new("Update");
        if (generated == ancestor) return new("PreserveDeveloperChange");
        var baseline = Lines(ancestor);
        var developer = Edits(baseline, Lines(current));
        var newer = Edits(baseline, Lines(generated));
        if (developer is null || newer is null) return new("Conflict");
        var edits = new List<Edit>(developer);
        foreach (var edit in newer)
        {
            if (developer.Any(d => d.Start == edit.Start && d.End == edit.End && d.Lines.SequenceEqual(edit.Lines))) continue;
            if (developer.Any(d => Overlaps(d, edit))) return new("Conflict");
            edits.Add(edit);
        }
        var result = new List<string>();
        var position = 0;
        foreach (var edit in edits.OrderBy(e => e.Start).ThenBy(e => e.End))
        {
            result.AddRange(baseline[position..edit.Start]);
            result.AddRange(edit.Lines);
            position = edit.End;
        }
        result.AddRange(baseline[position..]);
        return new("Merge", string.Join('\n', result));
    }

    private static string[] Lines(string text) => text.Replace("\r\n", "\n").Split('\n');
    private static bool Overlaps(Edit a, Edit b) =>
        a.Start == a.End || b.Start == b.End
            ? a.Start <= b.End && b.Start <= a.End
            : a.Start < b.End && b.Start < a.End;

    private static List<Edit>? Edits(string[] source, string[] target)
    {
        if ((long)(source.Length + 1) * (target.Length + 1) > 4_000_000) return null;
        var lengths = new int[source.Length + 1, target.Length + 1];
        for (var i = source.Length - 1; i >= 0; i--)
            for (var j = target.Length - 1; j >= 0; j--)
                lengths[i, j] = source[i] == target[j] ? 1 + lengths[i + 1, j + 1] : Math.Max(lengths[i + 1, j], lengths[i, j + 1]);
        var edits = new List<Edit>();
        var x = 0;
        var y = 0;
        while (x < source.Length || y < target.Length)
        {
            if (x < source.Length && y < target.Length && source[x] == target[y]) { x++; y++; continue; }
            var start = x;
            var inserted = new List<string>();
            while (x < source.Length || y < target.Length)
            {
                if (x < source.Length && y < target.Length && source[x] == target[y]) break;
                if (y < target.Length && (x == source.Length || lengths[x, y + 1] >= lengths[x + 1, y])) inserted.Add(target[y++]);
                else x++;
            }
            edits.Add(new(start, x, inserted.ToArray()));
        }
        return edits;
    }
}
