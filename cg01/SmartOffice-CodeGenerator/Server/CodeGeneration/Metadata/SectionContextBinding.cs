using System.Text.Json;
using System.Text.RegularExpressions;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

public sealed record SectionContextBinding(string Name, string ValueSource, string ValueType)
{
    public static SectionContextBinding[] Read(JsonElement settings)
    {
        if (settings.ValueKind != JsonValueKind.Object || !settings.TryGetProperty("ContextBindings", out var rows)) return [];
        if (rows.ValueKind != JsonValueKind.Array || rows.GetArrayLength() > 16) throw Invalid();
        var names = new HashSet<string>(StringComparer.Ordinal);
        var result = new List<SectionContextBinding>();
        foreach (var row in rows.EnumerateArray())
        {
            string? Text(string key) => row.ValueKind == JsonValueKind.Object && row.TryGetProperty(key, out var p) && p.ValueKind == JsonValueKind.String ? p.GetString() : null;
            var name = Text("Name"); var source = Text("ValueSource"); var type = Text("ValueType");
            if (name is null || !Regex.IsMatch(name, @"\A[A-Za-z_][A-Za-z0-9_]{0,127}\z", RegexOptions.CultureInvariant) || name is "__proto__" or "prototype" or "constructor" || !names.Add(name) ||
                source is not ("ParentKey" or "ResolvedOwnerTypeId") || type is not ("Int32" or "String") || (source == "ResolvedOwnerTypeId" && type != "Int32")) throw Invalid();
            result.Add(new(name,source,type));
        }
        return result.ToArray();
    }
    public static string Render(IEnumerable<SectionContextBinding> bindings) => "{ " + string.Join(", ",bindings.Select(binding =>
        JsonSerializer.Serialize(binding.Name) + ":" + ((binding.ValueSource,binding.ValueType) switch {
            ("ParentKey","Int32") => "parentId",
            ("ParentKey","String") => "String(parentId)",
            ("ResolvedOwnerTypeId","Int32") => "typeId",
            _ => throw Invalid()
        }))) + " }";
    private static InvalidOperationException Invalid() => new("CG_REBUILD_SECTION_GRID: Invalid or duplicate context binding.");
}
