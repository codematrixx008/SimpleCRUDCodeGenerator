using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.Parsing;

namespace ptsOffice.Api.Modules.Cities;

internal static class CityWriteParser
{
    internal static CityWrite Parse(JsonElement input, CityDto? current)
    {
        JsonWriteParsing.RequireAllowedObject(input, "Expected a city object.", "code", "name", "isActive", "stateId");
        var values = new CityWrite(
            JsonWriteParsing.ReadText(input, "code", current?.Code)!,
            JsonWriteParsing.ReadText(input, "name", current?.Name)!,
            JsonWriteParsing.ReadActive(input, "isActive", current?.IsActive),
            JsonWriteParsing.ReadPositiveParentId(input, "stateId", current?.StateId));
        MasterDataWriteValidation.RequireCodeAndName(values.Code, values.Name);
        return values;
    }
}
