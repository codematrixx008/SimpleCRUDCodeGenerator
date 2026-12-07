using System.Text.RegularExpressions;
using System.Text;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Replace selected physical DDL in its reviewed execution position, without reordering shared SQL.</summary>
public static class SqlFreshSetupAssembler
{
    /// <summary>Fresh test database only: preserve authoritative setup order, then install Designer extensions.</summary>
    public static string AppendDesignerExtensions(string setup)
    {
        var result = new StringBuilder(setup.TrimEnd()).Append("\n\nGO\n");
        foreach (var migration in new[] { "58", "59", "60" })
        {
            using var stream = typeof(SqlFreshSetupAssembler).Assembly.GetManifestResourceStream($"DesignerSql.{migration}.sql")
                ?? throw new GenerationException("SQL_SETUP_EXTENSION", $"Missing reviewed Designer migration {migration}.");
            using var reader = new StreamReader(stream);
            result.Append("\n-- Code Generator Designer migration ").Append(migration).Append('\n')
                .Append(reader.ReadToEnd().TrimEnd()).Append("\nGO\n");
        }
        return result.ToString();
    }

    public static string Assemble(string setup, IReadOnlyDictionary<string, string> generatedTables, BaselineSourceReader baseline)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        string Normalize(string text) => text.Replace("\r\n", "\n").Trim();
        string NormalizeDdl(string text) => Regex.Replace(Regex.Replace(text, @"(?m)^--[^\r\n]*", ""), @"\s+", "");
        // SQL2019 builder marks every reviewed source section. Preserve the original header and
        // all unselected content, including shared tables, functions, procedures and seed order.
        var result = Regex.Replace(setup, @"(?ms)^(?<header>-- Source: (?<path>[^\r\n]+)\r?\n)(?<body>.*?)(?=^-- Source: |\z)", match =>
        {
            var path = match.Groups["path"].Value;
            if (!generatedTables.TryGetValue(path, out var generated)) return match.Value;
            if (!seen.Add(path)) throw new GenerationException("SQL_SETUP_SECTION", "Duplicate selected SQL section: " + path);
            var original = baseline.Read("database/" + path).Content;
            if (Normalize(match.Groups["body"].Value) != Normalize(original) || NormalizeDdl(generated) != NormalizeDdl(original))
                throw new GenerationException("SQL_SETUP_SECTION", "Selected DDL differs from its reviewed physical contract: " + path);
            var newline = match.Groups["header"].Value.EndsWith("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";
            return match.Groups["header"].Value + Normalize(generated).Replace("\n", newline) + newline + newline;
        });
        if (!seen.SetEquals(generatedTables.Keys))
            throw new GenerationException("SQL_SETUP_SECTION", "A selected physical table is missing from the reviewed execution order.");
        return result;
    }
}
