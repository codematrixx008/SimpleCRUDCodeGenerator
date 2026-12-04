using System.Text.Json;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Extend application messages without replacing existing translations or authored text.</summary>
internal static class GeneratedOperationMessages
{
    internal const string PartialDeleteKey = "PartialDeleteUnconfirmed";

    internal static string Extend(string current, string? ancestor, string language)
    {
        var message = language switch {
            "en" => "{{done}} deleted; {{remaining}} unconfirmed. {{message}}",
            "hi" => "{{done}} हटाए गए; {{remaining}} की पुष्टि नहीं हुई। {{message}}",
            _ => throw Changed()
        };
        try
        {
            using var document = JsonDocument.Parse(current);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object || root.EnumerateObject().Count(p => p.Name == PartialDeleteKey) > 1)
                throw Changed();
            if (root.TryGetProperty(PartialDeleteKey, out var value))
                return value.ValueKind == JsonValueKind.String && value.GetString() == message ? current : throw Changed();
            if (ancestor is not null)
            {
                using var original = JsonDocument.Parse(ancestor);
                if (original.RootElement.TryGetProperty(PartialDeleteKey, out _)) throw Changed();
            }
            var newline = current.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";
            var end = current.LastIndexOf('}');
            var prefix = current[..end].TrimEnd();
            return prefix + (root.EnumerateObject().Any() ? "," : "") + newline + "  " +
                JsonSerializer.Serialize(PartialDeleteKey) + ": " + JsonSerializer.Serialize(message) + newline + "}" + current[(end + 1)..];
        }
        catch (JsonException) { throw Changed(); }
    }

    private static WorkspaceException Changed() => new("INTEGRATION_MESSAGE_EDITED",
        "Preserve and review authored or invalid partial-delete translations before generation.", 409);
}
