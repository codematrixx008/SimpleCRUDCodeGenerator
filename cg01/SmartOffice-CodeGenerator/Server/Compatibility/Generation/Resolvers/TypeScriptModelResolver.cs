using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

public sealed class TypeScriptModelResolver(TypeScriptModelTargetProvider targets)
{
    public TypeScriptModelGenerationModel Resolve(FormSchemaSnapshot snapshot, GenerationRequest request, ResolvedModuleContract? standard = null)
    {
        var document = snapshot.Document;
        if (document.SchemaVersion != 3 || request.PageId <= 0 || request.ChildTabId <= 0 ||
            string.IsNullOrWhiteSpace(request.ExpectedRevision) ||
            !document.Revisions.TryGetValue(request.PageId.ToString(), out var revision))
            throw Invalid("A committed page is required.");
        if (revision != request.ExpectedRevision)
            throw new GenerationException("STALE_REVISION", "Saved design changed. Reload before generation.");
        var page = document.AppPages.SingleOrDefault(p => p.PageID == request.PageId) ?? throw Invalid("Page not found.");
        var root = document.AppLayoutMappings.SingleOrDefault(p => p.PageID == page.PageID && p.LayoutType == "Page" && p.ParentLayoutID is null)
            ?? throw Invalid("Page root not found.");
        var tab = document.AppTabs.ChildTabs.SingleOrDefault(t => t.TabID == request.ChildTabId && t.TabType == "Detail")
            ?? throw Invalid("Choose a saved Detail tab.");
        var child = document.AppLayoutMappings.SingleOrDefault(p => p.TabID == tab.TabID && p.LayoutType == "Tab")
            ?? throw Invalid("Detail placement missing.");
        var parent = document.AppLayoutMappings.SingleOrDefault(p => p.LayoutID == child.ParentLayoutID && p.LayoutType == "Tab" && p.ParentLayoutID == root.LayoutID)
            ?? throw Invalid("Parent placement missing.");
        if (!document.AppTabs.Tabs.Any(t => t.TabID == parent.TabID)) throw Invalid("Explicit Parent Tab required.");
        var tableId = page.PrimaryTableID ?? throw Invalid("Primary table not found.");
        var settings = document.AppLayoutProperties.SingleOrDefault(p => p.LayoutID == parent.LayoutID)?.Settings;
        if (settings is { } config && config.TryGetProperty("TableID", out var table) && table.ValueKind != JsonValueKind.Null &&
            (table.ValueKind != JsonValueKind.Number || !table.TryGetInt32(out var selectedTable) || selectedTable != tableId))
            throw Invalid("Related table models are not in the current scope.");
        var target = standard?.Model ?? targets.Resolve(tableId);
        if (target.TableId != tableId) throw Invalid("Resolved model belongs to another table.");
        var columns = snapshot.Columns.Where(c => c.TableId == tableId).ToArray();
        // A physically verified RowVersion is represented by the model concurrency contract, not twice.
        if (standard is not null && target.HasRowVersion)
            columns = columns.Where(c => !standard.Metadata.PhysicalColumns.Any(f => f.RowVersion &&
                string.Equals(f.Name, c.ColumnName, StringComparison.OrdinalIgnoreCase))).ToArray();
        return ResolveColumns(target, columns, standard is not null);
    }

    // Shared explicit-contract resolver; production callers must first resolve a registered target.
    public static TypeScriptModelGenerationModel ResolveColumns(TypeScriptModelTargetContract target, IReadOnlyList<AppColumn> input, bool standard = false)
    {
        var columns = input.ToArray();
        if (columns.Any(c => c.TableId != target.TableId))
            throw new GenerationException("MODEL_METADATA_MISMATCH", "Column belongs to another table.");
        // Model membership is the full reviewed table/API shape, independent of selected form controls.
        var expectedIds = target.FormFields.Concat(target.EntityFields).Select(f => f.ColumnId).ToHashSet();
        if (columns.Select(c => c.ColumnId).Distinct().Count() != columns.Length || !expectedIds.SetEquals(columns.Select(c => c.ColumnId)))
            throw new GenerationException("MODEL_METADATA_MISMATCH", "Registered columns changed or are missing. Review the API model contract before generation.");
        var byId = columns.ToDictionary(c => c.ColumnId);
        var formFields = target.FormFields.Select(f => ResolveField(f, byId[f.ColumnId], true, standard)).ToArray();
        var entityFields = target.EntityFields.Select(f => ResolveField(f, byId[f.ColumnId], false, standard)).ToList();
        // Department DTO returns byte[] as JSON base64, and PATCH requires the token.
        // This technical field is intentionally not fabricated as an AppColumns row.
        if (target.HasRowVersion) entityFields.Add(new("rowVersion", "string"));
        return new(target, formFields, entityFields, standard);
    }

    private static TypeScriptModelField ResolveField(TypeScriptModelFieldContract field, AppColumn column, bool form, bool standard)
    {
        if (column.ColumnName != field.PhysicalName || !string.Equals(column.DataType, field.DataType, StringComparison.OrdinalIgnoreCase) ||
            (form && !standard ? column.FieldName != field.FieldName : !string.IsNullOrEmpty(column.FieldName) && column.FieldName != field.FieldName))
            throw new GenerationException("MODEL_METADATA_MISMATCH", $"Column {column.ColumnId} differs from the reviewed API field identity or data type.");
        var type = column.DataType.ToLowerInvariant() switch
        {
            "text" when standard && field.WireType == "string[]" => "string[]",
            "text" or "datetime" or "date" or "time" => "string",
            "integer" when field.WireType == "string" => "string",
            "integer" or "float" => "number",
            "decimal" when field.WireType == "string" => "string",
            "decimal" when standard => "number",
            "boolean" => "boolean",
            _ => throw new GenerationException("MODEL_DATA_TYPE", $"Unsupported model data type {column.DataType}.")
        };
        var defaultLiteral = form ? field.DefaultKind switch
        {
            "emptyString" when type == "string" && !field.Nullable => "''",
            "emptyArray" when standard && type == "string[]" => "[]",
            "omit" when standard => null,
            "true" when type == "boolean" && (standard || !field.Nullable) => "true",
            "false" when type == "boolean" && (standard || !field.Nullable) => "false",
            "zero" when type == "number" && !field.Nullable => "0",
            "exactZero" when type == "string" && !field.Nullable => "'0'",
            "null" when field.Nullable => "null",
            "literal" when standard && field.SafeDefaultLiteral is not null => field.SafeDefaultLiteral,
            _ => throw new GenerationException("MODEL_DEFAULT", $"Unsupported reviewed default for {field.FieldName}.")
        } : null;
        return new(field.FieldName, type + (field.Nullable ? " | null" : ""), defaultLiteral);
    }

    private static GenerationException Invalid(string message) => new("INVALID_LAYOUT", message);
}
