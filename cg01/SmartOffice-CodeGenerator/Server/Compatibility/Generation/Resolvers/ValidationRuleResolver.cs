using System.Globalization;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Models;

namespace CodeGenerator.Api.Generation.Resolvers;

// Only mappings whose semantics match the pinned UI library are emitted.
public static class ValidationRuleResolver
{
    private static GenerationException Invalid(string message) => new("FIELD_CONFIGURATION", message);

    public static IEnumerable<ValidationRuleGenerationModel> Resolve(
        AppColumn column, string id, JsonElement args, IReadOnlyDictionary<int, AppColumn> columns)
    {
        TsValue Arg(string name) => FormFieldResolver.Value(args.GetProperty(name));
        ValidationRuleGenerationModel Rule(string name, params TsProperty[] properties) => new(name, new TsObject(properties));
        void CheckCanonical(string name)
        {
            if (name == "min" && column.Min is not null || name == "max" && column.Max is not null ||
                name == "maxLength" && column.Length is not null || name == "integer" && column.Precision == 0 ||
                name == "phone" && column.ValueKind == "phone")
                throw Invalid($"Duplicate canonical constraint: {name}.");
        }
        switch (id)
        {
            case "minLength": case "maxLength": case "min": case "max":
                CheckCanonical(id);
                yield return new(id, (TsObject)FormFieldResolver.Value(args));
                break;
            case "numeric": case "integer": case "email": case "url": case "phone":
                CheckCanonical(id);
                yield return Rule(id);
                break;
            case "validDate": case "dateNotFuture":
                if (column.ControlType != "DAT" && column.ValueKind != "date") throw Invalid("Single-date validation requires a date control.");
                yield return Rule(id);
                break;
            case "range":
                CheckCanonical("min"); CheckCanonical("max");
                yield return Rule("min", new TsProperty("min", Arg("min")));
                yield return Rule("max", new TsProperty("max", Arg("max")));
                break;
            case "nonNegative":
                CheckCanonical("min");
                yield return Rule("min", new TsProperty("min", new TsNumber("0")));
                break;
            case "dateRange":
                if (column.ControlType != "DAT" && column.ValueKind != "date") throw Invalid("Date bounds require a single date control.");
                // Metadata dateRange constrains a single date, not a date-range picker value.
                yield return Rule("minDate", new TsProperty("min", Arg("minDate")));
                yield return Rule("maxDate", new TsProperty("max", Arg("maxDate")));
                break;
            case "equalToField":
                var other = args.GetProperty("otherColumnId");
                if (!int.TryParse(other.ValueKind == JsonValueKind.String ? other.GetString() : other.GetRawText(), NumberStyles.None, CultureInfo.InvariantCulture, out var otherId) ||
                    !columns.TryGetValue(otherId, out var referenced) || string.IsNullOrWhiteSpace(referenced.FieldName))
                    throw Invalid("Invalid equality reference.");
                yield return Rule("equalToField", new TsProperty("field", new TsString(referenced.FieldName)));
                break;
            case "pattern":
                throw Invalid("Regex dialect/flags require explicit reviewed mapping; cannot assume .NET and JavaScript equivalence.");
            case "unique": case "exists": case "notExists": case "foreignKeyExists":
                throw Invalid($"Validation {id} is server-only; a Form Schema must not imply server enforcement.");
            default:
                throw Invalid($"Validation {id} requires a reviewed target mapping.");
        }
    }
}
