using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.DropdownOptions;

// Only sources whose legacy read policy was inspected are admitted here.
// Additional sources require a reviewed, static SQL branch and explicit policy.
public static class DropdownOptionsHttpRequestReader
{
    private static readonly Dictionary<string, (string? Parent, bool Required, bool StringValue)> Policies = new(StringComparer.Ordinal)
    {
        ["Department"] = (null, false, false), ["Country"] = (null, false, false),
        ["Skill"] = (null, false, false), ["State"] = ("countryId", false, false),
        ["StateByCountry"] = ("countryId", true, false), ["City"] = ("stateId", false, false),
        ["CityByState"] = ("stateId", true, false), ["Currency"] = (null, false, false),
        ["TimeZone"] = (null, false, false), ["PhoneOwner"] = (null, false, true),
        ["Role"] = (null, false, false), ["EmployeeManager"] = (null, false, false)
    };
    internal static JsonValueKind ExpectedValueKind(string source) => Policies[source].StringValue ? JsonValueKind.String : JsonValueKind.Number;
    private static ApiProblem Invalid() => new(400, "Invalid options request.", code: "INVALID_OPTIONS_REQUEST");
    private static Dictionary<string, JsonElement> Object(JsonElement node, params string[] allowed)
    {
        if (node.ValueKind != JsonValueKind.Object) throw Invalid();
        var result = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var p in node.EnumerateObject())
            if (!allowed.Contains(p.Name, StringComparer.Ordinal) || !result.TryAdd(p.Name, p.Value)) throw Invalid();
        return result;
    }
    private static string Text(Dictionary<string, JsonElement> obj, string key, int max)
    {
        if (!obj.TryGetValue(key, out var e) || e.ValueKind != JsonValueKind.String ||
            e.GetString() is not { } value || string.IsNullOrWhiteSpace(value) || value.Length > max || value.Any(char.IsControl)) throw Invalid();
        return value;
    }
    private static int Positive(JsonElement value) => value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var id) && id > 0 ? id : throw Invalid();
    public static OptionQuery[] Read(JsonElement body)
    {
        var root = Object(body, "sources");
        if (!root.TryGetValue("sources", out var sources) || sources.ValueKind != JsonValueKind.Array || sources.GetArrayLength() is < 1 or > 32) throw Invalid();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var result = new List<OptionQuery>();
        foreach (var raw in sources.EnumerateArray())
        {
            var o = Object(raw, "requestKey", "sourceKey", "mode", "filters", "searchText", "limit", "selectedValues");
            var requestKey = Text(o, "requestKey", 80);
            var source = Text(o, "sourceKey", 64);
            var mode = Text(o, "mode", 10);
            if (!seen.Add(requestKey) || !Policies.TryGetValue(source, out var policy) || mode is not ("list" or "search" or "resolve")) throw Invalid();
            int? parent = null;
            if (o.TryGetValue("filters", out var filters))
            {
                var f = Object(filters, policy.Parent is null ? [] : [policy.Parent]);
                if (policy.Parent is not null && f.TryGetValue(policy.Parent, out var p) && p.ValueKind != JsonValueKind.Null) parent = Positive(p);
            }
            if (policy.Required && parent is null) throw Invalid();
            var limit = mode == "list" ? 500 : 100;
            string? search = null;
            JsonElement[]? selected = null;
            if (mode == "search")
            {
                search = Text(o, "searchText", 128).Trim();
                if (search.Length < 2) throw Invalid();
                if (o.TryGetValue("limit", out var l)) { limit = Positive(l); if (limit > 100) throw Invalid(); }
            }
            else if (o.ContainsKey("searchText") || o.ContainsKey("limit")) throw Invalid();
            if (mode == "resolve")
            {
                if (!o.TryGetValue("selectedValues", out var ids) || ids.ValueKind != JsonValueKind.Array || ids.GetArrayLength() is < 1 or > 100) throw Invalid();
                selected = ids.EnumerateArray().Select(id => {
                    if (policy.StringValue) {
                        if (id.ValueKind != JsonValueKind.String || !int.TryParse(id.GetString(), System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var n) || n <= 0 || n.ToString(System.Globalization.CultureInfo.InvariantCulture) != id.GetString()) throw Invalid();
                    } else _ = Positive(id);
                    return id.Clone();
                }).ToArray();
            }
            else if (o.ContainsKey("selectedValues")) throw Invalid();
            result.Add(new(requestKey, source, mode, parent, search, limit, selected));
        }
        // Bound the total projected response, not just each individual branch.
        if (result.Sum(q => q.Limit) > 4000) throw Invalid();
        return result.ToArray();
    }
}
