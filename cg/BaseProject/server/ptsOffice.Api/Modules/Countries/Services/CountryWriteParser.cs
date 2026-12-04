using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.Parsing;

namespace ptsOffice.Api.Modules.Countries;

internal static class CountryWriteParser
{
    internal static CountryWrite Parse(JsonElement input, CountryDto? current)
    {
        JsonWriteParsing.RequireAllowedObject(input, "Expected a country object.", "isoCode", "name", "isActive");
        var values = new CountryWrite(
            JsonWriteParsing.ReadText(input, "isoCode", current?.IsoCode)!,
            JsonWriteParsing.ReadText(input, "name", current?.Name)!,
            JsonWriteParsing.ReadActive(input, "isActive", current?.IsActive));
        if (string.IsNullOrWhiteSpace(values.IsoCode) || values.IsoCode.Length != 2 || values.IsoCode.Any(character => !char.IsAsciiLetter(character)))
            throw ApiProblemFactory.Field("isoCode", "Enter a valid two-letter ISO code.");
        if (string.IsNullOrWhiteSpace(values.Name) || values.Name.Length > 150)
            throw ApiProblemFactory.Field("name", "Enter a name of at most 150 characters.");
        return values with { IsoCode = values.IsoCode.ToUpperInvariant() };
    }
}
