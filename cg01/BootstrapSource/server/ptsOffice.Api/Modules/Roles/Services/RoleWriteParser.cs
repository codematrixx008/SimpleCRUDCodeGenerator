using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.Parsing;

namespace ptsOffice.Api.Modules.Roles;

internal static class RoleWriteParser
{
    internal static RoleWrite Parse(JsonElement input, RoleDto? current)
    {
        JsonWriteParsing.RequireAllowedObject(input, "Expected a role object.", "code", "name", "isActive", "description", "rowVersion");
        var values = new RoleWrite(
            JsonWriteParsing.ReadText(input, "code", current?.Code)!,
            JsonWriteParsing.ReadText(input, "name", current?.Name)!,
            JsonWriteParsing.ReadActive(input, "isActive", current?.IsActive),
            JsonWriteParsing.ReadText(input, "description", current?.Description, allowNull: true));
        MasterDataWriteValidation.RequireCodeAndName(values.Code, values.Name);
        if (values.Description?.Length > 500)
            throw ApiProblemFactory.Field("description", "Enter a description of at most 500 characters.");
        return values;
    }
}
