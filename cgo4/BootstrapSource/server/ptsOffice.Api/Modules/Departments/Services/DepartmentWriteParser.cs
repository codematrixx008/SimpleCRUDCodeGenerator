using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.Parsing;

namespace ptsOffice.Api.Modules.Departments;

internal static class DepartmentWriteParser
{
    internal static DepartmentWrite Parse(JsonElement input, DepartmentDto? current)
    {
        JsonWriteParsing.RequireAllowedObject(input, "Expected a department object.", "code", "name", "isActive", "cityName", "category", "rowVersion");
        var values = new DepartmentWrite(
            JsonWriteParsing.ReadText(input, "code", current?.Code)!,
            JsonWriteParsing.ReadText(input, "name", current?.Name)!,
            JsonWriteParsing.ReadActive(input, "isActive", current?.IsActive),
            JsonWriteParsing.ReadText(input, "cityName", current?.CityName, allowNull: true),
            JsonWriteParsing.ReadText(input, "category", current?.Category, allowNull: true));
        MasterDataWriteValidation.RequireCodeAndName(values.Code, values.Name);
        if (values.CityName?.Length > 150)
            throw ApiProblemFactory.Field("cityName", "Enter a city name of at most 150 characters.");
        if (values.Category is not (null or "operations" or "support" or "management"))
            throw ApiProblemFactory.Field("category", "Choose a valid department category.");
        return values;
    }
}
