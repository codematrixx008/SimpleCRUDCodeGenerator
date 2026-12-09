using System.Globalization;
using System.Text.Json;
using Dapper;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.RelatedRecords;

public sealed record RelatedListQuery
{
    public int Page { get; init; }
    public int PageSize { get; init; } = 25;
    public string? Search { get; init; }
    public string? Sort { get; init; }
    public string? Filters { get; init; }
    public int? EmployeeId { get; init; }
    public int? EntityTypeId { get; init; }
    public string? EntityId { get; init; }
}

public sealed record RelatedExportRequest
{
    public string? Format { get; init; }
    public string? Search { get; init; }
    public JsonElement Sort { get; init; }
    public JsonElement Filters { get; init; }
    public int? EmployeeId { get; init; }
    public int? EntityTypeId { get; init; }
    public string? EntityId { get; init; }
    public string[]? ColumnIds { get; init; }
    public int[]? SelectedIds { get; init; }

    internal RelatedListQuery ToQuery() => new()
    {
        Search = Search, EmployeeId = EmployeeId, EntityTypeId = EntityTypeId, EntityId = EntityId,
        Sort = Sort.ValueKind == JsonValueKind.Undefined ? null : Sort.GetRawText(),
        Filters = Filters.ValueKind == JsonValueKind.Undefined ? null : Filters.GetRawText(),
    };
}

// Normal Grid uses string column IDs. Only server-owned names become SQL identifiers.
internal sealed class RelatedFilterCompiler(IReadOnlyDictionary<string, JsonValueKind> columns, DynamicParameters parameters)
{
    private int parameterCount;

    internal string Column(string? name) =>
        name is not null && columns.ContainsKey(name) ? $"q.[{name}]" : throw new ApiProblem(400, "Unknown grid column");

    internal static string EscapeLike(string text) =>
        text.Replace("~", "~~").Replace("%", "~%").Replace("_", "~_").Replace("[", "~[");

    internal string TextValue(string name)
    {
        var column = Column(name);
        return columns[name] == JsonValueKind.True
            ? $"CASE WHEN {column} = 1 THEN N'true' WHEN {column} = 0 THEN N'false' ELSE N'' END"
            : $"COALESCE(CONVERT(nvarchar(4000), {column}), N'')";
    }

    internal string Filters(string? json)
    {
        var filters = Parse(json, "{}");
        if (filters.ValueKind == JsonValueKind.Null) return "1 = 1";
        if (filters.ValueKind != JsonValueKind.Object) throw InvalidFilter();
        var predicates = new List<string>();
        var byColumn = Property(filters, "columns");
        if (byColumn.ValueKind == JsonValueKind.Object)
            foreach (var filter in byColumn.EnumerateObject())
            {
                var column = TextValue(filter.Name);
                var selected = Property(filter.Value, "selectedValues");
                if (selected.ValueKind == JsonValueKind.Array && selected.GetArrayLength() > 0)
                {
                    if (selected.EnumerateArray().Any(value => value.ValueKind != JsonValueKind.String))
                        throw InvalidFilter();
                    predicates.Add($"({column}) COLLATE Latin1_General_100_BIN2 IN (SELECT value FROM OPENJSON({Param(selected.GetRawText())}))");
                }
                var rule = Property(filter.Value, "rule");
                if (rule.ValueKind == JsonValueKind.Object) predicates.Add(Rule(rule, filter.Name));
            }
        var advanced = Property(filters, "advanced");
        if (advanced.ValueKind == JsonValueKind.Object) predicates.Add(Group(advanced, 0));
        return predicates.Count == 0 ? "1 = 1" : string.Join(" AND ", predicates);
    }

