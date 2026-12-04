using CodeGenerator.Api.Models;
using CodeGenerator.Api.Repositories;

namespace CodeGenerator.Api.Services;

// Validates only declared App metadata; never executes or discovers business SQL.
public static class SqlColumnMetadataRules
{
    public static void Validate(AppColumn column, bool isKey)
    {
        var sqlType = column.SqlDataType;
        var allowed = column.DataType switch
        {
            "text" => new[] { "nvarchar", "varchar", "nchar", "char", "rowversion" },
            "integer" => new[] { "int", "bigint", "smallint", "tinyint" },
            "decimal" => new[] { "decimal", "numeric", "money", "smallmoney" },
            "float" => new[] { "float", "real" },
            "boolean" => new[] { "bit" },
            "date" => new[] { "date" },
            "time" => new[] { "time" },
            "datetime" => new[] { "datetime", "datetime2", "smalldatetime", "datetimeoffset" },
            _ => Array.Empty<string>()
        };
        // GUIDs are an explicit read-only text projection, not a writable string SQL type.
        var readOnlyGuid = sqlType == "uniqueidentifier" && column.DataType == "text" &&
            !isKey && (column.IsReadOnly == true || column.IncludedInForm == false) &&
            column.SqlIsIdentity == false && column.SqlIsRowVersion == false;
        if (sqlType is not null && !readOnlyGuid && !allowed.Contains(sqlType, StringComparer.Ordinal))
            Fail(column, "SQL Data Type must match the logical Data Type.");
        if (column.SqlScale is int scale && (scale < 0 || scale > 38 ||
            (column.DataType == "decimal" && column.Precision is int precision && scale > precision) ||
            (column.DataType is "time" or "datetime" && scale > 7) ||
            column.DataType is not ("decimal" or "time" or "datetime")))
            Fail(column, "Invalid SQL scale for the logical type/precision.");
        if (isKey && column.SqlIsNullable == true) Fail(column, "A primary key cannot allow SQL NULL.");
        if (column.SqlIsIdentity == true && (column.DataType is not ("integer" or "decimal") ||
            (column.DataType == "decimal" && column.SqlScale is > 0) || column.SqlIsNullable == true ||
            sqlType is "money" or "smallmoney" || column.SqlIsComputed == true || column.SqlIsRowVersion == true || column.SqlDefaultExpression is not null))
            Fail(column, "SQL identity requires a non-null integral numeric column without default, computed or RowVersion metadata.");
        if (column.SqlDefaultExpression is { } def && (string.IsNullOrWhiteSpace(def) || def.Length > 2000))
            Fail(column, "SQL default expression must contain 1–2000 characters or be empty (NULL).");
        if (column.SqlComputedExpression is { } exp && (string.IsNullOrWhiteSpace(exp) || exp.Length > 2000 || column.SqlIsComputed != true))
            Fail(column, "Set SQL Computed to Yes before entering a computed expression (1–2000 characters).");
        if (column.SqlIsComputed == true && (column.SqlIsIdentity == true || column.SqlIsRowVersion == true || column.SqlDefaultExpression is not null))
            Fail(column, "A computed column cannot also have identity, RowVersion or a default expression.");
        if (column.SqlIsRowVersion == true && (isKey || column.DataType != "text" ||
            (sqlType is not null && sqlType != "rowversion") || column.SqlIsNullable == true || column.SqlIsIdentity == true ||
            column.SqlIsComputed == true || column.SqlDefaultExpression is not null))
            Fail(column, "Standard RowVersion uses the text wire type, non-null binary concurrency data, and no key, default, identity or computed expression.");
        if (sqlType == "rowversion" && column.SqlIsRowVersion != true)
            Fail(column, "Select SQL RowVersion = Yes for SQL type rowversion.");
    }

    private static void Fail(AppColumn column, string message) =>
        throw new MetadataValidationException($"{column.ColumnName}: {message}");
}
