using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Safe scalar literal subset only. Never execute a SQL expression or infer a SQL default.
internal static class FormInitialValues
{
    internal static bool TryLiteral(string dataType, string? sqlType, string expression, out string literal)
    {
        literal = "";
        if (sqlType is null) return false;
        var value = expression.Trim();
        while (value.StartsWith('(') && value.EndsWith(')')) value = value[1..^1].Trim();
        if (dataType == "boolean" && sqlType == "bit" && (value is "0" or "1"))
        { literal = value == "1" ? "true" : "false"; return true; }
        if (dataType == "integer" && int.TryParse(value, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var n))
        {
            if (sqlType == "int" || (sqlType == "smallint" && n >= short.MinValue && n <= short.MaxValue) || (sqlType == "tinyint" && n >= byte.MinValue && n <= byte.MaxValue))
            { literal = n.ToString(CultureInfo.InvariantCulture); return true; }
        }
        if (dataType == "text" && (sqlType is "varchar" or "nvarchar" or "char" or "nchar") &&
            Regex.IsMatch(value, "^[Nn]?'(?:[^']|'')*'$", RegexOptions.CultureInvariant))
        {
            var start = value.IndexOf('\'');
            literal = JsonSerializer.Serialize(value[(start + 1)..^1].Replace("''", "'")); return true;
        }
        // Exact numeric/temporal/default expressions require reviewed conversion policies.
        return false;
    }
}