    internal string Order(string? json, string key)
    {
        var sort = Parse(json, "[]");
        if (sort.ValueKind == JsonValueKind.Null) return $"{Column(key)} ASC";
        if (sort.ValueKind != JsonValueKind.Array) throw new ApiProblem(400, "Invalid sort");
        var ordering = new List<string>();
        var used = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in sort.EnumerateArray())
        {
            var name = Scalar(Property(item, "columnId"));
            var direction = Scalar(Property(item, "direction"));
            var column = Column(name);
            if (!used.Add(name) || direction is not ("asc" or "desc")) throw new ApiProblem(400, "Invalid sort");
            ordering.Add(column + (direction == "desc" ? " DESC" : " ASC"));
        }
        if (!used.Contains(key)) ordering.Add($"{Column(key)} ASC");
        return string.Join(", ", ordering);
    }

    private string Group(JsonElement node, int depth)
    {
        var rules = Property(node, "rules");
        var combinator = Scalar(Property(node, "combinator"));
        if (depth > 12 || rules.ValueKind != JsonValueKind.Array || combinator is not ("and" or "or") ||
            rules.GetArrayLength() > 150) throw InvalidFilter();
        if (rules.GetArrayLength() == 0) return "1 = 1";
        var parts = rules.EnumerateArray().Select(rule => Property(rule, "rules").ValueKind == JsonValueKind.Array
            ? Group(rule, depth + 1) : Rule(rule));
        return "(" + string.Join(combinator == "or" ? " OR " : " AND ", parts) + ")";
    }

    private string Rule(JsonElement rule, string? fallbackColumn = null)
    {
        var name = Scalar(Property(rule, "columnId"));
        if (name.Length == 0 && fallbackColumn is not null) name = fallbackColumn;
        var column = Column(name);
        var kind = columns[name];
        var op = Scalar(Property(rule, "operator"));
        if (op is "isEmpty" or "isNotEmpty")
        {
            var empty = kind == JsonValueKind.String ? $"({column} IS NULL OR {column} = N'')" : $"({column} IS NULL)";
            return op == "isEmpty" ? empty : $"(NOT {empty})";
        }
        if (op is "isTrue" or "isFalse")
        {
            if (kind != JsonValueKind.True) throw InvalidFilter();
            return $"({column} = {(op == "isTrue" ? 1 : 0)})";
        }
        var value = Scalar(Property(rule, "value"));
        if (op is "contains" or "notContains" or "startsWith" or "endsWith")
        {
            if (kind != JsonValueKind.String) throw InvalidFilter();
            var escaped = EscapeLike(value);
            var pattern = op switch { "startsWith" => escaped + "%", "endsWith" => "%" + escaped, _ => "%" + escaped + "%" };
            return $"({column} COLLATE Latin1_General_100_CI_AS_SC {(op == "notContains" ? "NOT LIKE" : "LIKE")} {Param(pattern)} ESCAPE '~')";
        }
        if (op is "between" or "notBetween")
        {
            if (kind != JsonValueKind.Number) throw InvalidFilter();
            var lower = Param(Number(value));
            var upper = Param(Number(Scalar(Property(rule, "value2"))));
            return $"({column} {(op == "between" ? "BETWEEN" : "NOT BETWEEN")} {lower} AND {upper})";
        }
        var comparison = op switch
        {
            "equals" => "=", "notEquals" => "<>", "gt" when kind == JsonValueKind.Number => ">",
            "gte" when kind == JsonValueKind.Number => ">=", "lt" when kind == JsonValueKind.Number => "<",
            "lte" when kind == JsonValueKind.Number => "<=", _ => throw InvalidFilter(),
        };
        object scalar = kind switch
        {
            JsonValueKind.Number => Number(value),
            JsonValueKind.True => value.ToLowerInvariant() switch { "true" or "1" => true, "false" or "0" => false, _ => throw InvalidFilter() },
            _ => value,
        };
        var expression = kind == JsonValueKind.String ? $"{column} COLLATE Latin1_General_100_CI_AS_SC" : column;
        return $"({expression} {comparison} {Param(scalar)})";
    }

    private string Param(object value)
    {
        if (++parameterCount > 1000) throw InvalidFilter();
        var name = "filter" + parameterCount;
        parameters.Add(name, value);
        return "@" + name;
    }

    private static int Number(string value) => int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var number)
        ? number : throw InvalidFilter();

    private static JsonElement Parse(string? text, string fallback)
    {
        try { using var document = JsonDocument.Parse(string.IsNullOrWhiteSpace(text) ? fallback : text); return document.RootElement.Clone(); }
        catch (JsonException) { throw new ApiProblem(400, "Invalid filter or sort JSON"); }
    }

    private static JsonElement Property(JsonElement node, string name)
    {
        if (node.ValueKind == JsonValueKind.Object)
            foreach (var property in node.EnumerateObject())
                if (property.Name.Equals(name, StringComparison.OrdinalIgnoreCase)) return property.Value;
        return default;
    }

    private static string Scalar(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.String => value.GetString()!,
        JsonValueKind.True or JsonValueKind.False or JsonValueKind.Number => value.GetRawText(),
        _ => "",
    };

    private static ApiProblem InvalidFilter() => new(400, "Invalid grid filter");
}
