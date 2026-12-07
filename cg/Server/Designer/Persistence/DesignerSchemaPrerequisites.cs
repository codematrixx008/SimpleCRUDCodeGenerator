using System.Data;
using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

public sealed record DesignerSchemaCompatibility(bool Compatible, string[] MissingCapabilities);
public sealed class DesignerSchemaPrerequisiteException(string[] missing) : Exception(
    "The database does not match the approved Designer/AC01 schema: " + string.Join(", ", missing) +
    ". Review the accepted canonical fresh setup; the Generator does not upgrade or execute database scripts.")
{
    public string[] MissingCapabilities { get; } = missing;
}

/// <summary>Read-only prerequisite checks. Never creates tables or modifies constraints.</summary>
public static class DesignerSchemaPrerequisites
{
    private sealed record Facts(bool SettingsColumns, bool SettingsKey, bool SettingsForeignKey, bool SettingsJson,
        string? LayoutIdentity, bool NumericChoiceIdentity);

    public static async Task<DesignerSchemaCompatibility> InspectAsync(SqlConnection connection, SqlTransaction? transaction, CancellationToken ct)
    {
        if (connection.State != ConnectionState.Open) await connection.OpenAsync(ct);
        const string sql = """
            SELECT
                CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.AppLayoutProperties') AND name=N'LayoutID' AND system_type_id=56 AND is_nullable=0)
                    AND EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.AppLayoutProperties') AND name=N'LayoutSettingsJson' AND system_type_id=231 AND max_length=-1 AND is_nullable=0) THEN 1 ELSE 0 END) AS SettingsColumns,
                CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
                    JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
                    WHERE i.object_id=OBJECT_ID(N'dbo.AppLayoutProperties') AND i.is_primary_key=1 AND c.name=N'LayoutID' AND ic.key_ordinal=1) THEN 1 ELSE 0 END) AS SettingsKey,
                CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
                    WHERE f.parent_object_id=OBJECT_ID(N'dbo.AppLayoutProperties') AND f.referenced_object_id=OBJECT_ID(N'dbo.AppLayoutMappings')
                    AND COL_NAME(fc.parent_object_id,fc.parent_column_id)=N'LayoutID' AND COL_NAME(fc.referenced_object_id,fc.referenced_column_id)=N'LayoutID'
                    AND f.is_disabled=0 AND f.is_not_trusted=0) THEN 1 ELSE 0 END) AS SettingsForeignKey,
                CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.AppLayoutProperties')
                    AND name=N'CK_AppLayoutProperties_Json' AND is_disabled=0 AND is_not_trusted=0
                    AND definition LIKE N'%isjson%' AND definition LIKE N'%{%') THEN 1 ELSE 0 END) AS SettingsJson,
                (SELECT definition FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID(N'dbo.AppLayoutMappings')
                    AND name=N'CK_AppLayoutMappings_Identity' AND is_disabled=0 AND is_not_trusted=0) AS LayoutIdentity,
                CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.AppColumns') AND name=N'ChoiceGroupId'
                    AND system_type_id=56 AND is_nullable=1) AND EXISTS (SELECT 1 FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id
                    WHERE f.parent_object_id=OBJECT_ID(N'dbo.AppColumns') AND f.referenced_object_id=OBJECT_ID(N'dbo.AppChoicesGroups')
                    AND COL_NAME(fc.parent_object_id,fc.parent_column_id)=N'ChoiceGroupId' AND COL_NAME(fc.referenced_object_id,fc.referenced_column_id)=N'Id'
                    AND f.is_disabled=0 AND f.is_not_trusted=0) THEN 1 ELSE 0 END) AS NumericChoiceIdentity;
            """;
        var facts = await connection.QuerySingleAsync<Facts>(new CommandDefinition(sql, transaction: transaction, cancellationToken: ct));
        return Evaluate(facts.SettingsColumns && facts.SettingsKey && facts.SettingsForeignKey && facts.SettingsJson,
            facts.LayoutIdentity, facts.NumericChoiceIdentity);
    }

    internal static DesignerSchemaCompatibility Evaluate(bool settingsTable, string? identity, bool numericChoices)
    {
        var missing = new List<string>();
        if (!settingsTable) missing.Add("AppLayoutProperties PK/FK/object-JSON contract");
        foreach (var type in new[] { "Page", "Tab", "Row", "Section", "Control", "Popup", "Component", "Drawer", "CustomControl" })
            if (identity is null || !identity.Contains("'" + type + "'", StringComparison.OrdinalIgnoreCase)) missing.Add("AppLayoutMappings:" + type);
        if (!numericChoices) missing.Add("AppColumns.ChoiceGroupId nullable INT/FK");
        return new(missing.Count == 0, missing.ToArray());
    }

    internal static async Task RequireAsync(SqlConnection connection, SqlTransaction? transaction, CancellationToken ct)
    {
        var result = await InspectAsync(connection, transaction, ct);
        if (!result.Compatible) throw new DesignerSchemaPrerequisiteException(result.MissingCapabilities);
    }
}
