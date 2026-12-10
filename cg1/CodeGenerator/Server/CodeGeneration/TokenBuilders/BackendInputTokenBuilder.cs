using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Globalization;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Adapts the existing master-data wire and pure validation patterns to the app-only model.
// No SQL, service, repository or target-file dependency.
internal static class BackendInputTokenBuilder
{
    internal static void Build(GenerationMetadata model, IDictionary<string, string> tokens)
    {
        var fields = model.Fields.Where(f => f.FormCandidate).OrderBy(f => f.ColumnId).ToArray();
        var policy = model.SharedWritePolicy;
        var version = model.Fields.SingleOrDefault(f => f.SqlIsRowVersion == true);
        var reader = new StringBuilder();
        var defaults = new StringBuilder();
        var create = new StringBuilder();
        var merge = new StringBuilder();
        var checks = new StringBuilder();
        var values = new List<string>();
        var hasArrays = fields.Any(f => f.StringArray is not null);
        foreach (var f in fields)
        {
            var wire = Quote(f.WireName);
            var variable = "field" + f.ColumnId.ToString(CultureInfo.InvariantCulture);
            var type = f.CSharpType.TrimEnd('?');
            var nullableType = type + "?";
            var control = f.FormSchema?.GetValueOrDefault("ControlType") as string;
            var kind = f.FormSchema?.GetValueOrDefault("ValueKind") as string;
            if (f.StringArray is { } array)
            {
                var property = f.RequestPropertyName;
                var arrayOptions = "new string[] { " + string.Join(", ", array.AllowedValues.Select(Quote)) + " }";
                reader.AppendLine($"        var {variable} = ReadStaticArray(input, {wire}, {arrayOptions}, errors);");
                if (policy is null) defaults.AppendLine($"        if (!{variable}.IsSpecified) {variable} = FieldChange<string[]?>.Set([]);");
                create.AppendLine($"            {property} = {variable}.Value,");
                merge.AppendLine($"            {property} = command.{property}.IsSpecified ? command.{property}.Value : null,");
                var storage = "storage" + f.ColumnId.ToString(CultureInfo.InvariantCulture);
                var serialized = $"SerializeStaticArray(request.{property}, {wire}, {arrayOptions}, {array.StorageLength.ToString(CultureInfo.InvariantCulture)})";
                checks.AppendLine(policy is null
                    ? $"        var {storage} = patch is not null && !patch.{property}.IsSpecified ? current!.{f.PropertyName} : {serialized};"
                    : $"        var {storage} = request.SpecifiedColumnIds.Contains({f.ColumnId}) ? {serialized} : current?.{f.PropertyName};");
                values.Add(storage);
                continue;
            }
            if (f.ExactNumber is { } exact)
            {
                var exactPrecision = (exact.Precision ?? 19).ToString(CultureInfo.InvariantCulture);
                var exactScale = (exact.Scale ?? 0).ToString(CultureInfo.InvariantCulture);
                reader.AppendLine($"        var {variable} = ReadExactNumber<{nullableType}>(input, {wire}, {(f.SqlIsNullable == true ? "true" : "false")}, errors, {exactPrecision}, {exactScale});");
            }
            else reader.AppendLine($"        var {variable} = ReadValue<{nullableType}>(input, {wire}, {(f.SqlIsNullable == true ? "true" : "false")}, errors);");
            if (control == "TEL" || kind == "phone")
                reader.AppendLine($"        if ({variable}.Value is string phone{f.ColumnId})\n        {{\n            try {{ {variable} = FieldChange<string?>.Set(PhoneNumberText.Normalize(phone{f.ColumnId})); }}\n            catch (FormatException error) {{ errors[{wire}] = error.Message; }}\n        }}");
            if (control == "RTE")
                reader.AppendLine($"        if ({variable}.Value is string html{f.ColumnId}) {variable} = FieldChange<string?>.Set(RichTextSanitizer.Sanitize(html{f.ColumnId}));");
            if (policy is null && f.SqlDefaultExpression is not null)
            {
                if (FormInitialValues.TryLiteral(f.DataType, f.SqlDataType, f.SqlDefaultExpression, out var literal) && control is not ("RTE" or "TEL") && kind != "phone")
                    defaults.AppendLine($"        if (!{variable}.IsSpecified) {variable} = FieldChange<{nullableType}>.Set(({nullableType})({literal}));");
                else
                    defaults.AppendLine($"        if (!{variable}.IsSpecified) errors[{wire}] = \"Omitted server default requires the reviewed write contract. Supply a value.\";");
            }
            create.AppendLine($"            {f.PropertyName} = {variable}.Value,");
            merge.AppendLine($"            {f.PropertyName} = command.{f.PropertyName}.IsSpecified ? command.{f.PropertyName}.Value : current.{f.PropertyName},");
            var value = "request." + f.PropertyName;
            if (policy is not null) checks.AppendLine($"        if (request.SpecifiedColumnIds.Contains({f.ColumnId}))\n        {{");
            checks.AppendLine($"        MasterDataScalarRules.Validate(request, nameof(Create{model.EntityName}Request.{f.PropertyName}), {wire});");
            if (f.SqlIsNullable != true)
                checks.AppendLine($"        if ({value} is null) MasterDataScalarRules.Fail({wire}, \"A value is required; SQL nullability must be explicitly registered to allow null.\");");
            if (control == "JSE")
                checks.AppendLine($"        if ({value} is string json{f.ColumnId}) {{ try {{ using var doc = System.Text.Json.JsonDocument.Parse(json{f.ColumnId}); if (doc.RootElement.ValueKind is not (System.Text.Json.JsonValueKind.Object or System.Text.Json.JsonValueKind.Array)) MasterDataScalarRules.Fail({wire}, \"Enter a JSON object or array.\"); }} catch (System.Text.Json.JsonException) {{ MasterDataScalarRules.Fail({wire}, \"Enter valid JSON.\"); }} }}");
            if (f.ValueAdapterKey == "NullableNumericOption")
                checks.AppendLine($"        if ({value} is <= 0) MasterDataScalarRules.Fail({wire}, \"Choose a positive option ID.\");");
            // Scalar bounds come only from the validated schema; no relationship/SQL inference.
            if (f.DataType is "integer" or "decimal" or "float")
            {
                foreach (var (key, op) in new[] { ("Min", "<"), ("Max", ">") })
                    if (f.FormSchema?.GetValueOrDefault(key) is decimal bound)
                    {
                        var number = bound.ToString(CultureInfo.InvariantCulture) + "m";
                        var targetType = type is "double" or "float" ? "double" : "decimal";
                        checks.AppendLine($"        if ({value} is {{ }} number{key}{f.ColumnId} && ({targetType})number{key}{f.ColumnId} {op} ({targetType}){number}) MasterDataScalarRules.Fail({wire}, \"Value is outside the registered range.\");");
                    }
            }
            if (f.DataType == "decimal" && (f.SqlDataType is "decimal" or "numeric") &&
                f.Precision is int precision && precision >= 1 && precision <= 28 &&
                f.SqlScale is int scale && scale >= 0 && scale <= precision)
            {
                // Exact decimal bounds from explicitly registered precision/scale. Reject rather than round.
                var limit = "1" + new string('0', precision - scale) + "m";
                checks.AppendLine($"        if ({value} is {{ }} decimal{f.ColumnId} && (decimal.Round(decimal{f.ColumnId}, {scale}) != decimal{f.ColumnId} || decimal{f.ColumnId} <= -{limit} || decimal{f.ColumnId} >= {limit})) MasterDataScalarRules.Fail({wire}, \"Value exceeds the registered SQL precision or scale.\");");
            }
            if (f.FormSchema?.GetValueOrDefault("Options") is JsonElement options && (f.DataType is "text" or "integer"))
            {
                var allowed = options.EnumerateArray().Select(item => item.ValueKind == JsonValueKind.Object ? item.GetProperty("Value") : item)
                    .Select(item => f.DataType == "text" ? Quote(item.GetString()!) : item.GetInt32().ToString(CultureInfo.InvariantCulture));
                var optionType = f.DataType == "text" ? "string" : "int";
                var cast = f.DataType == "text" ? "" : "(int)";
                checks.AppendLine($"        if ({value} is {{ }} option{f.ColumnId} && !new {optionType}[] {{ {string.Join(", ", allowed)} }}.Contains({cast}option{f.ColumnId})) MasterDataScalarRules.Fail({wire}, \"Choose a valid option.\");");
            }
            // Validate the exact registered ISO contract before parameterized SQL conversion.
            if (f.DataType is "date" or "time" or "datetime")
            {
                if (TemporalWriteMetadata.Supports(f))
                {
                    var formats = "new string[] { " + string.Join(", ", TemporalWriteMetadata.Formats(f).Select(Quote)) + " }";
                    checks.AppendLine($"        if ({value} is string temporal{f.ColumnId} && !DateTime.TryParseExact(temporal{f.ColumnId}, {formats}, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.NoCurrentDateDefault, out _)) MasterDataScalarRules.Fail({wire}, \"Enter a valid ISO temporal value.\");");
                }
                else checks.AppendLine($"        if ({value} is not null) MasterDataScalarRules.Fail({wire}, \"Temporal write conversion requires a reviewed contract.\");");
            }
            if (f.WritePolicy?.Pattern is { } pattern)
                checks.AppendLine($"        if ({value} is string pattern{f.ColumnId} && !System.Text.RegularExpressions.Regex.IsMatch(pattern{f.ColumnId}, {Quote(pattern)}, System.Text.RegularExpressions.RegexOptions.CultureInvariant | System.Text.RegularExpressions.RegexOptions.NonBacktracking, TimeSpan.FromMilliseconds(100))) MasterDataScalarRules.Fail({wire}, \"Value does not match the registered pattern.\");");
            var normalizedValue = f.WritePolicy?.Normalize == "upperInvariant" ? value + "?.ToUpperInvariant()" : value;
            if (policy is not null)
            {
                checks.AppendLine("        }");
                // Omitted PATCH fields retain the exact locked persisted value for cross-field validation.
                // INSERT omission stays null in this internal projection, never a SQL assignment.
                values.Add($"request.SpecifiedColumnIds.Contains({f.ColumnId}) ? {normalizedValue} : (current is null ? ({nullableType})null : current.{f.PropertyName})");
            }
            else values.Add(f.CSharpType.EndsWith('?') ? normalizedValue : type == "string" ? normalizedValue + "!" : normalizedValue + ".Value");
        }
        var createFields = policy is null ? fields : fields.Where(f => policy.CreateColumnIds.Contains(f.ColumnId)).ToArray();
        var updateFields = policy is null ? fields : fields.Where(f => policy.UpdateColumnIds.Contains(f.ColumnId)).ToArray();
        if (policy is not null)
        {
            static string Presence(IEnumerable<string> expressions) => "new int[] { " + string.Join(", ", expressions) + " }.Where(id => id != 0).ToArray()";
            create.AppendLine("            SpecifiedColumnIds = " + Presence(fields.Select(f => $"field{f.ColumnId}.IsSpecified ? {f.ColumnId} : 0")) + ",");
            merge.AppendLine("            SpecifiedColumnIds = " + Presence(fields.Select(f => $"command.{f.RequestPropertyName}.IsSpecified ? {f.ColumnId} : 0")) + ",");
            values.Add("request.SpecifiedColumnIds");
        }
        tokens.Add("input_fields", string.Join(", ", createFields.Select(f => Quote(f.WireName))));
        tokens.Add("input_validation_fields", string.Join(", ", fields.Select(f => Quote(f.WireName))));
        tokens.Add("patch_input_fields", string.Join(", ", updateFields.Select(f => Quote(f.WireName)).Concat(version is null ? [] : new[] { Quote(version.WireName) })));
        var presenceChecks = new StringBuilder();
        if (policy is not null)
        {
            static string Ids(IEnumerable<int> ids) => "new int[] { " + string.Join(", ", ids) + " }";
            presenceChecks.AppendLine($"        var allowed = patch is null ? {Ids(policy.CreateColumnIds)} : {Ids(policy.UpdateColumnIds)};");
            presenceChecks.AppendLine("        if (request.SpecifiedColumnIds is null || request.SpecifiedColumnIds.Distinct().Count() != request.SpecifiedColumnIds.Length || request.SpecifiedColumnIds.Except(allowed).Any()) MasterDataScalarRules.Fail(\"fields\", \"Unexpected or duplicate write field.\");");
            foreach (var field in fields.Where(f => policy.RequiredInsertColumnIds.Contains(f.ColumnId)))
                presenceChecks.AppendLine($"        if (patch is null && !request.SpecifiedColumnIds.Contains({field.ColumnId})) MasterDataScalarRules.Fail({Quote(field.WireName)}, \"A value must be supplied.\");");
        }
        tokens.Add("input_reader_fields", reader.ToString().TrimEnd());
        tokens.Add("input_create_defaults", defaults.ToString().TrimEnd());
        tokens.Add("input_create_request", create.ToString().TrimEnd());
        tokens.Add("input_patch_merge", merge.ToString().TrimEnd());
        tokens.Add("input_patch_values", string.Concat(fields.Select(f => "            field" + f.ColumnId.ToString(CultureInfo.InvariantCulture) + ",\n")));
        tokens.Add("input_version_argument", version is null ? "" : $"            ReadVersion(input, {Quote(version.WireName)}),\n");
        tokens.Add("input_normalization", presenceChecks.ToString() + (fields.Any(f => f.WritePolicy?.Normalize == "trim")
            ? "        request = new Create" + model.EntityName + "Request\n        {\n" + string.Concat(fields.Select(f => "            " + f.RequestPropertyName + " = request." + f.RequestPropertyName + (f.WritePolicy?.Normalize == "trim" ? "?.Trim()" : "") + ",\n")) + (policy is null ? "" : "            SpecifiedColumnIds = request.SpecifiedColumnIds,\n") + "        };" : ""));
        tokens.Add("input_validation", checks.ToString().TrimEnd());
        tokens.Add("input_write_values", string.Join(", ", values));
        tokens.Add("input_exact_reader", fields.Any(f => f.ExactNumber is not null) ? """

    private static FieldChange<T> ReadExactNumber<T>(JsonElement input, string field, bool allowNull, Dictionary<string, string> errors, int precision, int scale)
    {
        if (input.ValueKind != JsonValueKind.Object || !input.TryGetProperty(field, out var token)) return default;
        if (token.ValueKind == JsonValueKind.Null)
        {
            if (!allowNull) errors[field] = "A value is required.";
            return FieldChange<T>.Set(default);
        }
        if (token.ValueKind == JsonValueKind.String && token.GetString() is string text && text.Length <= precision + 2 &&
            System.Text.RegularExpressions.Regex.IsMatch(text, @"\A-?[0-9]+(?:\.[0-9]+)?\z", System.Text.RegularExpressions.RegexOptions.CultureInvariant))
        {
            var parts = text.TrimStart('-').Split('.');
            var whole = parts[0].TrimStart('0').Length;
            var fraction = parts.Length == 2 ? parts[1].Length : 0;
            if (whole <= precision - scale && fraction <= scale)
            {
                try
                {
                    var options = new JsonSerializerOptions { NumberHandling = System.Text.Json.Serialization.JsonNumberHandling.AllowReadingFromString };
                    return FieldChange<T>.Set(token.Deserialize<T>(options));
                }
                catch (JsonException) { }
            }
        }
        errors[field] = "Enter an exact number within the registered precision and scale.";
        return FieldChange<T>.Set(default);
    }
""" : "");
        tokens.Add("input_array_reader", hasArrays ? $$"""

    private static FieldChange<string[]?> ReadStaticArray(JsonElement input, string field, string[] allowed, Dictionary<string, string> errors)
    {
        if (input.ValueKind != JsonValueKind.Object || !input.TryGetProperty(field, out var token)) return default;
        if (token.ValueKind != JsonValueKind.Array || token.GetArrayLength() > allowed.Length || token.EnumerateArray().Any(item => item.ValueKind != JsonValueKind.String))
        {
            errors[field] = "Choose a valid array of options.";
            return FieldChange<string[]?>.Set(null);
        }
        var values = token.EnumerateArray().Select(item => item.GetString()!).ToArray();
        var error = {{model.EntityName}}WriteRules.StaticArrayError(values, allowed);
        if (error is not null) errors[field] = error;
        return FieldChange<string[]?>.Set(values);
    }
""" : "");
        tokens.Add("input_patch_validation_context", hasArrays || policy is not null ? ", current, command" : "");
        tokens.Add("input_validate_context", hasArrays || policy is not null ? $", {model.EntityName}Dto? current = null, Patch{model.EntityName}Command? patch = null" : "");
        tokens.Add("input_array_rules", hasArrays ? """

    internal static string? StaticArrayError(string[]? values, string[] allowed)
    {
        if (values is null || values.Length > allowed.Length) return "Choose a valid array of options.";
        if (values.Any(value => !allowed.Contains(value, StringComparer.Ordinal)) || values.Distinct(StringComparer.Ordinal).Count() != values.Length)
            return "Choose distinct valid options.";
        return null;
    }

    private static string SerializeStaticArray(string[]? values, string field, string[] allowed, int storageLength)
    {
        var error = StaticArrayError(values, allowed);
        if (error is not null) MasterDataScalarRules.Fail(field, error);
        var json = System.Text.Json.JsonSerializer.Serialize(values!.OrderBy(value => value, StringComparer.Ordinal));
        if (json.Length > storageLength) MasterDataScalarRules.Fail(field, "Selected options exceed registered storage length.");
        return json;
    }
""" + "\n\n" : "");
    }

    private static string Quote(string value) => JsonSerializer.Serialize(value);
}
