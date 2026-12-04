using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Models;

namespace CodeGenerator.Api.Generation.Serializers;

public static class TypeScriptLiteralSerializer
{
    public static string Quote(string value) => JsonSerializer.Serialize(value);
    public static string Identifier(string value)
    {
        if (!Regex.IsMatch(value, @"^[A-Za-z_$][A-Za-z0-9_$]*$", RegexOptions.CultureInvariant) ||
            value is "__proto__" or "constructor" or "prototype")
            throw new GenerationException("INVALID_IDENTIFIER", $"Invalid TypeScript identifier: {value}.");
        return value;
    }
    public static TsNumber Number(string text)
    {
        // The target schema stores JavaScript numbers. Reject precision loss, not just overflow.
        if (!decimal.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var exact) ||
            !double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var value) || !double.IsFinite(value) ||
            Math.Abs(value) > 9007199254740991d ||
            !decimal.TryParse(value.ToString("R", CultureInfo.InvariantCulture), NumberStyles.Float, CultureInfo.InvariantCulture, out var roundTrip) || exact != roundTrip)
            throw new GenerationException("UNSAFE_NUMBER", "Numeric metadata exceeds the safe JavaScript number contract.");
        return new TsNumber(value.ToString("R", CultureInfo.InvariantCulture));
    }
    public static string Render(TsValue value) => value switch
    {
        TsString s => Quote(s.Value), TsNumber n => Number(n.Value).Value,
        TsBoolean b => b.Value ? "true" : "false", TsNull => "null",
        TsArray a => "[" + string.Join(", ", a.Values.Select(Render)) + "]",
        TsObject o => "{ " + string.Join(", ", o.Properties.Select(p => Identifier(p.Name) + ": " + Render(p.Value))) + " }",
        _ => throw new GenerationException("UNSUPPORTED_VALUE", "Unknown TypeScript value.")
    };
}
