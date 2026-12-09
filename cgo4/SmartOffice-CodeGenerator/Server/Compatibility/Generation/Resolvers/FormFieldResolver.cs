using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Services;

namespace CodeGenerator.Api.Generation.Resolvers;

public sealed class FormFieldResolver
{
    private static readonly HashSet<string> Aliases = new("TXT TXA JSE PWD EML TEL URL SRH NUM SPN DEC CUR PCT CHK SWT RAD DDL MSL MCB CMB GCB DRP LKP ELK CLK CHS DAT DRG TIM DTM TZP RTE FUP DRZ IUP ROV".Split(' '));
    private static readonly HashSet<string> ValueKinds = new("integer float decimal currency percent date time localDateTime instant boolean email url phone".Split(' '));
    private static readonly HashSet<string> Selection = new("RAD DDL MSL MCB CMB GCB DRP LKP ELK CLK CHS TZP".Split(' '));
    private static readonly HashSet<string> NumericControls = new("NUM SPN DEC CUR PCT".Split(' '));
    private static readonly HashSet<string> TextLengthControls = new("TXT TXA JSE PWD EML TEL URL SRH RAD DDL MSL MCB CMB GCB DRP CHS TIM DTM TZP RTE ROV".Split(' '));
    private static readonly HashSet<string> EntitySourceControls = new("DDL DRP CMB GCB LKP ELK CLK CHS TZP".Split(' '));
    private static readonly HashSet<string> ChoiceSourceControls = new("DDL DRP CMB GCB CHS".Split(' '));
    private static GenerationException Invalid(string message) => new("FIELD_CONFIGURATION", message);
    private static JsonElement Parse(string raw, JsonValueKind kind)
    {
        if (raw.Length > 262144) throw Invalid("Metadata JSON exceeds the size limit.");
        using var doc = JsonDocument.Parse(raw, new JsonDocumentOptions { MaxDepth = 32 });
        if (doc.RootElement.ValueKind != kind) throw Invalid($"Expected JSON {kind}.");
        return doc.RootElement.Clone();
    }
    internal static TsValue Value(JsonElement e) => e.ValueKind switch
    {
        JsonValueKind.String => new TsString(e.GetString()!),
        JsonValueKind.Number => TypeScriptLiteralSerializer.Number(e.GetRawText()),
        JsonValueKind.True => new TsBoolean(true), JsonValueKind.False => new TsBoolean(false), JsonValueKind.Null => new TsNull(),
        JsonValueKind.Array => new TsArray(e.EnumerateArray().Select(Value).ToArray()),
        JsonValueKind.Object => Object(e),
        _ => throw Invalid("Unsupported JSON value.")
    };
    private static TsObject Object(JsonElement e)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var props = e.EnumerateObject().Select(p =>
        {
            if (!seen.Add(p.Name)) throw Invalid($"Duplicate JSON property {p.Name}.");
            TypeScriptLiteralSerializer.Identifier(p.Name);
            return new TsProperty(p.Name, Value(p.Value));
        }).OrderBy(p => p.Name, StringComparer.Ordinal).ToArray();
        return new TsObject(props);
    }
    private static void Shape(JsonElement e, params (string Key, JsonValueKind Kind)[] fields)
    {
        if (e.ValueKind != JsonValueKind.Object) throw Invalid("Expected JSON object.");
        foreach (var p in e.EnumerateObject())
        {
            if (!fields.Any(f => f.Key == p.Name && (f.Kind == p.Value.ValueKind || f.Kind == JsonValueKind.True && p.Value.ValueKind == JsonValueKind.False)))
                throw Invalid($"Unsupported property or value: {p.Name}.");
        }
        _ = Object(e);
    }
    private static void EnumValue(string? value, params string[] allowed)
    {
        if (value is not null && !allowed.Contains(value, StringComparer.Ordinal)) throw Invalid($"Unsupported value: {value}.");
    }
    public FormFieldGenerationModel Resolve(AppColumn c, int order, TargetModuleContract target, IReadOnlyDictionary<int, AppColumn> columns)
    {
        try { return ResolveCore(c, order, target, columns); }
        catch (JsonException ex) { throw Invalid($"Column {c.ColumnId}: invalid JSON ({ex.Message})."); }
        catch (GenerationException ex) { throw new GenerationException(ex.Code, $"Column {c.ColumnId} ({c.FieldName}): {ex.Message}"); }
        catch (CodeGenerator.Api.Repositories.MetadataValidationException ex) { throw Invalid($"Column {c.ColumnId}: {ex.Message}"); }
    }
    // Match the existing HRMS schemaBinding/sourceParentPolicy contract. A name in
    // the reviewed registry alone does not establish compatible filter or action semantics.
    // The current Base already owns numeric option conversion. Derive its use for
    // ordinary numeric bindings; do not require duplicate persisted adapter metadata.
    internal static string? AdapterFor(AppColumn column, bool standard) => column.ValueAdapterKey ??
        (standard && column.DataType == "integer" &&
            (column.SourceKey is not null || column.ChoiceGroupId is not null && column.ChoiceValueMode == "id") && column.ControlType is
            ("DRP" or "DDL" or "CMB" or "GCB" or "CHS" or "TZP" or "LKP" or "ELK" or "CLK")
            ? "NullableNumericOption" : null);

    private static void ValidateStandardSelection(AppColumn column, TargetModuleContract target, IReadOnlyDictionary<int, AppColumn> columns)
    {
        var control = column.ControlType switch
        {
            "DDL" => "DRP", "GCB" or "CHS" or "TZP" => "CMB", "ELK" or "CLK" => "LKP", _ => column.ControlType
        };
        if (column.SourceKey is { } source)
        {
            if (control is not ("DRP" or "CMB" or "LKP")) throw Invalid("Existing entity sources require dropdown, combobox or lookup.");
            var parentKey = source switch { "State" or "StateByCountry" => "countryId", "City" or "CityByState" => "stateId", _ => null };
            var dependencies = column.OptionDependsOnJson is { } json
                ? Parse(json, JsonValueKind.Object).EnumerateObject().ToArray() : [];
            if (dependencies.Length > 1 || dependencies.Any(p => p.Name != parentKey || p.Value.ValueKind != JsonValueKind.String ||
                p.Value.GetString() == column.FieldName || !columns.Values.Any(parent => parent.FieldName == p.Value.GetString() &&
                    parent.DataType == "integer" && parent.ValueKind != "bigint" && target.ModelFields.Contains(parent.FieldName!))) ||
                (source is "StateByCountry" or "CityByState") && dependencies.Length != 1)
                throw Invalid("Invalid parent binding for the existing option source.");
            var loading = column.OptionLoadingMode ?? (control == "DRP" ? "eager" : "lazy");
            var search = column.OptionSearchMode ?? (control == "DRP" ? "local" : "server");
            if (loading == "eager" && search == "server") throw Invalid("Existing option providers do not support eager server search.");
            if (source == "PhoneOwner" ? column.DataType != "text" : column.DataType != "integer")
                throw Invalid("Physical model type does not match the existing source value contract.");
            if (column.ActionKey is { } action)
            {
                var expected = source switch
                {
                    "Department" => "lookup.department", "Country" => "lookup.country", "EmployeeManager" => "lookup.manager",
                    "Role" => "lookup.role", "State" or "StateByCountry" => "lookup.state", "City" or "CityByState" => "lookup.city", _ => null
                };
                if (control != "LKP" || action != expected || (source is "State" or "StateByCountry" or "City" or "CityByState") && dependencies.Length != 1) throw Invalid("ActionKey must match the existing lookup source and control.");
            }
        }
        else if (column.ChoiceGroupId is not null)
        {
            if (control is not ("DRP" or "CMB")) throw Invalid("Existing AppChoices bindings require dropdown or combobox.");
            if (column.DataType != "text" && !(column.DataType == "integer" && column.ChoiceValueMode == "id"))
                throw Invalid("AppChoices requires text storage or numeric ID mode for an integer field.");
            if (column.ActionKey is not null && column.ActionKey != "manage.appChoices") throw Invalid("Invalid existing AppChoices action.");
        }
        else if (column.ActionKey is not null) throw Invalid("An option ActionKey requires its existing source or choice group.");
        if (column.SourceKey is null && column.OptionDependsOnJson is not null && Parse(column.OptionDependsOnJson, JsonValueKind.Object).EnumerateObject().Any())
            throw Invalid("Cascading option bindings require an existing entity source.");
    }
    private static FormFieldGenerationModel ResolveCore(AppColumn c, int order, TargetModuleContract target, IReadOnlyDictionary<int, AppColumn> columns)
    {
        if (string.IsNullOrWhiteSpace(c.FieldName) || string.IsNullOrWhiteSpace(c.ColumnHeader) || c.IncludedInForm == false)
            throw Invalid("Not an included, bound form field.");
        TypeScriptLiteralSerializer.Identifier(c.FieldName);
        if (c.ControlType is null ? target.Region is null || c.ControlSettingsJson is null : !Aliases.Contains(c.ControlType)) throw Invalid($"Unsupported control alias {c.ControlType}.");
        // Metadata storage has additional logical labels. Only emit values the existing BS runtime accepts.
        var valueKind = target.Standard ? c.ValueKind switch
        {
            "text" or "guid" when c.DataType == "text" => null,
            "day" when c.DataType == "date" => "date",
            "json" when c.DataType == "text" && c.ControlType == "JSE" => null,
            "bigint" when c.DataType == "integer" && c.ValidationSettingsJson is not null => null,
            _ => c.ValueKind
        } : c.ValueKind;
        if (valueKind is not null && !ValueKinds.Contains(valueKind)) throw Invalid($"Unsupported ValueKind {c.ValueKind}.");
        if (c.Length is < 0 || c.Precision is < 0 || (c.ControlType is "CHK" or "SWT") && (c.IsRequired == true || c.Length is not null))
            throw Invalid("Invalid length, precision or consent configuration.");
        var control = c.ControlType ?? "";
        if (c.SourceKey is not null && !EntitySourceControls.Contains(control) || c.ChoiceGroupId is not null && !ChoiceSourceControls.Contains(control))
            throw Invalid("Source binding is incompatible with the target control family.");
        if (valueKind is not null && ((control == "DAT" && valueKind != "date") || (control == "TIM" && valueKind != "time") ||
            (control == "DTM" && valueKind is not ("instant" or "localDateTime"))))
            throw Invalid("Temporal control and ValueKind conflict.");
        if (c.SourceKey is not null && !target.AllowedSources.Contains(c.SourceKey) || c.ActionKey is not null && !target.AllowedActions.Contains(c.ActionKey) || c.ChoiceGroupId is not null && (c.ChoiceGroupId <= 0 || !target.AllowedChoiceGroupIds.Contains(c.ChoiceGroupId.Value)))
            throw Invalid("Source, action or choice group is not registered in the reviewed target contract.");
        if ((c.SourceKey is not null || c.ChoiceGroupId is not null || c.OptionsJson is not null || c.OptionDependsOnJson is not null || c.OptionColumnsJson is not null) && !Selection.Contains(c.ControlType ?? ""))
            throw Invalid("Selection metadata on a non-selection control.");
        if (c.SourceKey is not null && c.ChoiceGroupId is not null || c.OptionsJson is not null && (c.SourceKey is not null || c.ChoiceGroupId is not null))
            throw Invalid("Conflicting option sources.");
        if (Selection.Contains(c.ControlType ?? "") && c.OptionsJson is null && c.SourceKey is null && c.ChoiceGroupId is null && !(target.ExternalOptionFields?.Contains(c.FieldName) ?? false))
            throw Invalid("Selection control has no reviewed option source.");
        EnumValue(c.ChoiceValueMode, "id", "name", "code");
        EnumValue(c.OptionLoadingMode, "eager", "lazy"); EnumValue(c.OptionSearchMode, "local", "server");
        if (c.ChoiceValueMode is not null && c.ChoiceGroupId is null) throw Invalid("ChoiceValueMode requires ChoiceGroupId.");
        if (target.Standard)
        {
            var compatible = control switch
            {
                "TXT" or "TXA" or "JSE" or "PWD" or "EML" or "TEL" or "URL" or "SRH" or "RTE" => c.DataType == "text",
                "NUM" or "SPN" or "DEC" or "CUR" or "PCT" => c.DataType is "integer" or "decimal" or "float",
                "CHK" or "SWT" => c.DataType == "boolean",
                "DAT" => c.DataType == "date",
                "TIM" => c.DataType == "time",
                "DTM" => c.DataType == "datetime",
                "RAD" or "DDL" or "DRP" or "CMB" or "GCB" or "LKP" or "ELK" or "CLK" or "CHS" or "TZP" => c.DataType is "text" or "integer",
                "MCB" or "MSL" => c.DataType == "text",
                "ROV" => true,
                _ => false
            };
            if (!compatible) throw Invalid($"Column {c.ColumnName}: {control} control is incompatible with {c.DataType} model type.");
            ValidateStandardSelection(c, target, columns);
        }
        var props = new List<TsProperty>();
        void Add(string k, TsValue v) { if (props.Any(p => p.Name == k)) throw Invalid($"Duplicate property {k}."); props.Add(new(k, v)); }
        void Text(string k, string? v) { if (v is not null) Add(k, new TsString(v)); }
        void Flag(string k, bool? v) { if (v.HasValue) Add(k, new TsBoolean(v.Value)); }
        void Num(string k, string? v) { if (v is not null) Add(k, TypeScriptLiteralSerializer.Number(v)); }
        void Int(string k, int? v) => Num(k, v?.ToString(System.Globalization.CultureInfo.InvariantCulture));
        Text("ColumnName", c.FieldName); Int("TableId", c.TableId); Int("ColumnId", c.ColumnId); Text("PhysicalColumnName", c.ColumnName);
        Text("ColumnHeader", c.ColumnHeader); Text("LabelKey", c.LabelKey); Text("ControlType", c.ControlType); Text("ValueKind", valueKind);
        Flag("IsRequired", c.IsRequired); Int("Length", c.Length); Int("Precision", c.Precision); Flag("IsReadOnly", c.IsReadOnly);
        Flag("IsHidden", c.IsHidden); Flag("IncludedInForm", c.IncludedInForm); Text("SourceKey", c.SourceKey); Int("ChoiceGroupId", c.ChoiceGroupId);
        Text("ChoiceValueMode", c.ChoiceValueMode); Text("ActionKey", c.ActionKey); Text("Placeholder", c.Placeholder); Text("PlaceholderKey", c.PlaceholderKey);
        Text("HelpText", c.HelpText); Text("HelpTextKey", c.HelpTextKey); Flag("IsDisabled", c.IsDisabled); Flag("Clearable", c.Clearable);
        Flag("Searchable", c.Searchable); Flag("Creatable", c.Creatable); Text("OptionLoadingMode", c.OptionLoadingMode); Text("OptionSearchMode", c.OptionSearchMode);
        Num("Min", c.Min); Num("Max", c.Max); Num("Step", c.Step);
        ColumnPropertyRules.Validate(c, c);
        if (c.OptionsJson is not null)
        {
            var e = Parse(c.OptionsJson, JsonValueKind.Array); var keys = new HashSet<string>();
            foreach (var item in e.EnumerateArray())
            {
                if (item.ValueKind == JsonValueKind.String) { if (!keys.Add(item.GetString()!)) throw Invalid("Duplicate option."); continue; }
                if (item.ValueKind != JsonValueKind.Object || !item.TryGetProperty("Value", out var v) || v.ValueKind is not (JsonValueKind.String or JsonValueKind.Number)) throw Invalid("Unsupported static option.");
                Shape(item, ("Value", v.ValueKind), ("Label", JsonValueKind.String), ("LabelKey", JsonValueKind.String), ("Disabled", JsonValueKind.True));
                if (!keys.Add(v.ToString())) throw Invalid("Duplicate option.");
            }
            if (target.Standard && control == "RAD")
            {
                if (e.GetArrayLength() == 0 || c.DataType is not ("text" or "integer")) throw Invalid("Standard radio requires static text or integer values.");
                foreach (var option in e.EnumerateArray())
                {
                    var raw = option.ValueKind == JsonValueKind.String ? option : option.GetProperty("Value");
                    if (c.DataType == "text" ? raw.ValueKind != JsonValueKind.String : raw.ValueKind != JsonValueKind.Number || !raw.TryGetInt32(out _))
                        throw Invalid("Radio option value must match the existing model field type.");
                }
            }
            if (target.Standard && (control is "MCB" or "MSL") && e.EnumerateArray().Any(option => option.ValueKind != JsonValueKind.String && option.GetProperty("Value").ValueKind != JsonValueKind.String))
                throw Invalid("JSON-backed multi-select requires static string values.");
            Add("Options", Value(e));
        }
        if (c.OptionColumnsJson is not null)
        {
            var e = Parse(c.OptionColumnsJson, JsonValueKind.Array); var keys = new HashSet<string>();
            foreach (var item in e.EnumerateArray())
            {
                Shape(item, ("key", JsonValueKind.String), ("header", JsonValueKind.String), ("searchable", JsonValueKind.True));
                if (!item.TryGetProperty("key", out var k) || !item.TryGetProperty("header", out _) || !keys.Add(k.GetString()!)) throw Invalid("Invalid option display columns.");
            }
            Add("OptionColumns", Value(e));
        }
        if (c.OptionDependsOnJson is not null)
        {
            var e = Parse(c.OptionDependsOnJson, JsonValueKind.Object);
            foreach (var p in e.EnumerateObject()) if (p.Value.ValueKind != JsonValueKind.String || !target.ModelFields.Contains(p.Value.GetString()!)) throw Invalid("Invalid cascading model binding.");
            Add("OptionDependsOn", Value(e));
        }
        if (c.FormatJson is not null)
        {
            var e = Parse(c.FormatJson, JsonValueKind.Object);
            if (target.Standard && e.TryGetProperty("decimalPlaces", out var places))
            {
                _ = Object(e);
                // Adopt the existing metadata editor's precision setting under the target's
                // existing ValueFormat name; conflicting aliases are not guessed.
                if (!places.TryGetInt32(out var digits) || digits is < 0 or > 20 ||
                    e.TryGetProperty("fractionDigits", out var fraction) && (!fraction.TryGetInt32(out var configured) || configured != digits))
                    throw Invalid("Invalid or conflicting decimalPlaces/fractionDigits formatting.");
                var normalized = e.EnumerateObject().Where(p => p.Name != "decimalPlaces" && p.Name != "fractionDigits")
                    .ToDictionary(p => p.Name, p => p.Value.Clone(), StringComparer.Ordinal);
                normalized["fractionDigits"] = places.Clone();
                e = JsonSerializer.SerializeToElement(normalized);
            }
            Shape(e, ("align", JsonValueKind.String), ("currency", JsonValueKind.String), ("locale", JsonValueKind.String), ("fractionDigits", JsonValueKind.Number), ("date", JsonValueKind.String), ("time", JsonValueKind.String), ("timeZone", JsonValueKind.String));
            if (e.TryGetProperty("align", out var a)) EnumValue(a.GetString(), "left", "center", "right");
            if (e.TryGetProperty("date", out var d)) EnumValue(d.GetString(), "default", "iso", "dmy", "mdy");
            if (e.TryGetProperty("time", out var t)) EnumValue(t.GetString(), "default", "12h", "24h");
            if (e.TryGetProperty("fractionDigits", out var f) && (!f.TryGetInt32(out var n) || n is < 0 or > 20)) throw Invalid("Invalid fractionDigits.");
            Add("Format", Value(e));
        }
        if (c.ControlSettingsJson is not null)
        {
            var e = Parse(c.ControlSettingsJson, JsonValueKind.Object);
            Shape(e, ("ComponentType", JsonValueKind.String), ("RetainCurrentOption", JsonValueKind.True), ("ResetOnFilterChange", JsonValueKind.True), ("LookupInputMode", JsonValueKind.String), ("Layout", JsonValueKind.String), ("Size", JsonValueKind.String), ("Rows", JsonValueKind.Number), ("Accept", JsonValueKind.String), ("MaxSizeBytes", JsonValueKind.Number), ("ManageActionKey", JsonValueKind.String), ("AutoComplete", JsonValueKind.String), ("Keyboard", JsonValueKind.Object));
            if (e.TryGetProperty("AutoComplete", out var autoComplete) &&
                (string.IsNullOrWhiteSpace(autoComplete.GetString()) || autoComplete.GetString()!.Length > 256 || autoComplete.GetString()!.Any(char.IsControl)))
                throw Invalid("AutoComplete requires a nonempty browser autocomplete token string.");
            if (e.TryGetProperty("Keyboard", out var keyboard))
            {
                Shape(keyboard, ("enterKeyBehavior", JsonValueKind.String), ("tabSelectsHighlightedOption", JsonValueKind.True),
                    ("escapeClearsValue", JsonValueKind.True), ("deleteClearsSelection", JsonValueKind.True), ("openOnFocus", JsonValueKind.True));
                if (keyboard.TryGetProperty("enterKeyBehavior", out var behavior)) EnumValue(behavior.GetString(), "default", "nextField", "submit");
            }
            if (e.TryGetProperty("ManageActionKey", out var manage))
            {
                var expected = c.SourceKey switch { "Country" => "manage.country", "State" or "StateByCountry" => "manage.state", "City" or "CityByState" => "manage.city", "Role" => "manage.role", _ => null };
                if (!target.Standard || c.ControlType is not ("DRP" or "DDL" or "CMB" or "GCB" or "CHS") || expected is null || manage.GetString() != expected)
                    throw Invalid("ManageActionKey must match its existing entity management registration.");
            }
            if (e.TryGetProperty("ComponentType", out var component) && (target.Region is null || c.ControlType is not null || component.GetString() != "Textbox")) throw Invalid("Unreviewed legacy component type.");
            if (e.TryGetProperty("Layout", out var l)) EnumValue(l.GetString(), "vertical", "horizontal");
            if (e.TryGetProperty("Size", out var s)) EnumValue(s.GetString(), "xs", "sm", "md", "lg");
            if (e.TryGetProperty("LookupInputMode", out var m)) EnumValue(m.GetString(), "dropdown", "combobox");
            if (e.TryGetProperty("Rows", out var r) && (!r.TryGetInt32(out var count) || count is < 1 or > 100)) throw Invalid("Invalid Rows.");
            foreach (var p in e.EnumerateObject().OrderBy(p => p.Name, StringComparer.Ordinal)) Add(p.Name, Value(p.Value));
        }
        if (c.ControlType is null && !props.Any(p => p.Name == "ComponentType")) throw Invalid("Missing component selector.");
        var validations = new List<ValidationRuleGenerationModel>();
        if (c.ValidationSettingsJson is not null)
        {
            var e = Parse(c.ValidationSettingsJson, JsonValueKind.Object);
            _ = Object(e);
            foreach (var p in e.EnumerateObject())
            {
                if (p.Name == "EmptyValue" && p.Value.ValueKind == JsonValueKind.Null) Add(p.Name, new TsNull());
                else if (p.Name == "ExactNumber")
                {
                    Shape(p.Value, ("kind", JsonValueKind.String), ("scale", JsonValueKind.Number), ("percent", JsonValueKind.True));
                    if (!p.Value.TryGetProperty("kind", out var kind) || kind.GetString() is not ("bigint" or "decimal")) throw Invalid("Invalid ExactNumber kind.");
                    if (kind.GetString() == "decimal" && (!p.Value.TryGetProperty("scale", out var scale) || !scale.TryGetInt32(out var n) || n is < 0 or > 38)) throw Invalid("Invalid exact decimal scale.");
                    if (kind.GetString() == "bigint" && p.Value.EnumerateObject().Count() != 1) throw Invalid("Invalid bigint options.");
                    Add(p.Name, Value(p.Value));
                }
                else if (p.Name == "Rules")
                {
                    ValidationRules.Validate(c, columns);
                    foreach (var rule in p.Value.EnumerateArray())
                    {
                        if (!rule.GetProperty("Enabled").GetBoolean()) continue;
                        var id = rule.GetProperty("ValidationId").GetString()!;
                        var args = rule.GetProperty("Parameters");
                        if (rule.TryGetProperty("Severity", out _) || rule.TryGetProperty("Message", out _)) throw Invalid("Custom severity/message configuration requires review.");
                        validations.AddRange(ValidationRuleResolver.Resolve(c, id, args, columns));
                    }
                }
                else throw Invalid($"Unsupported validation setting {p.Name}.");
            }
        }
        var exactNumber = props.Any(p => p.Name == "ExactNumber");
        if (target.Standard && c.ValueKind == "bigint" && !exactNumber) throw Invalid("Bigint requires the existing ExactNumber settings.");
        if (exactNumber && control is not ("NUM" or "DEC" or "CUR" or "PCT")) throw Invalid("ExactNumber requires an exact-number control.");
        if ((c.Min is not null || c.Max is not null || c.Step is not null || c.Precision is not null) && (!NumericControls.Contains(control) || exactNumber))
            throw Invalid("Numeric limits require a non-exact numeric control under the existing schema contract.");
        if (c.Length is not null && !TextLengthControls.Contains(control) && !(control.Length == 0 || exactNumber)) throw Invalid("Length is not supported for this control family.");
        if (exactNumber && validations.Any(v => v.Rule is "numeric" or "integer" or "min" or "max")) throw Invalid("Numeric rules cannot coerce exact numeric strings to JavaScript numbers.");
        var adapterKey = AdapterFor(c, target.Standard);
        if (adapterKey is not null && (adapterKey != "NullableNumericOption" || target.AdaptersExport is null || !Selection.Contains(c.ControlType ?? "") || c.DataType != "integer")) throw Invalid("Unsupported value adapter.");
        // Explicit reviewed authored companion from the pinned target, not stored metadata.
        if (target.PreservedPattern is { } preserved && preserved.FieldName == c.FieldName)
            validations.Add(new("pattern", new TsObject([new("pattern", new TsString(preserved.Pattern)), new("flags", new TsString(preserved.Flags))]), preserved.Message));
        if (validations.GroupBy(v => v.Rule, StringComparer.Ordinal).Any(g => g.Count() > 1)) throw Invalid("Duplicate projected validation rule.");
        return new(c.ColumnId, c.FieldName, order, props, adapterKey, validations);
    }
}
