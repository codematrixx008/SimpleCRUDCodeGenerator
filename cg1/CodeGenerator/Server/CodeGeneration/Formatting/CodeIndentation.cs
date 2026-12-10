using System.Text.Json;

namespace CodeGenerator.Api.CodeGeneration.Formatting;

internal static class CodeIndentation
{
    // Rebase a complete multiline token, not just its first line. Call only for
    // generated structural fragments, never arbitrary literal source text.
    internal static string Rebase(string source, int indent)
    {
        var lines = source.Replace("\r\n", "\n").TrimEnd('\n').Split('\n');
        var common = lines.Where(line => !string.IsNullOrWhiteSpace(line))
            .Select(line => line.TakeWhile(ch => ch == ' ').Count()).DefaultIfEmpty(0).Min();
        return string.Join("\n", lines.Select(line => string.IsNullOrWhiteSpace(line)
            ? "" : new string(' ', indent) + line[common..]));
    }

    internal static string SchemaObject(object value, int indent = 2) =>
        Rebase(JsonSerializer.Serialize(value, new JsonSerializerOptions { WriteIndented = true }), indent);
}
