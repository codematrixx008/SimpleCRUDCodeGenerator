using System.Globalization;
using System.Text;

namespace CodeGenerator.Api.Generation.Serializers;

public static class SqlLiteralSerializer
{
    public static string Text(string? value)
    {
        if (value is null) return "NULL";
        // SQLCMD performs substitution and recognizes batch commands before SQL parsing.
        // Encode multiline/control characters and variable-like text as UTF-16LE hex.
        if (value.Any(char.IsControl) || value.Contains("$(", StringComparison.Ordinal))
            return "CONVERT(nvarchar(max), 0x" + Convert.ToHexString(new UnicodeEncoding(false, false, true).GetBytes(value)) + ")";
        return "N'" + value.Replace("'", "''", StringComparison.Ordinal) + "'";
    }
    public static string Number(int? value) => value?.ToString(CultureInfo.InvariantCulture) ?? "NULL";
    public static string Bit(bool value) => value ? "1" : "0";
}
