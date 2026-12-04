using System.Text.Json;
using CodeGenerator.Api.Models;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Explicit server-owned audit policy, independent of physical column names.
public static class AuditRoleMetadata
{
    public static string? Read(AppColumn column)
    {
        if (column.ValidationSettingsJson is null) return null;
        using var document = JsonDocument.Parse(column.ValidationSettingsJson);
        var root = document.RootElement;
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("AuditRole", out var value)) return null;
        InvalidOperationException Invalid(string reason) => new($"{column.ColumnName}: AuditRole {reason}");
        if (root.EnumerateObject().Count() != 1 || value.ValueKind != JsonValueKind.String)
            throw Invalid("must be a standalone, non-duplicated string setting.");
        var role = value.GetString();
        if (role is not ("CreatedUtc" or "CreatedByUserId" or "ModifiedUtc" or "ModifiedByUserId"))
            throw Invalid("is unknown.");
        if (column.IsReadOnly != true || column.IsRequired == true || column.SqlIsIdentity != false ||
            column.SqlIsComputed != false || column.SqlIsRowVersion != false || column.SqlIsNullable is null ||
            column.SourceKey is not null || column.ChoiceGroupId is not null || column.ValueAdapterKey is not null)
            throw Invalid("requires explicit read-only, non-generated scalar storage with no client lookup or required validation.");
        if (role is "CreatedUtc" or "ModifiedUtc")
        {
            if (column.DataType != "datetime" || column.SqlDataType != "datetime2" || column.SqlScale is not (>= 0 and <= 7) ||
                (role == "CreatedUtc" && column.SqlIsNullable != false))
                throw Invalid("requires explicit datetime2 UTC storage and a non-null creation timestamp.");
        }
        else if (column.DataType != "integer" || column.SqlDataType != "int")
            throw Invalid("requires INT actor storage.");
        if ((role is "ModifiedUtc" or "ModifiedByUserId") && (column.SqlIsNullable != true || column.SqlDefaultExpression is not null))
            throw Invalid("requires nullable storage without a default until the first update.");
        return role;
    }
}
