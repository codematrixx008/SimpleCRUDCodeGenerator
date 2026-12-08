using System.Globalization;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Models;
using Microsoft.CodeAnalysis.CSharp;

namespace CodeGenerator.Api.Templating;

/// <summary>
/// Explicit, limited master-data profile: INT identity, named scalar fields and nullable positive FK IDs.
/// This is a template capability, not a production registration or SQL dispatch allowlist.
/// </summary>
internal static class SimpleMasterDataContext
{
    public static IReadOnlyDictionary<string, string> Values(ReviewedModuleTemplateModel input)
    {
        var target = input.Model;
        if (input.Registration.TemplateStyle?.SimpleMasterData != true)
            throw Invalid("Simple master-data capability is not approved.");
        string Identifier(string value)
        {
            if (!Regex.IsMatch(value, "^[A-Z][A-Za-z0-9_]*$", RegexOptions.CultureInvariant))
                throw Invalid("Invalid physical identifier.");
            return value;
        }
        var physicalContract = input.SimplePhysical ?? throw Invalid("An explicit physical table is required.");
        var table = Identifier(physicalContract.TableName);
        if (target.EntityFields is not [{ PhysicalName: "Id", FieldName: "id", DataType: "integer", Nullable: false }] ||
            target.FormFields.Length is < 1 or > 64 || !target.FormFields.Any(f => f is { PhysicalName: "Name", FieldName: "name", DataType: "text", Nullable: false }))
            throw Invalid("Only reviewed basic master-data models with INT identity and Name are supported.");
        var fields = target.FormFields.Select(field =>
        {
            var physical = Identifier(field.PhysicalName);
            if (physical is "Id" or "RowVersion" || field.FieldName != char.ToLowerInvariant(physical[0]) + physical[1..])
                throw Invalid("Physical/wire names differ from the reviewed convention.");
            var type = field.DataType switch
            {
                "text" when field.PhysicalMaxLength is >= 1 and <= 4000 && field.PhysicalMinLength is >= 1 && field.PhysicalMinLength <= field.PhysicalMaxLength => "string",
                "integer" when field.Nullable && field.DefaultKind == "null" => "int?",
                _ => throw Invalid("Unsupported basic master-data field type or length.")
            };
            return (Field: field, Physical: physical, Type: type == "string" && field.Nullable ? "string?" : type);
        }).ToArray();
        if (fields.Select(f => f.Physical).Distinct(StringComparer.OrdinalIgnoreCase).Count() != fields.Length)
            throw Invalid("Duplicate field.");
        Identifier(target.ModuleName);
        var expected = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Id" };
        var definitions = physicalContract.Definitions;
        if (target.HasRowVersion && (fields.Any(f => f.Field.DataType != "text") ||
            definitions.Count(d => string.Equals(d, "RowVersion ROWVERSION NOT NULL", StringComparison.Ordinal)) != 1))
            throw Invalid("Current standard master-data review requires text fields and an explicit RowVersion.");
        if (definitions.Count != fields.Length + 1 + (target.HasRowVersion ? 1 : 0) || !Regex.IsMatch(definitions[0],
                @"^Id\s+INT\s+IDENTITY\(1,1\)\s+NOT\s+NULL\s+(?:CONSTRAINT\s+[A-Za-z_][A-Za-z0-9_]*\s+)?PRIMARY\s+KEY$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
            throw Invalid("Expected an explicit INT identity primary key and one definition per field.");
        foreach (var f in fields)
        {
            var wire = f.Field.FieldName;
            if (wire is "input" or "read" or "errors" or "value" or "state" ||
                SyntaxFacts.GetKeywordKind(wire) != SyntaxKind.None || SyntaxFacts.GetContextualKeywordKind(wire) != SyntaxKind.None || !expected.Add(f.Physical))
                throw Invalid("Reserved basic master-data field name.");
            var sqlType = f.Field.DataType == "text" ? $@"NVARCHAR\({f.Field.PhysicalMaxLength!.Value.ToString(CultureInfo.InvariantCulture)}\)" : "INT";
            var nullability = f.Field.Nullable ? "NULL" : @"NOT\s+NULL";
            var reference = f.Field.DataType == "integer" ? @"(?:\s+REFERENCES\s+dbo\.[A-Za-z_][A-Za-z0-9_]*\(Id\))?" : "";
            var pattern = $@"^{Regex.Escape(f.Physical)}\s+{sqlType}\s+{nullability}{reference}$";
            if (definitions.Count(d => Regex.IsMatch(d, pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)) != 1)
                throw Invalid("Physical DDL does not match the explicit model field: " + f.Physical);
        }
        string Join(IEnumerable<string> values) => string.Join(", ", values);
        string Lines(IEnumerable<string> values) => string.Join("\n", values);
        string Quote(string value) => "\"" + value + "\"";
        string ReadType(string type) => type == "string" ? "string?" : type;
        string RequiredValue(string type, string value) => type == "string" ? value + "!" : value;
        var result = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["table_name"] = table,
            ["dto_parameters"] = Join(fields.Select(f => $"{f.Type} {f.Physical}")),
            ["request_properties"] = Lines(fields.Select(f => $"    public {ReadType(f.Type)} {f.Physical} {{ get; init; }}")),
            ["patch_parameters"] = Join(fields.Select(f => $"FieldChange<{ReadType(f.Type)}> {f.Physical}")),
            ["allowed_fields"] = Join(fields.Select(f => Quote(f.Field.FieldName))),
            ["reader_fields"] = Lines(fields.Select(f => $"        var {f.Field.FieldName} = " + (f.Field.DataType == "text"
                ? $"read.Text(\"{f.Field.FieldName}\", allowNull: {f.Field.Nullable.ToString().ToLowerInvariant()});"
                : $"ReadNullableId(input, \"{f.Field.FieldName}\", errors);"))),
            ["create_properties"] = string.Join(",\n", fields.Select(f => $"            {f.Physical} = {f.Field.FieldName}.Value")),
            ["patch_values"] = Join(fields.Select(f => f.Field.FieldName)),
            ["create_values"] = Join(fields.Select(f => RequiredValue(f.Type, "command.Request." + f.Physical))),
            ["patch_merge_values"] = Join(fields.Select(f => $"command.{f.Physical}.IsSpecified ? {RequiredValue(f.Type, "command." + f.Physical + ".Value")} : current.{f.Physical}")),
            ["validation"] = Lines(fields.Where(f => f.Field.DataType == "text").Select(f =>
            {
                var min = f.Field.PhysicalMinLength!.Value.ToString(CultureInfo.InvariantCulture);
                var max = f.Field.PhysicalMaxLength!.Value.ToString(CultureInfo.InvariantCulture);
                var value = "values." + f.Physical;
                var check = $"string.IsNullOrWhiteSpace({value}) || {value}.Length < {min} || {value}.Length > {max}";
                return $"        if ({(f.Field.Nullable ? value + " is not null && (" + check + ")" : check)})\n            MasterDataScalarRules.Fail(\"{f.Field.FieldName}\", \"Enter text of {min}–{max} characters.\");";
            })),
            ["projection"] = "Id, " + Join(fields.Select(f => "[" + f.Physical + "]")),
            ["output_projection"] = "INSERTED.Id, " + Join(fields.Select(f => "INSERTED.[" + f.Physical + "]")),
            ["write_columns"] = Join(fields.Select(f => "[" + f.Physical + "]")),
            ["write_parameters"] = Join(fields.Select(f => "@" + f.Physical)),
            ["update_assignments"] = Join(fields.Select(f => "[" + f.Physical + "]=@" + f.Physical)),
            ["write_arguments"] = Join(fields.Select(f => "values." + f.Physical))
        };
        return result;
    }

    private static GenerationException Invalid(string message) => new("SIMPLE_MASTER_DATA_CONTRACT", message);
}
