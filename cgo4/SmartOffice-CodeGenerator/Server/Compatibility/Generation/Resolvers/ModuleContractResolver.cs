using System.Text.Json;
using System.Globalization;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

/// <summary>Prepares a standard module from one committed metadata snapshot. Renderers remain separate.</summary>
public static class ModuleContractResolver
{
    private static GenerationException Invalid(string message) => new("STANDARD_MODULE_CONTRACT", message);
    // Match the authoritative HRMS GridMetadataLoader/usp_Grid_ExecuteCore contract.
    // Logical time is supported in forms, but is not a Standard Grid projection type.
    private static bool StandardGridTypeCompatible(string logical, string physical) => logical switch
    {
        "integer" => physical is "int" or "smallint" or "tinyint",
        "boolean" => physical == "bit",
        "decimal" => physical is "decimal" or "numeric" or "money" or "smallmoney",
        "float" => physical is "float" or "real",
        "date" => physical == "date",
        "datetime" => physical is "datetime" or "datetime2" or "smalldatetime",
        "text" => physical is "varchar" or "nvarchar" or "char" or "nchar" or "bigint" or "time"
            or "datetime2" or "datetimeoffset" or "uniqueidentifier",
        _ => false
    };

    private static string LowerFirst(string value) => char.ToLowerInvariant(value[0]) + value[1..];
    private static string Identifier(string value)
    {
        if (!Regex.IsMatch(value, "^[A-Za-z_][A-Za-z0-9_]*$", RegexOptions.CultureInvariant))
            throw Invalid($"'{value}' is not a valid standard module or field identifier.");
        return TypeScriptLiteralSerializer.Identifier(value);
    }

    private static void ValidatePhysicalType(CodeGenerator.Api.Models.AppColumn column, PhysicalColumnMetadata fact)
    {
        var compatible = column.DataType switch
        {
            "text" => fact.SqlType is "nvarchar" or "varchar" or "nchar" or "char" or "ntext" or "text" || fact.SqlType == "uniqueidentifier" && column.ValueKind == "guid",
            "integer" => (fact.SqlType is "int" or "smallint" or "tinyint") || fact.SqlType == "bigint" && HasExactNumber(column, fact, "bigint"),
            "decimal" => fact.SqlType is "decimal" or "numeric" or "money" or "smallmoney",
            "float" => fact.SqlType is "float" or "real",
            "boolean" => fact.SqlType == "bit",
            "date" => fact.SqlType == "date",
            "time" => fact.SqlType == "time",
            "datetime" => fact.SqlType is "datetime" or "datetime2" or "smalldatetime" or "datetimeoffset",
            _ => false
        };
        if (!compatible) throw Invalid($"Column {column.ColumnName}: logical type {column.DataType} differs from supported physical type {fact.SqlType}.");
    }

    private static bool HasExactNumber(CodeGenerator.Api.Models.AppColumn column, PhysicalColumnMetadata fact, string expectedKind)
    {
        if (column.ValidationSettingsJson is null) return false;
        try
        {
            using var json = JsonDocument.Parse(column.ValidationSettingsJson);
            return json.RootElement.ValueKind == JsonValueKind.Object && json.RootElement.TryGetProperty("ExactNumber", out var exact) &&
                exact.ValueKind == JsonValueKind.Object && exact.TryGetProperty("kind", out var kind) && kind.ValueKind == JsonValueKind.String &&
                kind.GetString() == expectedKind && (expectedKind == "bigint" ||
                    exact.TryGetProperty("scale", out var scale) && scale.ValueKind == JsonValueKind.Number && scale.TryGetInt32(out var value) && value == fact.Scale);
        }
        catch (JsonException) { throw Invalid($"Invalid validation settings for {column.ColumnName}."); }
    }

    // The existing BS numeric control uses JavaScript numbers. Only a physical decimal
    // whose full significant-digit envelope fits that contract may use the number wire type.
    private static bool SafeNumericDecimal(PhysicalColumnMetadata fact) =>
        fact.SqlType is "decimal" or "numeric" or "smallmoney" && fact.Precision is >= 1 and <= 15 && fact.Scale <= fact.Precision;

