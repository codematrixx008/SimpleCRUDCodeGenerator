using Microsoft.SqlServer.TransactSql.ScriptDom;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Validators;

/// <summary>Parse reviewed SQL Server 2019 scripts without executing SQL or SQLCMD commands.</summary>
public static class SqlReviewSourceValidator
{
    public static void Validate(string relativePath, string content, CancellationToken ct)
    {
        if (!(relativePath.StartsWith("database/Review/", StringComparison.Ordinal) ||
            System.Text.RegularExpressions.Regex.IsMatch(relativePath, @"^database/(Tables/[A-Za-z][A-Za-z0-9_]*|SeedData/900_[A-Za-z][A-Za-z0-9_]*_Metadata)\.sql$", System.Text.RegularExpressions.RegexOptions.CultureInvariant) ||
            relativePath is "database/Utilities/Combined_Setup.sql" or "database/Verification/NavigationManifest.sql") ||
            !relativePath.EndsWith(".sql", StringComparison.Ordinal))
            throw new WorkspaceException("SQL_DEFERRED", "Only generated SQL review paths are supported for file synchronization.");
        ct.ThrowIfCancellationRequested();
        using var reader = new StringReader(content);
        var sql = new System.Text.StringBuilder();
        while (reader.ReadLine() is { } line)
        {
            ct.ThrowIfCancellationRequested();
            var trimmed = line.Trim();
            // Never invoke a SQLCMD preprocessor. Only the pinned error directive is recognized.
            if (trimmed.Equals(":ON ERROR EXIT", StringComparison.OrdinalIgnoreCase))
                sql.AppendLine();
            else
            {
                if (trimmed.StartsWith(':') || trimmed.StartsWith('!') || line.Contains("$(", StringComparison.Ordinal))
                    throw new WorkspaceException("SQL_DIRECTIVE", "SQLCMD includes, variables and shell commands are not supported.");
                sql.AppendLine(line);
            }
        }
        using var input = new StringReader(sql.ToString());
        var parser = new TSql150Parser(true);
        _ = parser.Parse(input, out var errors);
        ct.ThrowIfCancellationRequested();
        if (errors.Count > 0)
            throw new WorkspaceException("SOURCE_VALIDATION", $"SQL Server 2019 syntax error at line {errors[0].Line}, column {errors[0].Column}.");
    }
}
