using System.Globalization;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.Repositories;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Generation;
using Microsoft.CodeAnalysis.CSharp;

namespace CodeGenerator.Api.Templating;

/// <summary>
/// Module-specific source fragments for the existing Scriban CRUD templates.
/// Uses actual SQL facts for storage and existing AppColumns for field/validation identity.
/// This is a generation-time adapter, not a runtime parser, repository or second generator.
/// </summary>
internal static class StandardBackendContext
{
    private sealed record Field(TypeScriptModelFieldContract Model, AppColumn Column, PhysicalColumnMetadata Physical,
        string Property, string WireType, string DbType, string Projection, string SqlValue, string? FormatCheck)
    {
        public string Wire => Model.FieldName;
        public string RequestType => WireType.TrimEnd('?') + "?";
        public bool Collection => Model.WireType == "string[]";
    }

    public static IReadOnlyDictionary<string, string> Values(ResolvedModuleContract contract)
    {
        var table = Identifier(contract.Metadata.Table.TableName);
        var name = Identifier(contract.Registration.ModuleName);
        var columns = contract.Metadata.Layout.Columns.Where(c => c.TableId == contract.Metadata.Table.TableId).ToDictionary(c => c.ColumnId);
        var facts = contract.Metadata.PhysicalColumns.ToDictionary(c => c.Name, StringComparer.OrdinalIgnoreCase);
        var fields = contract.Model.EntityFields.Concat(contract.Model.FormFields).Select(f => Map(f, columns[f.ColumnId], facts[f.PhysicalName])).ToArray();
        var key = fields.Single(f => f.Model.ColumnId == contract.Registration.RowIdColumnId);
        if (!key.Physical.Identity || key.Physical.SqlType != "int")
            throw Invalid("Standard create requires a verified INT identity key.");
        if (fields.Select(f => f.Property).Distinct(StringComparer.OrdinalIgnoreCase).Count() != fields.Length ||
            fields.Any(f => f.Property is "Equals" or "GetHashCode" or "ToString" or "PrintMembers" or "EqualityContract" or "Clone" or "Deconstruct" || f.Property == name + "Dto" || f.Property == "RowVersion" && contract.Model.HasRowVersion))
            throw Invalid("Physical field name conflicts with generated record members.");
        var collectionMembers = fields.Where(f => f.Collection).Select(f => f.Property + "Value").ToArray();
        if (collectionMembers.Any(member => fields.Any(f => f.Property.Equals(member, StringComparison.OrdinalIgnoreCase))))
            throw Invalid("JSON collection projection conflicts with a physical field.");
        var writes = contract.Model.FormFields.Select(f => fields.Single(m => m.Model.ColumnId == f.ColumnId)).ToArray();
        if (writes.Length == 0) throw Invalid("No writable field contract is available.");
        // Do not generate a CRUD writer for unregistered physical fields or a system-managed field
        // that cannot be populated on insert. Existing specialized modules retain their own contracts.
        var rowVersion = facts.Values.SingleOrDefault(f => f.RowVersion);
        if (facts.Values.Any(f => !f.RowVersion && !fields.Any(m => m.Physical.Name.Equals(f.Name, StringComparison.OrdinalIgnoreCase))))
            throw Invalid("Register all applicable physical columns before generating a complete backend.");
        if (fields.Except(writes).Any(f => !f.Physical.Identity && !f.Physical.Computed && f.Physical.GeneratedAlwaysType == 0 && !f.Physical.Nullable && f.Physical.DefaultDefinition is null))
            throw Invalid("A non-writable physical column requires an existing database default or generated value.");
        var soft = contract.Metadata.Table.SoftDeleteColumnName is { } softName ? Identifier(softName) : null;
        var dto = new StringBuilder();
        var requests = new StringBuilder();
        var readers = new StringBuilder();
        var ruleRequest = new StringBuilder();
        var validation = new StringBuilder();
        var writeMapping = new StringBuilder();
        var crossFieldValidation = new StringBuilder();
        foreach (var f in fields)
        {
            if (f.Collection)
            {
                // Adopt the Employee JSON-backed collection projection. Dapper receives the physical
                // string; the public DTO exposes the typed array under the committed wire name.
                dto.AppendLine("    [JsonIgnore]")
                    .Append("    public string").Append(f.Physical.Nullable ? "? " : " ").Append(f.Property).Append(" { get; init; }")
                    .AppendLine(f.Physical.Nullable ? "" : " = \"[]\";")
                    .Append("    [JsonPropertyName(").Append(Quote(f.Wire)).AppendLine(")]")
                    .Append("    public string[]").Append(f.Physical.Nullable ? "? " : " ").Append(f.Property).Append("Value => ")
                    .AppendLine(f.Physical.Nullable ? $"{f.Property} is null ? null : System.Text.Json.JsonSerializer.Deserialize<string[]>({f.Property}) ?? [];" : $"System.Text.Json.JsonSerializer.Deserialize<string[]>({f.Property}) ?? [];");
                continue;
            }
            dto.Append("    [JsonPropertyName(").Append(Quote(f.Wire)).AppendLine(")]")
                .Append("    public ").Append(f.WireType).Append(' ').Append(f.Property).Append(" { get; init; }")
                .AppendLine(f.WireType == "string" ? " = string.Empty;" : "");
        }
        if (rowVersion is not null)
            dto.AppendLine("    [JsonPropertyName(\"rowVersion\")]\n    public byte[] RowVersion { get; init; } = [];");
        foreach (var f in writes)
        {
            try { ValidationRules.Validate(f.Column, columns); }
            catch (MetadataValidationException error) { throw Invalid(error.Message); }
            var wire = Quote(f.Wire);
            var variable = "field" + f.Model.ColumnId.ToString(CultureInfo.InvariantCulture);
            var value = "changes." + f.Property + ".Value";
            var isSpecified = "changes." + f.Property + ".IsSpecified";
            if (f.Column.IsRequired == true || !f.Physical.Nullable && (f.Model.DataType != "text" || f.Collection || f.Physical.SqlType == "uniqueidentifier"))
                requests.AppendLine("    [Required]");
            else if (!f.Physical.Nullable) requests.AppendLine("    [Required(AllowEmptyStrings = true)]");
            if (f.Model.DataType == "text" && !f.Collection)
            {
                var length = new int?[] { f.Model.PhysicalMaxLength, f.Column.Length }.Where(n => n > 0).Min();
                if (length is { } max) requests.AppendLine(FormattableString.Invariant($"    [StringLength({max})]"));
                if (f.Column.ValueKind == "email" || f.Column.ControlType == "EML") requests.AppendLine("    [EmailAddress]");
                if (f.Column.ValueKind == "url" || f.Column.ControlType == "URL") requests.AppendLine("    [Url]");
            }
            if (f.Model.DataType is "integer" or "decimal" or "float")
            {
                decimal? min = f.Column.Min is null ? null : Number(f.Column.Min, decimal.MinValue);
                decimal? max = f.Column.Max is null ? null : Number(f.Column.Max, decimal.MaxValue);
                if (f.Column.ValidationSettingsJson is { } json)
                {
                    using var document = JsonDocument.Parse(json);
                    if (document.RootElement.TryGetProperty("Rules", out var rules))
                        foreach (var rule in rules.EnumerateArray().Where(r => r.GetProperty("Enabled").GetBoolean()))
                        {
                            var id = rule.GetProperty("ValidationId").GetString();
                            var args = rule.GetProperty("Parameters");
                            if (id is "min" or "range") min = Math.Max(min ?? decimal.MinValue, args.GetProperty("min").GetDecimal());
                            if (id is "max" or "range") max = Math.Min(max ?? decimal.MaxValue, args.GetProperty("max").GetDecimal());
                            if (id == "nonNegative") min = Math.Max(min ?? decimal.MinValue, 0);
                        }
                }
                if (min is not null || max is not null)
                {
                    if (min > max) throw Invalid("Invalid numeric metadata range for " + f.Wire);
                    requests.AppendLine($"    [Range(typeof(decimal), {Quote((min ?? decimal.MinValue).ToString(CultureInfo.InvariantCulture))}, {Quote((max ?? decimal.MaxValue).ToString(CultureInfo.InvariantCulture))}, ParseLimitsInInvariantCulture = true, ConvertValueInInvariantCulture = true)]");
                }
            }
            AppendValidationRules(f, requests);
            requests.Append("    public ").Append(f.RequestType).Append(' ').Append(f.Property).AppendLine(" { get; init; }");
            readers.Append("        var ").Append(variable).Append(" = ");
            if (f.Model.DataType == "text" && !f.Collection) readers.Append("read.Text(").Append(wire).Append(", allowNull: ").Append(Bool(f.Physical.Nullable)).AppendLine(");");
            else readers.Append("ReadValue<").Append(f.RequestType).Append(">(input, ").Append(wire).Append(", ").Append(Bool(f.Physical.Nullable)).AppendLine(", errors);");
            if (f.Model.DataType == "text" && !f.Collection && (f.Column.ControlType == "TEL" || f.Column.ValueKind == "phone"))
                readers.Append("        if (").Append(variable).Append(".IsSpecified && ").Append(variable).AppendLine(".Value is { } phoneText" + f.Model.ColumnId + ")")
                    .AppendLine("        {")
                    .Append("            try { ").Append(variable).Append(" = FieldChange<string?>.Set(PhoneNumberText.Normalize(phoneText").Append(f.Model.ColumnId).AppendLine(")); }")
                    .Append("            catch (FormatException error) { errors[").Append(wire).AppendLine("] = error.Message; }")
                    .AppendLine("        }");
            if (f.Model.DataType == "text" && !f.Collection && f.Column.ControlType == "RTE")
                readers.Append("        if (").Append(variable).Append(".IsSpecified && ").Append(variable).Append(".Value is { } html").Append(f.Model.ColumnId).AppendLine(")")
                    .Append("            ").Append(variable).Append(" = FieldChange<string?>.Set(RichTextSanitizer.Sanitize(html").Append(f.Model.ColumnId).AppendLine("));");
            if (f.Model.DataType == "text" && !f.Collection && (f.Column.ControlType == "JSE" || f.Column.ValueKind == "json"))
                readers.Append("        if (").Append(variable).Append(".IsSpecified && ").Append(variable).Append(".Value is { Length: > 0 } json").Append(f.Model.ColumnId).AppendLine(")")
                    .AppendLine("        {")
                    .Append("            try { using var document = JsonDocument.Parse(json").Append(f.Model.ColumnId).Append("); if (document.RootElement.ValueKind is not (JsonValueKind.Object or JsonValueKind.Array)) errors[").Append(wire).AppendLine("] = \"Enter a JSON object or array.\"; }")
                    .Append("            catch (JsonException) { errors[").Append(wire).AppendLine("] = \"Enter valid JSON.\"; }")
                    .AppendLine("        }");
            ruleRequest.Append("            ").Append(f.Property).Append(" = ").Append(value).AppendLine(",");
            if (!f.Physical.Nullable && f.Physical.DefaultDefinition is null || f.Column.IsRequired == true && f.Physical.DefaultDefinition is null)
                validation.Append("        if (creating && !").Append(isSpecified).Append(") MasterDataScalarRules.Fail(").Append(wire).AppendLine(", \"A value is required.\");");
            validation.Append("        if (").Append(isSpecified).AppendLine(")\n        {")
                .Append("            MasterDataScalarRules.Validate(request, nameof(Create").Append(name).Append("Request.").Append(f.Property).Append("), ").Append(wire).AppendLine(");");
            if (f.Collection)
            {
                using var options = JsonDocument.Parse(f.Column.OptionsJson ?? throw Invalid("Static options are required for " + f.Wire));
                var allowed = options.RootElement.EnumerateArray().Select(item => item.ValueKind == JsonValueKind.String
                    ? item.GetString()! : item.GetProperty("Value").ValueKind == JsonValueKind.String
                        ? item.GetProperty("Value").GetString()! : item.GetProperty("Value").GetRawText()).Select(Quote);
                validation.Append("            if (").Append(value).Append(" is { } items").Append(f.Model.ColumnId)
                    .Append(" && (items").Append(f.Model.ColumnId).Append(".Any(item => item is null || !new string[] { ")
                    .Append(string.Join(", ", allowed)).Append(" }.Contains(item, StringComparer.Ordinal)) || items").Append(f.Model.ColumnId)
                    .Append(".Distinct(StringComparer.Ordinal).Count() != items").Append(f.Model.ColumnId).Append(".Length)) MasterDataScalarRules.Fail(")
                    .Append(wire).AppendLine(", \"Choose distinct valid options.\");");
                if (f.Column.IsRequired == true)
                    validation.Append("            if (").Append(value).Append(" is { Length: 0 }) MasterDataScalarRules.Fail(").Append(wire).AppendLine(", \"Select at least one value.\");");
                if (f.Model.PhysicalMaxLength is { } maxLength)
                    validation.Append("            if (").Append(value).Append(" is not null && System.Text.Json.JsonSerializer.Serialize(").Append(value)
                        .Append(").Length > ").Append(maxLength).Append(") MasterDataScalarRules.Fail(").Append(wire).AppendLine(", \"Selected values exceed the storage length.\");");
            }
            if (f.FormatCheck is not null)
                validation.Append("            if (").Append(value).Append(" is not null && !(").Append(f.FormatCheck.Replace("$value", value, StringComparison.Ordinal)).Append(")) MasterDataScalarRules.Fail(").Append(wire).AppendLine(", \"Invalid value for the physical column.\");");
            AppendDateBounds(f, validation, value, wire);
            AppendStaticOptionRule(f, validation, value, wire);
            AppendEqualityRule(f, writes, crossFieldValidation);
            validation.AppendLine("        }");
            writeMapping.Append("        if (").Append(isSpecified).Append(") Add(").Append(Quote(f.Physical.Name)).Append(", ")
                .Append(f.SqlValue.Replace("$value", value, StringComparison.Ordinal)).Append(", DbType.").Append(f.DbType).AppendLine(");");
        }
        var projection = string.Join(", ", fields.Select(f => f.Projection).Concat(rowVersion is null ? [] : new[] { "[" + Identifier(rowVersion.Name) + "] AS [RowVersion]" }));
        return new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["backend_table"] = table,
            ["backend_key"] = key.Property,
            ["backend_dto_properties"] = dto.ToString().TrimEnd(),
            ["backend_request_properties"] = requests.ToString().TrimEnd(),
            ["backend_change_parameters"] = string.Join(", ", writes.Select(f => $"FieldChange<{f.RequestType}> {f.Property}")),
            ["backend_allowed_fields"] = string.Join(", ", writes.Select(f => Quote(f.Wire))),
            ["backend_reader_fields"] = readers.ToString().TrimEnd(),
            ["backend_reader_values"] = string.Join(", ", writes.Select(f => "field" + f.Model.ColumnId.ToString(CultureInfo.InvariantCulture))),
            ["backend_version_field"] = rowVersion is null ? "" : ", \"rowVersion\"",
            ["backend_rule_request"] = ruleRequest.ToString().TrimEnd(),
            ["backend_validation"] = (validation.ToString() + crossFieldValidation.ToString()).TrimEnd(),
            ["backend_write_mapping"] = writeMapping.ToString().TrimEnd(),
            ["backend_projection"] = projection,
            ["backend_active_predicate"] = soft is null ? "" : $" AND [{soft}]=0",
            ["backend_delete_sql"] = soft is null ? "DELETE {Table} WHERE {Key}=@RecordId" : $"UPDATE {{Table}} SET [{soft}]=1 WHERE {{Key}}=@RecordId{{Active}}",
            ["backend_concurrency_check"] = rowVersion is null ? "" : "                if (command.ExpectedRowVersion != Convert.ToBase64String(current.RowVersion))\n                    throw new ApplicationFailure(ApplicationFailureKind.Conflict, \"The record changed. Reload it before saving.\", code: \"ROW_VERSION_CONFLICT\");"
        };
    }

    // Runtime static options are presentation strings. Use the same wire contract rather
    // than inferring a numeric adapter or allowing arbitrary submitted option values.
    private static void AppendStaticOptionRule(Field field, StringBuilder validation, string value, string wire)
    {
        if (field.Collection || field.Column.OptionsJson is null) return;
        if (field.Model.DataType is not ("text" or "integer") || field.Model.WireType == "string")
            throw Invalid("Static option wire contract is unsupported for " + field.Wire);
        using var document = JsonDocument.Parse(field.Column.OptionsJson);
        if (document.RootElement.ValueKind != JsonValueKind.Array || document.RootElement.GetArrayLength() == 0)
            throw Invalid("Static options must be a nonempty array for " + field.Wire);
        var values = document.RootElement.EnumerateArray().Select(item => item.ValueKind == JsonValueKind.Object ? item.GetProperty("Value") : item).ToArray();
        var allowed = values.Select(item => item.ValueKind is JsonValueKind.String or JsonValueKind.Number ? item.ToString() : throw Invalid("Unsupported static option value for " + field.Wire)).ToArray();
        if (allowed.Distinct(StringComparer.Ordinal).Count() != allowed.Length) throw Invalid("Duplicate static option for " + field.Wire);
        if (field.Model.DataType == "integer")
        {
            if (field.Column.ControlType == "RAD" && values.Any(item => item.ValueKind != JsonValueKind.Number) ||
                field.Column.ControlType != "RAD" && field.Column.ValueAdapterKey != "NullableNumericOption")
                throw Invalid("Numeric static options require their existing numeric binding for " + field.Wire);
            if (allowed.Any(item => !int.TryParse(item, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var id) || field.Column.ControlType != "RAD" && id <= 0 ||
                field.Physical.SqlType == "tinyint" && (id < byte.MinValue || id > byte.MaxValue) || field.Physical.SqlType == "smallint" && (id < short.MinValue || id > short.MaxValue)))
                throw Invalid("Static numeric option must match the existing integer binding for " + field.Wire);
            validation.Append("            if (").Append(value).Append(" is not null && !new int[] { ").Append(string.Join(", ", allowed.Select(item => int.Parse(item, CultureInfo.InvariantCulture).ToString(CultureInfo.InvariantCulture))))
                .Append(" }.Contains((int)").Append(value).Append(".Value)) MasterDataScalarRules.Fail(").Append(wire).AppendLine(", \"Choose a valid option.\");");
        }
        else
        {
            if (field.Column.ControlType == "RAD" && values.Any(item => item.ValueKind != JsonValueKind.String))
                throw Invalid("Text radio options must use string values for " + field.Wire);
            validation.Append("            if (").Append(value).Append(" is not null && !new string[] { ").Append(string.Join(", ", allowed.Select(Quote)))
                .Append(" }.Contains(").Append(value).Append(", StringComparer.Ordinal)) MasterDataScalarRules.Fail(").Append(wire).AppendLine(", \"Choose a valid option.\");");
        }
    }

    private static void AppendEqualityRule(Field field, Field[] writes, StringBuilder validation)
    {
        if (field.Column.ValidationSettingsJson is null) return;
        using var document = JsonDocument.Parse(field.Column.ValidationSettingsJson);
        if (!document.RootElement.TryGetProperty("Rules", out var rules)) return;
        foreach (var rule in rules.EnumerateArray().Where(r => r.GetProperty("Enabled").GetBoolean() && r.GetProperty("ValidationId").GetString() == "equalToField"))
        {
            var otherId = int.Parse(rule.GetProperty("Parameters").GetProperty("otherColumnId").ToString(), CultureInfo.InvariantCulture);
            var other = writes.SingleOrDefault(f => f.Model.ColumnId == otherId);
            if (other is null || field.Collection || other.Collection || field.RequestType != other.RequestType || field.Model.DataType != other.Model.DataType || field.Model.DataType is not ("text" or "integer" or "boolean"))
                throw Invalid("Equality validation requires compatible scalar writable fields: " + field.Wire);
            var left = "effective" + field.Model.ColumnId.ToString(CultureInfo.InvariantCulture);
            var right = left + "Other";
            validation.Append("        if (changes.").Append(field.Property).Append(".IsSpecified || changes.").Append(other.Property).AppendLine(".IsSpecified)")
                .AppendLine("        {")
                .Append("            var ").Append(left).Append(" = changes.").Append(field.Property).Append(".IsSpecified ? changes.").Append(field.Property).Append(".Value : current?.").Append(field.Property).AppendLine(";")
                .Append("            var ").Append(right).Append(" = changes.").Append(other.Property).Append(".IsSpecified ? changes.").Append(other.Property).Append(".Value : current?.").Append(other.Property).AppendLine(";")
                .Append("            if (").Append(field.RequestType == "string?" ? "!string.IsNullOrWhiteSpace(" + left + ")" : left + " is not null")
                .Append(" && !Equals(").Append(left).Append(", ").Append(right).Append(")) MasterDataScalarRules.Fail(").Append(Quote(field.Wire)).AppendLine(", \"Values must match.\");")
                .AppendLine("        }");
        }
    }

    private static void AppendDateBounds(Field field, StringBuilder validation, string value, string wire)
    {
        if (field.Physical.SqlType != "date" || field.Column.ValidationSettingsJson is null) return;
        using var document = JsonDocument.Parse(field.Column.ValidationSettingsJson);
        if (!document.RootElement.TryGetProperty("Rules", out var rules)) return;
        foreach (var rule in rules.EnumerateArray().Where(r => r.GetProperty("Enabled").GetBoolean() && r.GetProperty("ValidationId").GetString() == "dateRange"))
        {
            // Canonical yyyy-MM-dd values have already passed the physical date format check.
            // Reuse the same supplied-field guard and existing validation failure contract.
            var args = rule.GetProperty("Parameters");
            var min = DateOnly.ParseExact(args.GetProperty("minDate").GetString()!, "yyyy-MM-dd", CultureInfo.InvariantCulture);
            var max = DateOnly.ParseExact(args.GetProperty("maxDate").GetString()!, "yyyy-MM-dd", CultureInfo.InvariantCulture);
            validation.Append("            if (").Append(value).Append(" is not null && (string.CompareOrdinal(")
                .Append(value).Append(", ").Append(Quote(min.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))).Append(") < 0 || string.CompareOrdinal(")
                .Append(value).Append(", ").Append(Quote(max.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))).Append(") > 0)) MasterDataScalarRules.Fail(")
                .Append(wire).AppendLine(", \"Date is outside the configured range.\");");
        }
    }
    private static void AppendValidationRules(Field field, StringBuilder attributes)
    {
        if (field.Column.ValidationSettingsJson is null) return;
        using var document = JsonDocument.Parse(field.Column.ValidationSettingsJson);
        if (!document.RootElement.TryGetProperty("Rules", out var rules)) return;
        foreach (var rule in rules.EnumerateArray().Where(r => r.GetProperty("Enabled").GetBoolean()))
        {
            var id = rule.GetProperty("ValidationId").GetString()!;
            var args = rule.GetProperty("Parameters");
            switch (id)
            {
                case "minLength" when field.Model.DataType == "text" && !field.Collection && field.Column.ControlType != "RTE":
                    attributes.AppendLine($"    [MinLength({args.GetProperty("min").GetInt32()})]"); break;
                case "maxLength" when field.Model.DataType == "text" && !field.Collection && field.Column.ControlType != "RTE":
                    attributes.AppendLine($"    [MaxLength({args.GetProperty("max").GetInt32()})]"); break;
                case "email" when field.Model.DataType == "text" && !field.Collection:
                    if (field.Column.ControlType != "EML" && field.Column.ValueKind != "email") attributes.AppendLine("    [EmailAddress]");
                    break;
                case "url" when field.Model.DataType == "text" && !field.Collection:
                    if (field.Column.ControlType != "URL" && field.Column.ValueKind != "url") attributes.AppendLine("    [Url]");
                    break;
                case "equalToField": break; // validated using supplied changes and the existing locked record
                case "dateRange" when field.Physical.SqlType == "date": break; // supplied-field bounds emitted below
                case "validDate" when field.Physical.SqlType == "date": break; // existing physical format check
                case "phone" when field.Column.ControlType == "TEL" || field.Column.ValueKind == "phone": break; // existing PhoneNumberText
                case "numeric" when field.Model.DataType is "integer" or "decimal" or "float": break;
                case "integer" when field.Model.DataType == "integer": break;
                // Multiple Range attributes are not permitted on one request property. A single
                // combined scalar range is constructed from all canonical and advanced limits below.
                case "min": case "max": case "range": case "nonNegative":
                    if (field.Model.DataType is not ("integer" or "decimal" or "float")) throw Invalid("Numeric rule on non-numeric column: " + field.Wire);
                    break;
                default: throw Invalid($"Validation '{id}' for '{field.Wire}' needs its existing reviewed server enforcement contract.");
            }
        }
    }

    private static Field Map(TypeScriptModelFieldContract model, AppColumn column, PhysicalColumnMetadata physical)
    {
        var property = Identifier(physical.Name);
        var quoted = "[" + property + "]";
        if (model.WireType == "string[]")
        {
            if (physical.SqlType is not ("nvarchar" or "varchar")) throw Invalid("JSON collection requires a text column: " + physical.Name);
            return new(model, column, physical, property, "string[]" + (physical.Nullable ? "?" : ""), physical.SqlType == "nvarchar" ? "String" : "AnsiString", quoted,
                "$value is null ? null : System.Text.Json.JsonSerializer.Serialize($value)", null);
        }
        var (type, dbType) = physical.SqlType switch
        {
            "nvarchar" or "nchar" or "ntext" => ("string", "String"),
            "varchar" or "char" or "text" => ("string", "AnsiString"),
            "int" => ("int", "Int32"), "smallint" => ("short", "Int16"), "tinyint" => ("byte", "Byte"),
            "bigint" when model.WireType == "string" => ("string", "Int64"),
            "decimal" or "numeric" when model.WireType == "string" && physical.Precision <= 28 => ("string", "Decimal"),
            "money" or "smallmoney" when model.WireType == "string" => ("string", "Currency"),
            "decimal" or "numeric" when physical.Precision is >= 1 and <= 15 && physical.Scale <= physical.Precision => ("decimal", "Decimal"),
            "smallmoney" when physical.Precision is >= 1 and <= 15 => ("decimal", "Currency"),
            "float" => ("double", "Double"), "real" => ("float", "Single"), "bit" => ("bool", "Boolean"),
            "date" => ("string", "Date"), "time" => ("string", "Time"),
            "datetime" => ("string", "DateTime"), "smalldatetime" => ("string", "DateTime"), "datetime2" => ("string", "DateTime2"),
            "datetimeoffset" => ("string", "DateTimeOffset"),
            "uniqueidentifier" when column.ValueKind == "guid" => ("string", "Guid"),
            _ => throw Invalid("Unresolved backend scalar contract for " + physical.Name + ": " + physical.SqlType)
        };
        var projection = quoted;
        var sqlValue = "$value";
        string? check = null;
        const string culture = "System.Globalization.CultureInfo.InvariantCulture";
        const string styles = "System.Globalization.NumberStyles";
        switch (physical.SqlType)
        {
            case "bigint":
                projection = $"CONVERT(varchar(32),{quoted}) AS {quoted}";
                check = $"long.TryParse($value, {styles}.AllowLeadingSign, {culture}, out _)";
                sqlValue = $"$value is null ? (long?)null : long.Parse($value, {culture})";
                break;
            case "decimal": case "numeric": case "money": case "smallmoney":
                if (type == "decimal")
                {
                    var integral = physical.Precision - physical.Scale;
                    var maxText = physical.SqlType == "smallmoney" ? "214748.3647" : (integral == 0 ? "0" : new string('9', integral)) + (physical.Scale == 0 ? "" : "." + new string('9', physical.Scale));
                    var minText = physical.SqlType == "smallmoney" ? "-214748.3648" : "-" + maxText;
                    check = $"decimal.Round($value.Value, {physical.Scale}) == $value.Value && $value.Value >= {minText}m && $value.Value <= {maxText}m";
                    break;
                }
                projection = physical.SqlType is "money" or "smallmoney" ? $"CONVERT(varchar(64),{quoted},2) AS {quoted}" : $"CONVERT(varchar(64),{quoted}) AS {quoted}";
                var scale = physical.Scale.ToString(CultureInfo.InvariantCulture);
                var integerDigits = (physical.Precision - physical.Scale).ToString(CultureInfo.InvariantCulture);
                var pattern = "^[+-]?" + (physical.Precision == physical.Scale ? "0" : "[0-9]{1," + integerDigits + "}") + (physical.Scale > 0 ? "(?:\\.[0-9]{1," + scale + "})?" : "") + "$";
                check = $"System.Text.RegularExpressions.Regex.IsMatch($value, {Quote(pattern)}) && decimal.TryParse($value, {styles}.AllowLeadingSign | {styles}.AllowDecimalPoint, {culture}, out _)";
                if (physical.SqlType is "money" or "smallmoney")
                {
                    var min = physical.SqlType == "money" ? "-922337203685477.5808" : "-214748.3648";
                    var max = physical.SqlType == "money" ? "922337203685477.5807" : "214748.3647";
                    check += $" && decimal.Parse($value, {culture}) >= {min}m && decimal.Parse($value, {culture}) <= {max}m";
                }
                sqlValue = $"$value is null ? (decimal?)null : decimal.Parse($value, {culture})";
                break;
            case "uniqueidentifier":
                projection = $"CONVERT(char(36),{quoted}) AS {quoted}";
                check = "Guid.TryParseExact($value, \"D\", out _)";
                sqlValue = "$value is null ? (Guid?)null : Guid.ParseExact($value, \"D\")";
                break;
            case "date":
                projection = $"CONVERT(char(10),{quoted},23) AS {quoted}";
                check = $"DateTime.TryParseExact($value, \"yyyy-MM-dd\", {culture}, System.Globalization.DateTimeStyles.None, out _)";
                sqlValue = $"$value is null ? (DateTime?)null : DateTime.ParseExact($value, \"yyyy-MM-dd\", {culture})";
                break;
            case "time":
                projection = $"CONVERT(varchar(16),{quoted}) AS {quoted}";
                var timePattern = "^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9]" + (physical.Scale > 0 ? "(?:\\.[0-9]{1," + physical.Scale + "})?" : "") + ")?$";
                check = $"System.Text.RegularExpressions.Regex.IsMatch($value, {Quote(timePattern)}) && TimeSpan.TryParse($value, {culture}, out _)";
                sqlValue = $"$value is null ? (TimeSpan?)null : TimeSpan.Parse($value, {culture})";
                break;
            case "datetime": case "datetime2": case "smalldatetime": case "datetimeoffset":
                if (column.ValueKind == "localDateTime" && physical.SqlType != "datetimeoffset")
                {
                    projection = $"CONVERT(varchar(33),{quoted},126) AS {quoted}";
                    check = $"DateTime.TryParseExact($value, new[] {{ \"yyyy-MM-dd'T'HH:mm\", \"yyyy-MM-dd'T'HH:mm:ss\", \"yyyy-MM-dd'T'HH:mm:ss.FFFFFFF\" }}, {culture}, System.Globalization.DateTimeStyles.None, out _)";
                    sqlValue = $"$value is null ? (DateTime?)null : DateTime.ParseExact($value, new[] {{ \"yyyy-MM-dd'T'HH:mm\", \"yyyy-MM-dd'T'HH:mm:ss\", \"yyyy-MM-dd'T'HH:mm:ss.FFFFFFF\" }}, {culture}, System.Globalization.DateTimeStyles.None)";
                    break;
                }
                if (column.ValueKind != "instant" && !(column.ValueKind is null && (physical.Name.Equals("CreatedUtc", StringComparison.OrdinalIgnoreCase) || column.ControlType == "DTM"))) throw Invalid("UTC DateTime requires the existing instant value contract: " + model.FieldName);
                var source = physical.SqlType == "datetimeoffset" ? $"CONVERT(datetime2,SWITCHOFFSET({quoted},'+00:00'))" : quoted;
                projection = $"CONVERT(varchar(33),{source},126)+'Z' AS {quoted}";
                check = $"System.Text.RegularExpressions.Regex.IsMatch($value, \"^\\\\d{{4}}-\\\\d{{2}}-\\\\d{{2}}T\\\\d{{2}}:\\\\d{{2}}:\\\\d{{2}}(?:\\\\.\\\\d{{1,7}})?(?:Z|[+-]\\\\d{{2}}:\\\\d{{2}})$\") && DateTimeOffset.TryParse($value, {culture}, System.Globalization.DateTimeStyles.None, out _)";
                sqlValue = physical.SqlType == "datetimeoffset" ? $"$value is null ? (DateTimeOffset?)null : DateTimeOffset.Parse($value, {culture}).ToUniversalTime()" : $"$value is null ? (DateTime?)null : DateTimeOffset.Parse($value, {culture}).UtcDateTime";
                break;
            case "float": case "real":
                check = $"{type}.IsFinite($value.Value)";
                break;
        }
        return new(model, column, physical, property, type + (physical.Nullable ? "?" : ""), dbType, projection, sqlValue, check);
    }

    private static decimal Number(string? value, decimal fallback) => value is null ? fallback : decimal.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) ? number : throw Invalid("Invalid numeric metadata range.");
    private static string Bool(bool value) => value ? "true" : "false";
    private static string Quote(string value) => Microsoft.CodeAnalysis.CSharp.SymbolDisplay.FormatLiteral(value, true);
    private static string Identifier(string value) => Regex.IsMatch(value, "^[A-Za-z_][A-Za-z0-9_]*$", RegexOptions.CultureInvariant) && SyntaxFacts.GetKeywordKind(value) == SyntaxKind.None && SyntaxFacts.GetContextualKeywordKind(value) == SyntaxKind.None ? value : throw Invalid("Unsupported C# or SQL identifier: " + value);
    private static GenerationException Invalid(string message) => new("STANDARD_BACKEND_CONTRACT", message);
}
