using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.Parsing;

namespace ptsOffice.Api.Modules.States;

internal static class StateWriteParser
{
    internal static StateWrite Parse(JsonElement input, StateDto? current)
    {
        JsonWriteParsing.RequireAllowedObject(input, "Expected a state object.", "code", "name", "isActive", "countryId");
        var values = new StateWrite(
            JsonWriteParsing.ReadText(input, "code", current?.Code)!,
            JsonWriteParsing.ReadText(input, "name", current?.Name)!,
            JsonWriteParsing.ReadActive(input, "isActive", current?.IsActive),
            JsonWriteParsing.ReadPositiveParentId(input, "countryId", current?.CountryId));
        MasterDataWriteValidation.RequireCodeAndName(values.Code, values.Name);
        return values;
    }
}
