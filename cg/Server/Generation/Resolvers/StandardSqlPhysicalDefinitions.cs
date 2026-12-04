using System.Globalization;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

/// <summary>Convert verified physical catalog facts into the existing SQL table template contract.
/// Structural cases not covered by the captured facts are deliberately left for reviewed SQL source.</summary>
internal static class StandardSqlPhysicalDefinitions
{
    public static SqlGenerationModel Resolve(ResolvedModuleContract contract)
    {
        var snapshot = contract.Metadata;
        var table = Name(snapshot.Table.TableName);
        if (snapshot.Ddl is not { SimpleTable: true } ddl || ddl.Keys.Count(k => k.PrimaryKey) != 1 ||
            ddl.Keys.Select(k => k.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count() != ddl.Keys.Length)
            throw Invalid("Physical constraints or structural dependencies require reviewed SQL source; no incomplete table DDL will be emitted.");
        var columns = snapshot.PhysicalColumns;
        var key = columns.SingleOrDefault(c => c.PrimaryKey);
        if (key is null || ddl.Keys.Single(k => k.PrimaryKey).ColumnName != key.Name ||
            ddl.Keys.Any(k => !columns.Any(c => c.Name == k.ColumnName))) throw Invalid("Physical primary/unique key definitions do not match the table.");
        var definitions = columns.Select(Column).Concat(ddl.Keys.Select(k =>
            $"CONSTRAINT [{Name(k.Name)}] {(k.PrimaryKey ? "PRIMARY KEY" : "UNIQUE")} {(k.Clustered ? "CLUSTERED" : "NONCLUSTERED")} ([{Name(k.ColumnName)}])")).ToArray();
        // The installed common database already has the committed App* metadata. No new INSERT,
        // dispatcher, procedure or structural migration belongs to this artifact.
        return new(contract.Registration.ModuleKey, "[" + table + "]", snapshot.Table.TableId, contract.Registration.GridId,
            table + ".sql", definitions, [], columns.Length, "", "", "");
    }

    private static string Column(PhysicalColumnMetadata c)
    {
        if (c.Computed || c.GeneratedAlwaysType != 0) throw Invalid("Computed/generated column requires the original reviewed expression: " + c.Name);
        string Length(bool unicode) => c.MaxLength == -1 ? "MAX" : c.MaxLength > 0 && (!unicode || c.MaxLength % 2 == 0)
            ? (c.MaxLength / (unicode ? 2 : 1)).ToString(CultureInfo.InvariantCulture) : throw Invalid("Invalid column length: " + c.Name);
        var type = c.SqlType switch
        {
            "nvarchar" or "nchar" => c.SqlType.ToUpperInvariant() + "(" + Length(true) + ")",
            "varchar" or "char" or "varbinary" or "binary" => c.SqlType.ToUpperInvariant() + "(" + Length(false) + ")",
            "decimal" or "numeric" when c.Precision is >= 1 and <= 38 && c.Scale <= c.Precision => FormattableString.Invariant($"{c.SqlType.ToUpperInvariant()}({c.Precision},{c.Scale})"),
            "time" or "datetime2" or "datetimeoffset" when c.Scale <= 7 => FormattableString.Invariant($"{c.SqlType.ToUpperInvariant()}({c.Scale})"),
            "float" when c.Precision is 24 or 53 => FormattableString.Invariant($"FLOAT({c.Precision})"),
            "timestamp" or "rowversion" => "ROWVERSION",
            "text" or "ntext" or "int" or "smallint" or "tinyint" or "bigint" or "money" or "smallmoney" or "real" or "bit" or "date" or "datetime" or "smalldatetime" or "uniqueidentifier" => c.SqlType.ToUpperInvariant(),
            _ => throw Invalid("Unreviewed SQL type: " + c.SqlType)
        };
        var identity = c.Identity ? $" IDENTITY({IdentityNumber(c.IdentitySeed)},{IdentityNumber(c.IdentityIncrement)})" : "";
        var collation = c.CollationName is null ? "" : " COLLATE " + Name(c.CollationName);
        var defaultValue = c.DefaultDefinition is null ? "" : " DEFAULT " + Default(c.DefaultDefinition, c.Nullable);
        return $"[{Name(c.Name)}] {type}{collation}{identity}{(c.Nullable ? " NULL" : " NOT NULL")}{defaultValue}";
    }

    private static string IdentityNumber(string? text) => long.TryParse(text, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var number)
        ? number.ToString(CultureInfo.InvariantCulture) : throw Invalid("Identity seed/increment is not available from the physical catalog.");
    private static string Default(string text, bool nullable)
    {
        // Accept literals and the existing common UTC/default expressions only. Complex expressions,
        // sequences and UDF dependencies need their reviewed source, not reconstructed SQL.
        var value = text.Trim();
        while (value.StartsWith('(') && value.EndsWith(')')) value = value[1..^1].Trim();
        if (nullable && value.Equals("NULL", StringComparison.OrdinalIgnoreCase)) return "(NULL)";
        if (Regex.IsMatch(value, @"^[+-]?[0-9]+(?:\.[0-9]+)?$", RegexOptions.CultureInvariant) ||
            Regex.IsMatch(value, @"^N?'(?:[^']|'')*'$", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase) ||
            Regex.IsMatch(value, @"^(getutcdate|sysutcdatetime|newid|newsequentialid)\(\)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
            return "(" + value + ")";
        throw Invalid("Complex physical default requires reviewed SQL source.");
    }
    private static string Name(string value) => Regex.IsMatch(value, "^[A-Za-z_][A-Za-z0-9_]*$", RegexOptions.CultureInvariant)
        ? value : throw Invalid("Physical SQL identifier requires an explicit reviewed definition: " + value);
    private static GenerationException Invalid(string message) => new("STANDARD_SQL_SOURCE_REVIEW_REQUIRED", message);
}