    // Existing model initializers use literal values. Never execute or reinterpret SQL expressions.
    private static (string? Kind, string? Literal) ResolveInitialValue(CodeGenerator.Api.Models.AppColumn column, PhysicalColumnMetadata fact, bool exactNumber, bool collection)
    {
        var sql = fact.DefaultDefinition?.Trim();
        while (sql is not null && sql.StartsWith('(') && sql.EndsWith(')')) sql = sql[1..^1].Trim();
        if (sql is null)
            return (fact.Nullable ? "null" : collection ? "emptyArray" : column.DataType == "text" && fact.SqlType != "uniqueidentifier" ? "emptyString" : "omit", null);
        if (fact.Nullable && sql.Equals("NULL", StringComparison.OrdinalIgnoreCase)) return ("null", null);
        if (column.DataType == "boolean" && sql is "0" or "1") return (sql == "1" ? "true" : "false", null);
        if (column.DataType == "text" && Regex.IsMatch(sql, @"^N?'(?:[^']|'')*'$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
        {
            var text = sql[(sql[0] is 'N' or 'n' ? 2 : 1)..^1].Replace("''", "'", StringComparison.Ordinal);
            if (collection)
            {
                try
                {
                    var values = JsonSerializer.Deserialize<string[]>(text);
                    if (values is not null && values.All(v => v is not null) && values.Distinct(StringComparer.Ordinal).Count() == values.Length)
                        return ("literal", TypeScriptLiteralSerializer.Render(new TsArray(values.Select(v => (TsValue)new TsString(v)).ToArray())));
                }
                catch (JsonException) { }
                return (null, null);
            }
            if (fact.SqlType == "uniqueidentifier" && !Guid.TryParseExact(text, "D", out _)) return (null, null);
            return ("literal", TypeScriptLiteralSerializer.Quote(text));
        }
        if (Regex.IsMatch(sql, @"^[+-]?[0-9]+(?:\.[0-9]+)?$", RegexOptions.CultureInvariant))
        {
            if (column.DataType == "integer" && !sql.Contains('.'))
            {
                if (exactNumber && long.TryParse(sql, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var integer))
                    return ("literal", TypeScriptLiteralSerializer.Quote(integer.ToString(CultureInfo.InvariantCulture)));
                if (!exactNumber && int.TryParse(sql, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var number) &&
                    (fact.SqlType != "tinyint" || number is >= byte.MinValue and <= byte.MaxValue) &&
                    (fact.SqlType != "smallint" || number is >= short.MinValue and <= short.MaxValue))
                    return ("literal", TypeScriptLiteralSerializer.Number(number.ToString(CultureInfo.InvariantCulture)).Value);
            }
            if (column.DataType == "decimal" && exactNumber && decimal.TryParse(sql, NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var amount) &&
                fact.Scale <= 28 && decimal.Round(amount, fact.Scale) == amount)
                return ("literal", TypeScriptLiteralSerializer.Quote(amount.ToString(CultureInfo.InvariantCulture)));
            if (column.DataType == "decimal" && !exactNumber && SafeNumericDecimal(fact) && decimal.TryParse(sql, NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var numericDecimal) && decimal.Round(numericDecimal, fact.Scale) == numericDecimal)
                return ("literal", TypeScriptLiteralSerializer.Number(numericDecimal.ToString(CultureInfo.InvariantCulture)).Value);
            if (column.DataType == "float" && double.TryParse(sql, NumberStyles.Float, CultureInfo.InvariantCulture, out var floating) && double.IsFinite(floating) &&
                (fact.SqlType != "real" || float.IsFinite((float)floating))) return ("literal", TypeScriptLiteralSerializer.Number(sql).Value);
        }
        // SQL owns nonliteral defaults. Omit them from the sparse create request; never
        // execute expressions or guess a client value. The optional DDL resolver separately
        // rejects expressions it cannot safely reconstruct.
        return collection ? (null, null) : ("omit", null);
    }

    public static ResolvedModuleContract Resolve(ModuleMetadataSnapshot input, ModuleGenerationSelection selection, string[]? reviewedSources = null, string[]? reviewedActions = null)
    {
        var document = input.Layout.Document;
        if (!document.Revisions.TryGetValue(selection.PageId.ToString(), out var revision) || revision != selection.ExpectedRevision)
            throw new GenerationException("STALE_REVISION", "Reload the committed page before preparing generation.");
        var page = document.AppPages.SingleOrDefault(p => p.PageID == selection.PageId) ?? throw Invalid("Saved Page not found.");
        var table = input.Table;
        if (page.PrimaryTableID != table.TableId || page.PageKey != selection.ModuleId || !page.IsActive || !table.IsStandardGridSource || !input.PhysicalSourceEligible)
            throw Invalid("Select an active Page assigned to an authorized Standard table, with its committed PageKey.");
        var root = document.AppLayoutMappings.SingleOrDefault(r => r.PageID == page.PageID && r.ParentLayoutID is null && r.LayoutType == "Page")
            ?? throw Invalid("A standard business module requires a Page root.");
        var parents = document.AppLayoutMappings.Where(r => r.ParentLayoutID == root.LayoutID && r.LayoutType == "Tab" &&
            document.AppTabs.Tabs.Any(t => t.TabID == r.TabID)).ToArray();
        if (parents.Length != 1) throw Invalid("This standard module requires one explicit Parent Tab; additional compositions remain separately reviewed.");
        var parent = parents[0];
        var parentSettings = document.AppLayoutProperties.SingleOrDefault(x => x.LayoutID == parent.LayoutID)?.Settings;
        if (parentSettings is { } settings && settings.TryGetProperty("TableID", out var assigned) && assigned.ValueKind != JsonValueKind.Null &&
            (assigned.ValueKind != JsonValueKind.Number || !assigned.TryGetInt32(out var parentTableId) || parentTableId != table.TableId))
            throw Invalid("Parent Tab uses a different table.");
        var placements = document.AppLayoutMappings.Where(r => r.ParentLayoutID == parent.LayoutID && r.LayoutType == "Tab").ToArray();
        var tabs = document.AppTabs.ChildTabs.Where(t => placements.Any(r => r.TabID == t.TabID)).ToArray();
        if (tabs.Length != 2 || tabs.Count(t => t.TabType == "List") != 1 || tabs.Count(t => t.TabType == "Detail") != 1)
            throw Invalid("Configure exactly one List and one Detail under the Parent Tab.");
        var list = tabs.Single(t => t.TabType == "List");
        var detail = tabs.Single(t => t.TabType == "Detail");
        // Match the existing HRMS host registry; never emit a module the host cannot register.
        if (parent.TabID is not { } parentTabId || parentTabId < 1000 || parentTabId % 100 != 0 ||
            list.TabID <= parentTabId || list.TabID - (long)parentTabId >= 100 ||
            detail.TabID <= parentTabId || detail.TabID - (long)parentTabId >= 100)
            throw Invalid("PARENT_TAB_BLOCK: The HRMS host requires a Parent Tab ID at the start of a 100-ID block (at least 1000), with List and Detail IDs inside that block. Designer ID allocation must be reconciled before this page can generate executable source.");
        var listPlacement = placements.Single(r => r.TabID == list.TabID);
        if (document.AppLayoutMappings.Any(r => r.ParentLayoutID == listPlacement.LayoutID) || detail.GridID is not null)
            throw Invalid("A standard List is a page-level grid and Detail is a regular form.");
        var grid = document.AppGrids.SingleOrDefault(g => g.GridID == list.GridID) ?? throw Invalid("Save the List GridId first.");
        if (grid.GridID is < 1042 or > 1999 || grid.ExecutionMode != "Standard" || grid.ExecutionRouteKey is not null ||
            grid.TableID != table.TableId || grid.RowIdColumnId != table.PrimaryKeyColumnId || grid.OpenTabId != detail.TabID)
            throw Invalid("List GridId, table, execution mode, row identity or Detail navigation is invalid.");
        var sources = document.AppGridSources.Where(s => s.GridID == grid.GridID).ToArray();
        if (sources.Length != 1 || sources[0].TableID != table.TableId || sources[0].ParentSourceId is not null || sources[0].RelationId is not null)
            throw Invalid("A Standard grid requires one registered root source.");
        var columns = input.Layout.Columns.Where(c => c.TableId == table.TableId).OrderBy(c => c.ColumnId).ToArray();
        if (columns.Length == 0 || columns.Select(c => c.ColumnId).Distinct().Count() != columns.Length)
            throw Invalid("Registered table columns are missing or ambiguous.");
        var physical = input.PhysicalColumns.ToDictionary(c => c.Name, StringComparer.OrdinalIgnoreCase);
        var primary = columns.SingleOrDefault(c => c.ColumnId == table.PrimaryKeyColumnId) ?? throw Invalid("Primary key metadata missing.");
        if (primary.DataType != "integer" || !physical.TryGetValue(primary.ColumnName, out var key) || key.SqlType != "int" || key.Nullable || !key.PrimaryKey)
            throw Invalid("Standard row identity must be the registered non-null physical INT primary key.");
        if (table.SoftDeleteColumnName is { } soft && (!physical.TryGetValue(soft, out var softColumn) || softColumn.SqlType != "bit" || softColumn.Nullable))
            throw Invalid("Invalid physical soft-delete field.");
        var gridColumns = document.AppGridColumns.Where(c => c.GridID == grid.GridID).OrderBy(c => c.ColumnOrder).ToArray();
        if (!gridColumns.Any(c => c.ColumnID == primary.ColumnId) || gridColumns.Any(c => !columns.Any(m => m.ColumnId == c.ColumnID)))
            throw Invalid("Grid columns must belong to the registered table and include its row identity.");
        foreach (var projected in gridColumns)
        {
            var column = columns.Single(c => c.ColumnId == projected.ColumnID);
            if (!physical.TryGetValue(column.ColumnName, out var storage) || !StandardGridTypeCompatible(column.DataType, storage.SqlType))
                throw Invalid($"STANDARD_GRID_TYPE: {column.ColumnName} ({column.DataType}/{storage?.SqlType ?? "missing"}) is not a supported existing HRMS Standard Grid projection. Remove it from the List grid; its supported Detail form/API metadata can remain.");
        }
        var scope = DesignLayoutScopeResolver.Resolve(document, new(page.PageID, placements.Single(r => r.TabID == detail.TabID).LayoutID, revision));
        var sections = scope.Sections.Select(r => document.AppSections.Single(s => s.SectionID == r.SectionID)).ToArray();
        if (sections.Any(s => s.SectionType != "Form" || s.GridID is not null))
            throw Invalid("Related and specialized Sections are outside standard-module development.");
        var controls = scope.Sections.SelectMany(s => scope.Controls[s.LayoutID]).ToArray();
        if (controls.Any(c => c.LayoutType != "Control" || c.ColumnID is null) || controls.Length == 0 ||
            controls.Select(c => c.ColumnID).Distinct().Count() != controls.Length || controls.Any(c => !columns.Any(m => m.ColumnId == c.ColumnID)))
            throw Invalid("Use uniquely placed registered table controls in the Detail form.");
        var visibleIds = controls.Select(c => c.ColumnID!.Value).ToArray();
        var selectedColumns = visibleIds.Select(id => columns.Single(c => c.ColumnId == id)).ToArray();
        if (selectedColumns.Any(c => string.IsNullOrWhiteSpace(c.FieldName) || string.IsNullOrWhiteSpace(c.ControlType)))
            throw Invalid("Every placed control must have its existing AppColumns field and control identity.");

        var module = Identifier(page.PageKey);
        var name = Identifier(table.TableName);
        var lower = LowerFirst(name);
        var prefix = $"client/src/modules/{module}";
        var schemaExport = name.ToUpperInvariant() + "_FORM_SCHEMA";
        var modelFields = new List<TypeScriptModelFieldContract>();
        var entityFields = new List<TypeScriptModelFieldContract>();
        var writable = new List<int>();
        var pending = new SortedSet<string>(StringComparer.Ordinal);
        foreach (var column in columns)
        {
            if (!physical.TryGetValue(column.ColumnName, out var fact))
                throw Invalid($"Registered column {column.ColumnName} is missing from the physical table.");
            if (fact.RowVersion)
            {
                if (visibleIds.Contains(column.ColumnId)) throw Invalid($"Concurrency column {column.ColumnName} cannot be placed in a regular form.");
                continue; // Existing model contract carries concurrency separately.
            }
            ValidatePhysicalType(column, fact);
            var field = Identifier(column.FieldName ?? LowerFirst(column.ColumnName));
            var technical = column.ColumnId == primary.ColumnId || fact.Identity || fact.Computed || fact.GeneratedAlwaysType != 0 ||
                string.Equals(column.ColumnName, "CreatedUtc", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(column.ColumnName, table.SoftDeleteColumnName, StringComparison.OrdinalIgnoreCase);
            // UI read-only and visibility are not a persistence permission. Do not silently infer write authority from them.
            var canWrite = !technical;
            if (canWrite && column.ChoiceGroupId is not null) pending.Add($"CHOICE_WRITE_POLICY_REVIEW:{column.ColumnName}");
            // Preserve the exact-number wire convention used by the existing Employee reference.
            // Unknown SQL defaults are not evaluated or silently converted to a JavaScript number.
            var exactNumber = (column.DataType == "decimal" && HasExactNumber(column, fact, "decimal")) ||
                (column.DataType == "integer" && fact.SqlType == "bigint" && HasExactNumber(column, fact, "bigint"));
            if (column.DataType == "decimal" && !exactNumber && !SafeNumericDecimal(fact)) pending.Add($"EXACT_NUMBER_CONTRACT:{column.ColumnName}");
            if (column.ValidationSettingsJson is { } settingsJson)
            {
                try
                {
                    using var validationSettings = JsonDocument.Parse(settingsJson);
                    if (validationSettings.RootElement.ValueKind == JsonValueKind.Object && validationSettings.RootElement.TryGetProperty("ExactNumber", out _) && !exactNumber)
                        throw Invalid($"Column {column.ColumnName}: ExactNumber settings differ from the physical wire type.");
                }
                catch (JsonException) { throw Invalid($"Invalid validation settings for {column.ColumnName}."); }
            }
            var collection = column.ControlType is "MCB" or "MSL";
            if (collection && (column.DataType != "text" || fact.SqlType is not ("nvarchar" or "varchar") || column.OptionsJson is null || column.SourceKey is not null || column.ChoiceGroupId is not null))
                throw Invalid($"Column {column.ColumnName}: multi-select requires the existing JSON-string storage and static option contract.");
            var (defaultKind, defaultLiteral) = ResolveInitialValue(column, fact, exactNumber, collection);
            if (canWrite && defaultKind is null) pending.Add($"MODEL_DEFAULT:{column.ColumnName}");
            var maxLength = fact.MaxLength > 0 && fact.SqlType is ("nvarchar" or "nchar") ? fact.MaxLength / 2 :
                fact.MaxLength > 0 && fact.SqlType is ("varchar" or "char") ? fact.MaxLength : (int?)null;
            var mapped = new TypeScriptModelFieldContract(column.ColumnId, fact.Name, field, column.DataType, fact.Nullable, defaultKind, maxLength, WireType: collection ? "string[]" : exactNumber ? "string" : null, SafeDefaultLiteral: defaultLiteral);
            if (canWrite)
            {
                writable.Add(column.ColumnId); modelFields.Add(mapped);
                if ((!fact.Nullable || column.IsRequired == true) && fact.DefaultDefinition is null &&
                    (!visibleIds.Contains(column.ColumnId) || column.IncludedInForm == false || column.IsReadOnly == true ||
                        column.IsDisabled == true || column.IsHidden == true || column.ControlType == "ROV"))
                    pending.Add($"MANDATORY_CREATE_FIELD_NOT_EDITABLE:{column.ColumnName}");
            }
            else entityFields.Add(mapped with { DefaultKind = null, SafeDefaultLiteral = null });
        }
        if (modelFields.Concat(entityFields).Select(f => f.FieldName).Distinct(StringComparer.OrdinalIgnoreCase).Count() != modelFields.Count + entityFields.Count)
            throw Invalid("Duplicate generated wire field identity.");
        if (input.PhysicalColumns.Any(c => c.RowVersion) && modelFields.Concat(entityFields).Any(f => (f.FieldName.Equals("rowVersion", StringComparison.OrdinalIgnoreCase) || f.FieldName.Equals("recordVersion", StringComparison.OrdinalIgnoreCase))))
            throw Invalid("Generated wire field conflicts with the existing rowVersion/recordVersion concurrency token.");
        foreach (var fact in input.PhysicalColumns.Where(c => !c.RowVersion && !columns.Any(m => string.Equals(m.ColumnName, c.Name, StringComparison.OrdinalIgnoreCase))))
            pending.Add($"PHYSICAL_COLUMN_NOT_REGISTERED:{fact.Name}");
        if (visibleIds.Any(id => !writable.Contains(id))) throw Invalid("READ_ONLY_FORM_BINDING_REVIEW: Protected technical columns cannot be placed in a regular editable form.");
        if (sections.Length == 0) throw Invalid("At least one regular Detail Section is required.");
        if (selectedColumns.Any(c => c.SourceKey is not null && !(reviewedSources ?? []).Contains(c.SourceKey) ||
            c.ActionKey is not null && !(reviewedActions ?? []).Contains(c.ActionKey) ||
            c.ChoiceGroupId is not null && !(input.ExistingChoiceGroupIds ?? []).Contains(c.ChoiceGroupId.Value)))
            pending.Add("UNREVIEWED_OPTION_CONTRACT");
        if (!key.Identity) pending.Add("PRIMARY_KEY_INSERT_CONTRACT_REVIEW");
        // Reuse existing reviewed source/action contracts and active choice groups from the common database.
        var adaptersExport = selectedColumns.Any(c => FormFieldResolver.AdapterFor(c, true) is not null) ? name.ToUpperInvariant() + "_FIELD_ADAPTERS" : null;
        var formSchema = new TargetModuleContract(table.TableId, $"{prefix}/config/{lower}.schema.ts", name + "FormValues", "../model/" + name + "Model",
            schemaExport, name.ToUpperInvariant() + "_FORM_FIELDS", adaptersExport, modelFields.Select(f => f.FieldName).ToArray(),
            reviewedSources ?? [], reviewedActions ?? [], input.ExistingChoiceGroupIds ?? [], Standard: true);
        var firstSection = sections[0];
        var formTsx = new FormTsxTargetContract(schemaExport, $"{prefix}/form/{name}DetailForm.tsx", name + "DetailForm",
            firstSection.SectionName, firstSection.SectionTitle, firstSection.SectionTitle, firstSection.SectionID, scope.Sections[0].LayoutID, true);
        var model = new TypeScriptModelTargetContract(table.TableId, name, $"{prefix}/model/{name}Model.ts", modelFields.ToArray(), entityFields.ToArray(), input.PhysicalColumns.Any(c => c.RowVersion));
        var search = gridColumns.FirstOrDefault(c => c.Searchable && !c.IsHidden)?.ColumnID ?? primary.ColumnId;
        var registration = new ReactListTargetContract(table.TableId, page.PageID, list.TabID, detail.TabID, grid.GridID, primary.ColumnId,
            name, module, lower + "List", name.ToUpperInvariant() + "_IDS", lower + "Detail", page.PageTitle,
            $"{prefix}/pages/{name}List.tsx", char.ToUpperInvariant(module[0]) + module[1..], "List", new(search), ParentTabId: parent.TabID);
        var entity = module + ".Entity";
        var ops = new Dictionary<string, OperationContract>(StringComparer.Ordinal)
        {
            ["list"] = new(true, "GridId"), ["get"] = new(true, ResponseModel: entity),
            ["create"] = new(true, RequestModel: module + ".CreateRequest", ResponseModel: entity),
            ["patch"] = new(true, RequestModel: module + ".PatchRequest", ResponseModel: entity),
            ["delete"] = new(true), ["lookup"] = new(false), ["options"] = new(false)
        };
        var operations = new ModuleContract(module, table.TableId, ops, true,
            new[] { "FormValues", "Entity", "CreateRequest", "PatchRequest" }.Select(role => new ModelContract(module + "." + role, role)).ToArray(),
            new(module + ".Lookup", "", module + ".Lookup"));
        ModuleContractValidator.Validate(operations);
        return new(revision, registration, formSchema, formTsx, model, operations, input, visibleIds, writable.ToArray(), pending.ToArray());
    }
}
