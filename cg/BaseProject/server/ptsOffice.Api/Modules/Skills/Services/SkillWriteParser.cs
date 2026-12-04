using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.Parsing;

namespace ptsOffice.Api.Modules.Skills;

internal static class SkillWriteParser
{
    internal static SkillWrite Parse(JsonElement input, SkillDto? current)
    {
        JsonWriteParsing.RequireAllowedObject(input, "Expected a skill object.", "code", "name", "isActive", "applicationAreas");
        var values = new SkillWrite(
            JsonWriteParsing.ReadText(input, "code", current?.Code)!,
            JsonWriteParsing.ReadText(input, "name", current?.Name)!,
            JsonWriteParsing.ReadActive(input, "isActive", current?.IsActive),
            ReadAreas());
        MasterDataWriteValidation.RequireCodeAndName(values.Code, values.Name);
        return values;

        string ReadAreas()
        {
            if (!input.TryGetProperty("applicationAreas", out var value))
                return current?.ApplicationAreasJson ?? "[]";
            if (value.ValueKind != JsonValueKind.Array || value.GetArrayLength() > 5)
                throw ApiProblemFactory.Field("applicationAreas", "Choose valid application areas.");
            var areas = value.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.String ? x.GetString()! : "").ToArray();
            if (areas.Any(x => x is not ("web" or "desktop" or "mobile" or "data" or "operations")) || areas.Distinct().Count() != areas.Length)
                throw ApiProblemFactory.Field("applicationAreas", "Choose distinct valid application areas.");
            return JsonSerializer.Serialize(areas.Order());
        }
    }
}
