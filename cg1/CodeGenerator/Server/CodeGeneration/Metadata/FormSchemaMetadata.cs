using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Globalization;
using System.Text.Json;
using CodeGenerator.Api.Models;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Only the existing public BS Controls schema contract. Unsupported settings are reported, not guessed.
internal static class FormSchemaMetadata
{
    // Only the exact registered EmptyValue:null contract is accepted. No arbitrary
    // validation JSON is copied into a scalar schema or treated as executable code.
    internal static bool SupportsValidationSettings(AppColumn c)
    {
        try { _ = WritePolicyMetadata.Read(c); return true; }
        catch (Exception e) when (e is JsonException or InvalidOperationException or ArgumentException) { return false; }
    }

    // The reference form supports a local creatable text choice without a provider.
    internal static bool SupportsControlSettings(AppColumn c) => c.ControlSettingsJson is null || ManageAction(c) is not null || RetainCurrentOption(c) || ResetOnFilterChange(c) is not null;
    private static bool LocalCreatable(AppColumn c) => c.ControlType == "CMB" && c.DataType == "text" && c.Creatable == true &&
        c.SourceKey is null && c.ChoiceGroupId is null && c.OptionsJson is null && c.ActionKey is null && c.ValueAdapterKey is null;
    private static bool RetainCurrentOption(AppColumn c)
    {
        if (!LocalCreatable(c) || c.ControlSettingsJson is null) return false;
        try
        {
            using var doc = JsonDocument.Parse(c.ControlSettingsJson);
            return doc.RootElement.ValueKind == JsonValueKind.Object && doc.RootElement.EnumerateObject().Count() == 1 &&
                doc.RootElement.TryGetProperty("RetainCurrentOption", out var value) && value.ValueKind == JsonValueKind.True;
        }
        catch (JsonException) { return false; }
    }
    private static bool? ResetOnFilterChange(AppColumn c)
    {
        if (c.ControlSettingsJson is null || c.SourceKey is null || c.OptionDependsOnJson is null || c.ControlType is not ("DRP" or "DDL" or "CMB" or "CHS" or "GCB" or "LKP" or "ELK")) return null;
        try
        {
            using var d = JsonDocument.Parse(c.ControlSettingsJson);
            if (d.RootElement.ValueKind != JsonValueKind.Object) return null;
            var p = d.RootElement.EnumerateObject().ToArray();
            return p.Length == 1 && p[0].Name == "ResetOnFilterChange" && p[0].Value.ValueKind is JsonValueKind.True or JsonValueKind.False ? p[0].Value.GetBoolean() : null;
        }
        catch (JsonException) { return null; }
    }
    private static bool SafeKey(string? value) => !string.IsNullOrWhiteSpace(value) && value.Length <= 256 && value == value.Trim() && !value.Any(char.IsControl) && value is not ("__proto__" or "constructor" or "prototype");
    private static JsonElement? OptionColumns(AppColumn c)
    {
        if (c.OptionColumnsJson is null || (c.SourceKey is null && c.ChoiceGroupId is null)) return null;
        using var doc = JsonDocument.Parse(c.OptionColumnsJson);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Array || root.GetArrayLength() is < 1 or > 64) return null;
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in root.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) return null;
            var props = item.EnumerateObject().ToArray();
            if (props.Select(p => p.Name).Distinct(StringComparer.Ordinal).Count() != props.Length || props.Any(p => p.Name is not ("key" or "header" or "searchable"))) return null;
            if (!item.TryGetProperty("key", out var key) || key.ValueKind != JsonValueKind.String || !SafeKey(key.GetString()) || !keys.Add(key.GetString()!) ||
                !item.TryGetProperty("header", out var header) || header.ValueKind != JsonValueKind.String || !SafeKey(header.GetString())) return null;
            if (item.TryGetProperty("searchable", out var search) && search.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return null;
        }
        return root.Clone();
    }
    private static JsonElement? OptionDependencies(AppColumn c, string wire)
    {
        if (c.OptionDependsOnJson is null || c.SourceKey is null) return null;
        using var doc = JsonDocument.Parse(c.OptionDependsOnJson);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object) return null;
        var props = root.EnumerateObject().ToArray();
        if (props.Length is < 1 or > 16 || props.Select(p => p.Name).Distinct(StringComparer.Ordinal).Count() != props.Length ||
            props.Any(p => !SafeKey(p.Name) || p.Value.ValueKind != JsonValueKind.String || !SafeKey(p.Value.GetString()) || p.Value.GetString() == wire)) return null;
        return root.Clone();
    }
    // Schema option keys are strings (existing BS contract); this exact adapter
    // maps true/false/null keys back to their logical boolean values.
    internal static bool SupportsNullableBooleanRadio(AppColumn c) => c.ControlType == "RAD" && c.DataType == "boolean" &&
        c.SqlDataType == "bit" && c.SqlIsNullable == true && c.IsRequired != true && c.ValueAdapterKey is null &&
        c.OptionsJson is not null && c.SourceKey is null && c.ChoiceGroupId is null;

    private static string? ManageAction(AppColumn c)
    {
        if (c.ControlSettingsJson is null || c.ControlType is not ("DRP" or "DDL" or "CMB" or "GCB" or "CHS") || string.IsNullOrWhiteSpace(c.SourceKey) || c.OptionsJson is not null || c.ChoiceGroupId is not null) return null;
        try
        {
            using var d=JsonDocument.Parse(c.ControlSettingsJson);
            if(d.RootElement.ValueKind!=JsonValueKind.Object) return null;
            var p=d.RootElement.EnumerateObject().ToArray();
            if(p.Length!=1 || p[0].Name!="ManageActionKey" || p[0].Value.ValueKind!=JsonValueKind.String) return null;
            var key=p[0].Value.GetString();
            return string.IsNullOrWhiteSpace(key) || key.Length>256 || key!=key.Trim() || key.Any(char.IsControl) ? null:key;
        }
        catch(JsonException){return null;}
    }

    // Exact existing AR02 adapter: a positive INT option ID, with null in the
    // UI while unselected. This is NOT permission to write SQL NULL or infer a FK.
    internal static bool SupportsNumericOptionAdapter(AppColumn c) =>
        c.ValueAdapterKey == "NullableNumericOption" && c.DataType == "integer" && c.SqlDataType == "int" &&
        c.OptionsJson is null &&
        ((c.ControlType is "DRP" or "DDL" or "CMB" or "CHS" or "GCB" or "LKP" or "ELK") && !string.IsNullOrWhiteSpace(c.SourceKey) && c.ChoiceGroupId is null ||
         (c.ControlType is "DRP" or "DDL" or "CMB" or "CHS" or "GCB") && c.SourceKey is null && c.ChoiceGroupId is > 0 && c.ChoiceValueMode == "id");

    public static IReadOnlyDictionary<string, object>? Build(AppColumn c, string wire, ISet<string> notes, bool readOnly = false, bool disabled = false, string? layoutLabel = null, bool schemaIsReused = false)
    {
        IReadOnlyDictionary<string, object>? Defer(string reason)
        {
            notes.Add($"D023 R04 {c.ColumnName}: {reason}; field omitted from preview schema (model retained).");
            return null;
        }
        var control = c.ControlType;
        var exactNumber = ExactNumberMetadata.Resolve(c);
        var compatible = control switch
        {
            "ROV" => readOnly && (c.DataType is "text" or "integer"),
            "TXT" or "TXA" or "PWD" or "EML" or "TEL" or "URL" or "SRH" or "RTE" or "JSE" => c.DataType == "text",
            "NUM" or "SPN" or "DEC" or "CUR" or "PCT" => c.DataType is "integer" or "decimal" or "float",
            "CHK" or "SWT" => c.DataType == "boolean",
            "DAT" => c.DataType == "date", "TIM" => c.DataType == "time", "DTM" => c.DataType == "datetime",
            "RAD" => c.DataType is "text" or "integer" || SupportsNullableBooleanRadio(c),
            "DDL" or "DRP" or "CMB" or "CHS" or "GCB" or "LKP" or "ELK" => c.DataType is "text" or "integer",
            "MCB" or "MSL" => c.DataType == "text",
            _ => false
        };
        if (!compatible || string.IsNullOrWhiteSpace(string.IsNullOrWhiteSpace(layoutLabel) ? c.ColumnHeader : layoutLabel)) return Defer("missing label/control or unsupported control/type");
        var selection = control is "RAD" or "DDL" or "DRP" or "CMB" or "CHS" or "GCB" or "LKP" or "ELK" or "MCB" or "MSL";
        var sourceCount = (c.OptionsJson is null ? 0 : 1) + (c.SourceKey is null ? 0 : 1) + (c.ChoiceGroupId is null ? 0 : 1);
        if (selection ? sourceCount != 1 && !LocalCreatable(c) : sourceCount != 0) return Defer("missing or conflicting option metadata");
        if (control == "RAD" && c.OptionsJson is null) return Defer("radio requires static options");
        if ((control is "MCB" or "MSL") && c.OptionsJson is null) return Defer("collection requires static options");
        if (c.ChoiceGroupId is int group && (group <= 0 || control is not ("DDL" or "DRP" or "CMB" or "CHS" or "GCB") || c.ChoiceValueMode is not (null or "id" or "name" or "code"))) return Defer("unsupported choice binding");
        if (c.SourceKey is not null && control is not ("DDL" or "DRP" or "CMB" or "GCB" or "LKP" or "ELK" or "CHS")) return Defer("unsupported source binding");
        if (c.ChoiceValueMode is not null && c.ChoiceGroupId is null) return Defer("choice mode without group");
        if (c.ValueKind is not (null or "integer" or "float" or "decimal" or "currency" or "percent" or "date" or "time" or "localDateTime" or "instant" or "boolean" or "email" or "url" or "phone") ||
            (control == "DAT" && c.ValueKind is not (null or "date")) || (control == "TIM" && c.ValueKind is not (null or "time")) || (control == "DTM" && c.ValueKind is not (null or "instant" or "localDateTime"))) return Defer("unsupported ValueKind");
        if (c.Length is < 0 || c.Precision is < 0) return Defer("invalid length/precision");
        var props = new Dictionary<string, object> { ["ColumnName"] = wire, ["TableId"] = c.TableId, ["ColumnId"] = c.ColumnId,
            ["PhysicalColumnName"] = c.ColumnName, ["ColumnHeader"] = string.IsNullOrWhiteSpace(layoutLabel) ? c.ColumnHeader! : layoutLabel, ["ControlType"] = control! };
        void Add(string key, object? value) { if (value is not null) props.Add(key, value); }
        // Preserve the registered translation key unless the Designer explicitly overrides its label.
        if (string.IsNullOrWhiteSpace(layoutLabel) || layoutLabel == c.ColumnHeader) Add("LabelKey", c.LabelKey);
        Add("ValueKind", c.ValueKind); Add("IsRequired", readOnly || disabled ? false : c.IsRequired);
        if (readOnly) Add("IsReadOnly", true);
        if (disabled) Add("IsDisabled", true);
        Add("Length", c.DataType == "text" && control is not ("MCB" or "MSL") ? c.Length : null); Add("Precision", exactNumber is null ? c.Precision : null);
        if (exactNumber is not null) Add("ExactNumber", exactNumber.SchemaValue());
        Add("Placeholder", c.Placeholder); Add("PlaceholderKey", c.PlaceholderKey); Add("HelpText", c.HelpText); Add("HelpTextKey", c.HelpTextKey);
        Add("Clearable", c.Clearable); Add("Searchable", c.Searchable); Add("Creatable", c.Creatable);
        Add("ChoiceGroupId", c.ChoiceGroupId); Add("ChoiceValueMode", c.ChoiceValueMode); Add("SourceKey", c.SourceKey);
        if (c.ActionKey is not null && (!SafeKey(c.ActionKey) || (c.ChoiceGroupId is null && c.SourceKey is null))) return Defer("invalid action binding");
        if (c.SourceKey is not null && !SafeKey(c.SourceKey)) return Defer("invalid source key");
        if (c.ChoiceGroupId is not null && (c.ChoiceValueMode == "id" ? !SupportsNumericOptionAdapter(c) : c.DataType != "text")) return Defer("choice value mode and logical type disagree");
        Add("ActionKey", c.ActionKey);
        if (ResetOnFilterChange(c) is bool reset) Add("ResetOnFilterChange", reset);
        try
        {
            if (c.OptionColumnsJson is not null) { if (OptionColumns(c) is not {} optionColumns) return Defer("invalid option columns"); Add("OptionColumns", optionColumns); }
            if (c.OptionDependsOnJson is not null) { if (OptionDependencies(c, wire) is not {} dependencies) return Defer("invalid option dependencies"); Add("OptionDependsOn", dependencies); }
        }
        catch (JsonException) { return Defer("invalid option binding JSON"); }
        Add("ManageActionKey", ManageAction(c));
        if (RetainCurrentOption(c)) Add("RetainCurrentOption", true);
        if (c.OptionLoadingMode is "eager" or "lazy") Add("OptionLoadingMode", c.OptionLoadingMode);
        else if (c.OptionLoadingMode is not null) return Defer("invalid option loading mode");
        if (c.OptionSearchMode is "local" or "server") Add("OptionSearchMode", c.OptionSearchMode);
        else if (c.OptionSearchMode is not null) return Defer("invalid option search mode");
        if (c.SourceKey is not null && (c.OptionLoadingMode ?? (control is "DRP" or "DDL" ? "eager" : "lazy")) == "eager" && (c.OptionSearchMode ?? (control is "DRP" or "DDL" ? "local" : "server")) == "server") return Defer("unsupported eager/server combination");
        if (c.SqlIsNullable == true && (c.DataType is "text" or "date" or "time" or "datetime" || exactNumber is not null || SupportsNumericOptionAdapter(c))) props.Add("EmptyValue", null!);
        foreach (var (key, raw) in new[] { ("Min", c.Min), ("Max", c.Max), ("Step", c.Step) })
        {
            if (raw is null) continue;
            if (!decimal.TryParse(raw, NumberStyles.Number, CultureInfo.InvariantCulture, out var value)) return Defer("invalid numeric bound " + key);
            Add(key, value);
        }
        if (c.OptionsJson is not null)
        {
            try
            {
                using var doc = JsonDocument.Parse(c.OptionsJson);
                if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() == 0) return Defer("invalid or empty static options");
                var keys = new HashSet<string>(StringComparer.Ordinal);
                foreach (var option in doc.RootElement.EnumerateArray())
                {
                    JsonElement value;
                    if (option.ValueKind == JsonValueKind.String) value = option;
                    else if (option.ValueKind == JsonValueKind.Object && option.TryGetProperty("Value", out var item) && option.EnumerateObject().All(p => p.Name is "Value" or "Label" or "LabelKey" or "Disabled"))
                    {
                        if (option.EnumerateObject().Any(p => (p.Name is "Label" or "LabelKey") && p.Value.ValueKind != JsonValueKind.String || p.Name == "Disabled" && p.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))) return Defer("invalid option properties");
                        value = item;
                    }
                    else return Defer("invalid static option");
                    if ((value.ValueKind != JsonValueKind.String && value.ValueKind != JsonValueKind.Number) ||
                        (c.DataType == "integer" && (value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out _))) ||
                        (c.DataType == "text" && value.ValueKind != JsonValueKind.String) ||
                        (c.DataType == "boolean" && (value.ValueKind != JsonValueKind.String || value.GetString() is not ("true" or "false" or "null"))) || !keys.Add(value.ToString())) return Defer("invalid or duplicate option value");
                }
                if (SupportsNullableBooleanRadio(c) && (!keys.SetEquals(new[] { "true", "false", "null" }) || doc.RootElement.EnumerateArray().Any(o => o.ValueKind == JsonValueKind.Object && o.TryGetProperty("Disabled", out var d) && d.GetBoolean())))
                    return Defer("nullable boolean radio requires the complete enabled true/false/null option set");
                Add("Options", doc.RootElement.Clone());
            }
            catch (JsonException) { return Defer("invalid static option JSON"); }
        }
        if (c.SourceKey is not null || c.ChoiceGroupId is not null || c.ActionKey is not null)
            notes.Add($"INFO R04 {c.ColumnName}: explicit saved source/action IDs emitted.");
        // This note describes omitted generated schema properties. A declared form
        // imports its registered schema; that schema retains its authored settings.
        // Control/type/options validation above still applies to selected controls.
        if (!schemaIsReused && ((c.ValueAdapterKey is not null && !SupportsNumericOptionAdapter(c)) || !SupportsValidationSettings(c) || !SupportsControlSettings(c) ||
            c.FormatJson is not null))
            notes.Add($"D023 R04 {c.ColumnName}: advanced settings not emitted in initial schema; review before apply.");
        return props;
    }
}
