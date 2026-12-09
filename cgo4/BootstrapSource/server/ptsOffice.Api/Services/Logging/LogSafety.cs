using ptsOffice.Api.Infrastructure.Database;
using System.Text.Json;
using System.Runtime.CompilerServices;
using System.Data;
using ptsOffice.Api.Shared.Application;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace ptsOffice.Api.Services.Logging;

public static partial class LogSafety
{
    [GeneratedRegex(@"password|passwd|pwd|secret|token|authorization|cookie|connection[_-]?string|api[_-]?key|email|phone|fullname|address|body|content|salary|otp", RegexOptions.IgnoreCase)]
    private static partial Regex SensitiveKey();
    [GeneratedRegex("""(?i)\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|cookie|connection[_-]?string)"?\s*[=:]\s*(?:"(?:\\.|[^"\\])*(?:"|$)|'(?:''|[^'])*(?:'|$)|[^;\s,]+)""", RegexOptions.None, 250)]
    private static partial Regex SecretValue();
    [GeneratedRegex(@"(?im)\b(?:authorization|cookie|set-cookie|connection[_-]?string)\s*[:=]\s*[^\r\n]*", RegexOptions.None, 250)]
    private static partial Regex SensitiveHeader();
    [GeneratedRegex(@"(?i:bearer)\s+[^\s,;]+|(?<![A-Za-z0-9_\-])(?:eyJ|ew)[A-Za-z0-9_\-]*\.[A-Za-z0-9_\-]*\.[A-Za-z0-9_\-]*(?:\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+)?", RegexOptions.None, 250)]
    private static partial Regex Tokens();
    [GeneratedRegex(@"(?<![A-Za-z0-9._%+\-])[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}", RegexOptions.None, 250)]
    private static partial Regex Emails();
    [GeneratedRegex(@"(?i)\b(?:server|data source|initial catalog|database|user id|uid|integrated security|trusted_connection|attachdbfilename)\s*=\s*(?:""[^""]*""|'[^']*'|[^;\r\n]+)(?=;|$)", RegexOptions.None, 250)]
    private static partial Regex ConnectionFields();

    public static string Text(string? value, int limit = 4000)
    {
        string sanitized;
        try
        {
            sanitized = Emails().Replace(Tokens().Replace(SecretValue().Replace(
                ConnectionFields().Replace(SensitiveHeader().Replace(value ?? "", "[redacted]"), "[redacted]"), "[redacted]"), "[redacted]"), "[redacted]")
                .Replace('\0', ' ');
        }
        catch (RegexMatchTimeoutException)
        {
            sanitized = "[redacted: safety limit]";
        }
        return sanitized[..Math.Min(sanitized.Length, Math.Max(0, limit))];
    }

    private static readonly JsonSerializerOptions ContextOptions = new()
    {
        MaxDepth = 8,
        Converters = { new ExcludedContextConverterFactory() }
    };

    private const string Omitted = "{\"contextOmitted\":\"serialization unavailable\"}";
    private static string Bound(object value, int limit)
    {
        var result = JsonSerializer.Serialize(value);
        return result.Length <= limit ? result : "{\"contextOmitted\":\"size limit\"}";
    }

    private static void Add(Dictionary<string, object?> target, string key, object? value)
    {
        var clean = Text(key, 128);
        if (string.IsNullOrWhiteSpace(clean)) clean = "Param";
        var name = clean;
        for (var suffix = 2; target.ContainsKey(name); suffix++) name = $"{clean}_{suffix}";
        target.Add(name, SensitiveKey().IsMatch(key) || SensitiveKey().IsMatch(clean) ? "[redacted]" : value);
    }

    private static object? Sanitize(JsonElement element, int depth = 0)
    {
        if (depth > 6) return "[depth limit]";
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                var result = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
                foreach (var item in element.EnumerateObject().Take(40))
                    Add(result, item.Name, SensitiveKey().IsMatch(item.Name) ? "[redacted]" : Sanitize(item.Value, depth + 1));
                return result;
            case JsonValueKind.Array:
                return element.EnumerateArray().Take(40).Select(item => Sanitize(item, depth + 1)).ToArray();
            case JsonValueKind.String: return Text(element.GetString(), 1024);
            case JsonValueKind.Number: return element.Clone();
            case JsonValueKind.True: return true;
            case JsonValueKind.False: return false;
            default: return null;
        }
    }

    private static JsonElement Element(object? value) => JsonSerializer.SerializeToElement(value, ContextOptions);

    // Explicitly selected values only. Boxed (string, T) tuples supply names; other values
    // receive positional names. Never infer caller argument names or reflect over a method's arguments.
    public static string? Parameters(object?[]? context, int limit)
    {
        context ??= new object?[] { null };
        if (context.Length == 0) return null;
        try
        {
            var result = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
            var position = 0;
            foreach (var value in context.Take(40))
            {
                if (result.Count >= 40) break;
                if (value is ITuple tuple && tuple.Length == 2 && tuple[0] is string key)
                {
                    Add(result, key, SensitiveKey().IsMatch(key) ? "[redacted]" : Sanitize(Element(tuple[1]), 1));
                    continue;
                }
                var element = Element(value);
                if (element.ValueKind == JsonValueKind.Object)
                {
                    foreach (var item in element.EnumerateObject())
                    {
                        if (result.Count >= 40) break;
                        Add(result, item.Name, SensitiveKey().IsMatch(item.Name) ? "[redacted]" : Sanitize(item.Value, 1));
                    }
                }
                else Add(result, $"Param{++position}", Sanitize(element, 1));
            }
            return Bound(result, limit);
        }
        catch { return Omitted; }
    }

    public static string? Context(object? value, int limit)
    {
        if (value is null) return null;
        try { return Bound(Sanitize(Element(value))!, limit); }
        catch { return Omitted; }
    }

    public static string? DisplayContext(string? value, int limit)
    {
        if (value is null) return null;
        try
        {
            using var json = JsonDocument.Parse(value);
            return Bound(Sanitize(json.RootElement)!, limit);
        }
        catch (JsonException) { return Text(value, limit); }
        catch { return Omitted; }
    }

    private sealed class ExcludedContextConverterFactory : JsonConverterFactory
    {
        public override bool CanConvert(Type typeToConvert) =>
            typeof(IDbConnection).IsAssignableFrom(typeToConvert) || typeof(IDbTransaction).IsAssignableFrom(typeToConvert) ||
            typeof(IDbCommand).IsAssignableFrom(typeToConvert) || typeof(IDataReader).IsAssignableFrom(typeToConvert) ||
            typeof(DbExecutor).IsAssignableFrom(typeToConvert) ||
            typeof(DbExecutionScope).IsAssignableFrom(typeToConvert) ||
            typeof(Stream).IsAssignableFrom(typeToConvert) || typeToConvert == typeof(CancellationToken) ||
            typeof(HttpContext).IsAssignableFrom(typeToConvert) || typeof(HttpRequest).IsAssignableFrom(typeToConvert) ||
            typeof(HttpResponse).IsAssignableFrom(typeToConvert);

        public override JsonConverter CreateConverter(Type typeToConvert, JsonSerializerOptions options) =>
            (JsonConverter)Activator.CreateInstance(typeof(ExcludedContextConverter<>).MakeGenericType(typeToConvert), nonPublic: true)!;
    }

    private sealed class ExcludedContextConverter<T> : JsonConverter<T>
    {
        public override T Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) => throw new NotSupportedException();
        public override void Write(Utf8JsonWriter writer, T value, JsonSerializerOptions options) => writer.WriteStringValue("[excluded]");
    }
}
